import type { NextConfig } from "next";

/**
 * Same-origin API proxy (on by default).
 *
 * The engine keeps the session in an httpOnly cookie on its own host. When the
 * UI runs on another site (localhost, Vercel), that cookie is third-party and
 * Brave / Chrome tracking protection drop it — login "succeeds", then
 * /auth/me and /wallet 401 and the app logs out.
 *
 * So when NEXT_PUBLIC_API_BASE_URL is an absolute URL (as on Vercel today),
 * the build:
 *   1. rewrites /api/v1/* on this app to that engine URL, and
 *   2. inlines NEXT_PUBLIC_API_BASE_URL as "/api/v1" for the bundle,
 * so the browser only ever talks to the UI origin and the cookie is
 * first-party. No deployment env change is needed.
 *
 * Realtime sockets still connect straight to NEXT_PUBLIC_WS_BASE_URL
 * (authenticated by the single-use ?ticket=, no cookie needed).
 * Set API_PROXY=off to call the engine directly instead.
 */
const API_PROXY_PATH = "/api/v1";
const CONSOLE_API_PROXY_PATH = "/console-service/v1";

function resolveProxyTarget(raw: string | undefined): string | undefined {
  if (process.env.API_PROXY?.trim().toLowerCase() === "off") return undefined;
  const configured = raw?.trim().replace(/\/+$/, "");
  if (!configured) return undefined;
  try {
    const url = new URL(configured);
    return url.protocol === "http:" || url.protocol === "https:" ? configured : undefined;
  } catch {
    return undefined; // already a same-origin path (or invalid — env.ts reports it)
  }
}

const apiProxyTarget = resolveProxyTarget(process.env.NEXT_PUBLIC_API_BASE_URL);
const consoleApiProxyTarget = resolveProxyTarget(process.env.NEXT_PUBLIC_CONSOLE_API_BASE_URL);

const inlinedEnv: Record<string, string> = {
  ...(apiProxyTarget ? { NEXT_PUBLIC_API_BASE_URL: API_PROXY_PATH } : {}),
  ...(consoleApiProxyTarget ? { NEXT_PUBLIC_CONSOLE_API_BASE_URL: CONSOLE_API_PROXY_PATH } : {}),
};

const nextConfig: NextConfig = {
  ...(Object.keys(inlinedEnv).length > 0 ? { env: inlinedEnv } : {}),
  async rewrites() {
    const rules = [];
    if (apiProxyTarget) {
      rules.push({ source: `${API_PROXY_PATH}/:path*`, destination: `${apiProxyTarget}/:path*` });
    }
    if (consoleApiProxyTarget) {
      rules.push({
        source: `${CONSOLE_API_PROXY_PATH}/:path*`,
        destination: `${consoleApiProxyTarget}/:path*`,
      });
    }
    return rules;
  },
};

export default nextConfig;
