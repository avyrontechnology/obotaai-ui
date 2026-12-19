import { NextResponse, type NextRequest } from "next/server";
import {
  RETURN_TO_COOKIE,
  SIGNED_OUT_COOKIE,
  isOnboardingPath,
  isPublicAuthPath,
  isPublicWidgetPath,
  sanitizeReturnTo,
} from "@/lib/auth-routes";

const SESSION_COOKIE = "otoba_session";

/**
 * Clickjacking guard (spec 0038 Phase E). Every page is `frame-ancestors
 * 'self'` by default — the authenticated console must never render inside
 * someone else's frame. The one deliberate exception is the embeddable
 * widget page itself, which exists ONLY to be framed by a third-party
 * site; any origin may embed it, since the real access control is the
 * per-agent secret in the URL fragment, not the framing origin.
 */
const DEFAULT_CSP = "frame-ancestors 'self'";
const WIDGET_CSP = "frame-ancestors *";

function withCsp(response: NextResponse, pathname: string): NextResponse {
  response.headers.set("Content-Security-Policy", isPublicWidgetPath(pathname) ? WIDGET_CSP : DEFAULT_CSP);
  return response;
}

/**
 * Session-presence gate. Validity is checked server-side on every API call
 * (401 → login redirect in api-client); middleware only keeps logged-out
 * visitors out of app routes without a round trip.
 *
 * Split-deployment guard: the session cookie is scoped to the API host. When
 * the UI is served from a different host (e.g. Vercel frontend + separate
 * API), this proxy can never see the cookie — enforcing the gate here would
 * bounce freshly logged-in users straight back to /login forever. In that
 * case we skip the presence redirect and let the client-side 401 handling
 * in api-client do the gating (it talks to the API host, so it sees auth).
 */
function isSameSiteDeployment(request: NextRequest): boolean {
  const raw = process.env.NEXT_PUBLIC_API_BASE_URL;
  // Same-origin path (/api/v1 via the next.config proxy): the cookie is ours.
  if (!raw || raw.startsWith("/")) return true;
  try {
    return new URL(raw).hostname === request.nextUrl.hostname;
  } catch {
    return true;
  }
}

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (
    pathname.startsWith("/_next") ||
    // Same-origin API proxies (next.config rewrites): auth is the backend's job.
    pathname.startsWith("/api/") ||
    pathname.startsWith("/console-service/") ||
    pathname.startsWith("/brand") ||
    pathname === "/favicon.ico" ||
    pathname.includes(".") ||
    // Onboarding flow authenticates via console-core Bearer JWT (sessionStorage),
    // not the legacy `otoba_session` cookie — never bounce in either direction.
    isOnboardingPath(pathname) ||
    // Public embeddable widget page: no session gate either way (see
    // `isPublicWidgetPath`'s doc — it never bounces, authenticated or not).
    isPublicWidgetPath(pathname)
  ) {
    return withCsp(NextResponse.next(), pathname);
  }

  const isPublic = isPublicAuthPath(pathname);
  const hasSession = Boolean(request.cookies.get(SESSION_COOKIE)?.value);

  if (!isPublic && !hasSession && !isSameSiteDeployment(request)) {
    // Cross-site UI/API: the cookie check above can never pass here.
    // Render the route and let api-client's 401 → /login redirect decide.
    return withCsp(NextResponse.next(), pathname);
  }

  if (!isPublic && !hasSession) {
    // Clean URL: the return path rides in a short-lived cookie, not `?next=`.
    const response = NextResponse.redirect(new URL("/login", request.url));
    const returnTo = sanitizeReturnTo(pathname + request.nextUrl.search);
    if (returnTo) {
      response.cookies.set(RETURN_TO_COOKIE, returnTo, { path: "/", maxAge: 600, sameSite: "lax" });
    }
    return withCsp(response, pathname);
  }
  if (isPublic && hasSession && pathname !== "/accept-invite") {
    // A 401 bounce flags the session as stale: drop it and show the page
    // instead of redirecting back into the app (which would loop).
    if (request.cookies.get(SIGNED_OUT_COOKIE)?.value) {
      const response = NextResponse.next();
      response.cookies.delete(SESSION_COOKIE);
      response.cookies.delete(SIGNED_OUT_COOKIE);
      return withCsp(response, pathname);
    }
    return withCsp(NextResponse.redirect(new URL("/", request.url)), pathname);
  }
  return withCsp(NextResponse.next(), pathname);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
