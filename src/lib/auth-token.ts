/**
 * In-memory access-token holder (console-core auth/RBAC/wallet migration,
 * Phase 7). Never persisted to Web Storage — `console-core` issues an HttpOnly
 * `otoba_session` cookie for reload/cross-tab continuity, keeping raw JWTs out
 * of `localStorage`/`sessionStorage`.
 *
 * `ConsolePrincipalResolver` (voiceai backend) resolves identity from the
 * `Authorization` header only once `CONSOLE_AUTH_ENABLED` is on backend-side;
 * `apiClient` and `consoleApiClient` send both the cookie (`credentials:
 * "include"`) and this header when present.
 */

let accessToken: string | null = null;

export function getAccessToken(): string | null {
  return accessToken;
}

export function setAccessToken(token: string | null): void {
  accessToken = token;
}
