import { env } from "./env";
import { ApiError } from "./api-client";
import { getAccessToken, setAccessToken } from "./auth-token";

export const CONSOLE_API_BASE_URL = env.NEXT_PUBLIC_CONSOLE_API_BASE_URL.replace(/\/+$/, "");

/** Error thrown by `console-core` endpoints (`/console-service/v1/*`).
 *  Envelope shape: `{ status: "error", error_code: string, detail: string }`. */
export class ConsoleApiError extends ApiError {
  errorCode: string | null;

  constructor(message: string, status: number, errorCode: string | null = null) {
    super(message, status, errorCode ? { code: errorCode } : null);
    this.errorCode = errorCode;
    this.name = "ConsoleApiError";
  }
}

export interface ConsoleRequestOptions extends RequestInit {
  /** Override the Bearer token (defaults to `getAccessToken()`). */
  token?: string | null;
  /** Skip default 401 redirect (e.g., inline OTP/SSO error handling). */
  skipAuthRedirect?: boolean;
}

interface ConsoleSuccessEnvelope<T> {
  status: "success";
  message?: string;
  data: T;
}

function isConsoleSuccessEnvelope(json: unknown): json is ConsoleSuccessEnvelope<unknown> {
  return (
    json !== null &&
    typeof json === "object" &&
    (json as Record<string, unknown>).status === "success" &&
    "data" in json
  );
}

/**
 * Fetch wrapper for `console-core` (`/console-service/v1/*`).
 *
 * Kept separate from `apiClient` (`src/lib/api-client.ts`) because `voiceai`
 * and `console-core` use different response envelopes:
 *   - `voiceai`: `{ ok: true, data }` / `{ ok: false, detail, error }`
 *   - `console-core`: `{ status: "success", message, data }` / `{ status: "error", error_code, detail }`
 */
export async function consoleApiClient<T>(
  endpoint: string,
  options: ConsoleRequestOptions = {}
): Promise<T> {
  const { token, skipAuthRedirect = false, headers: customHeaders, ...init } = options;
  const normalizedEndpoint = endpoint.startsWith("/") ? endpoint : `/${endpoint}`;
  const url = `${CONSOLE_API_BASE_URL}${normalizedEndpoint}`;
  const bearer = token === undefined ? getAccessToken() : token;

  const headers: HeadersInit = {
    ...(init.body instanceof FormData ? {} : { "Content-Type": "application/json" }),
    ...(bearer ? { Authorization: `Bearer ${bearer}` } : {}),
    ...customHeaders,
  };

  // Send and store the first-party HttpOnly `otoba_session` cookie issued by console-core.
  const response = await fetch(url, { ...init, headers, credentials: "include" });

  if (!response.ok) {
    const body = (await response.json().catch(() => ({}))) as Record<string, unknown>;
    const detail = Array.isArray(body.detail)
      ? body.detail
          .map((entry: { msg?: string }) => (typeof entry?.msg === "string" ? entry.msg : "Invalid request"))
          .join("; ")
      : typeof body.detail === "string" && body.detail
        ? body.detail
        : null;
    const errorCode = typeof body.error_code === "string" ? body.error_code : null;
    const message =
      detail ||
      (typeof body.message === "string" && body.message) ||
      `Request failed (${response.status})`;

    if (response.status === 401 && !skipAuthRedirect) {
      setAccessToken(null);
      if (typeof window !== "undefined") {
        window.location.replace("/signup");
      }
    }

    throw new ConsoleApiError(message, response.status, errorCode);
  }

  if (response.status === 204) {
    return {} as T;
  }

  const json: unknown = await response.json();
  if (isConsoleSuccessEnvelope(json)) {
    return json.data as T;
  }

  return json as T;
}
