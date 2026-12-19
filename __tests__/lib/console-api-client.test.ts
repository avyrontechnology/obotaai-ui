import { ConsoleApiError, consoleApiClient } from "@/lib/console-api-client";
import { getAccessToken, setAccessToken } from "@/lib/auth-token";

function mockFetch(status: number, body: unknown, statusText = "Error") {
  global.fetch = jest.fn().mockResolvedValue({
    ok: status >= 200 && status < 300,
    status,
    statusText,
    json: () => (body instanceof Error ? Promise.reject(body) : Promise.resolve(body)),
  } as Response);
}

describe("consoleApiClient", () => {
  afterEach(() => {
    setAccessToken(null);
    window.sessionStorage.clear();
    jest.restoreAllMocks();
  });

  it("unwraps the console-core success envelope", async () => {
    mockFetch(201, {
      status: "success",
      message: "Verification code sent.",
      data: { email: "sam@acme.com", otp_expires_in_seconds: 300 },
    });

    const result = await consoleApiClient<{ email: string }>("/onboarding/signup", {
      method: "POST",
      body: JSON.stringify({ first_name: "Sam" }),
    });

    expect(result).toEqual({ email: "sam@acme.com", otp_expires_in_seconds: 300 });
  });

  it("sends credentials: include and in-memory Authorization Bearer token when held", async () => {
    setAccessToken("jwt-123");
    mockFetch(200, { status: "success", data: { ok: true } });

    await consoleApiClient("/onboarding/state");

    const [, init] = (global.fetch as jest.Mock).mock.calls[0] as [string, RequestInit];
    expect((init.headers as Record<string, string>).Authorization).toBe("Bearer jwt-123");
    expect(init.credentials).toBe("include");
    expect(window.sessionStorage.getItem("otoba_access_token")).toBeNull();
  });

  it("includes credentials even without an in-memory access token (cookie auth)", async () => {
    mockFetch(200, { status: "success", data: { ok: true } });

    await consoleApiClient("/onboarding/state");

    const [, init] = (global.fetch as jest.Mock).mock.calls[0] as [string, RequestInit];
    expect((init.headers as Record<string, string>).Authorization).toBeUndefined();
    expect(init.credentials).toBe("include");
  });

  it("throws ConsoleApiError with errorCode and detail on error envelope", async () => {
    mockFetch(409, {
      status: "error",
      error_code: "RESOURCE_CONFLICT_REQUEST",
      detail: "Account already exists. Please log in.",
    });

    await expect(consoleApiClient("/onboarding/signup", { method: "POST" })).rejects.toMatchObject({
      name: "ConsoleApiError",
      status: 409,
      errorCode: "RESOURCE_CONFLICT_REQUEST",
      message: "Account already exists. Please log in.",
    });
  });

  it("clears token on 401 when skipAuthRedirect is false", async () => {
    setAccessToken("expired-jwt");
    mockFetch(401, { status: "error", error_code: "UNAUTHORIZED", detail: "Token expired" });

    // jsdom logs an error when window.location.replace navigates — silence for this test
    const consoleError = jest.spyOn(console, "error").mockImplementation(() => {});
    await expect(consoleApiClient("/onboarding/state")).rejects.toBeInstanceOf(ConsoleApiError);
    expect(getAccessToken()).toBeNull();
    consoleError.mockRestore();
  });

  it("preserves token on 401 when skipAuthRedirect is true", async () => {
    setAccessToken("tok-keep");
    mockFetch(401, { status: "error", error_code: "UNAUTHORIZED", detail: "Invalid OTP" });

    await expect(
      consoleApiClient("/onboarding/verify-email", { method: "POST", skipAuthRedirect: true })
    ).rejects.toBeInstanceOf(ConsoleApiError);
    expect(getAccessToken()).toBe("tok-keep");
  });
});
