/**
 * In-memory access-token holder (console-core auth/RBAC/wallet migration,
 * Phase 7). Never persisted — lost on reload by design, so there is nothing
 * for an injected script to read out of storage. A fresh token is re-minted
 * on load via `POST /auth/refresh`, which still rides the existing httponly
 * refresh cookie regardless of this change.
 *
 * `ConsolePrincipalResolver` (voiceai backend) resolves identity from the
 * `Authorization` header only, never the session cookie — once
 * `CONSOLE_AUTH_ENABLED` is on backend-side, a client that never sends this
 * header resolves to anonymous on every request. `apiClient` sends both the
 * cookie and this header unconditionally, so it works whether that flag is
 * on or off.
 */

let accessToken: string | null = null;

export function getAccessToken(): string | null {
  return accessToken;
}

export function setAccessToken(token: string | null): void {
  accessToken = token;
}
