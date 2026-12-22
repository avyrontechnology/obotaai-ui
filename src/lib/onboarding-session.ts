/**
 * Tab-scoped storage for pending email verification state (Screen 03 → 04).
 * Keeps the email and resend cooldown intact across page reloads without
 * leaking PII into the URL query string.
 */

const PENDING_EMAIL_KEY = "otoba_onboarding_pending_email";

export interface PendingVerificationState {
  email: string;
  otpExpiresInSeconds: number;
  resendCooldownSeconds: number;
  sentAtMs: number;
}

export function savePendingVerification(state: PendingVerificationState): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(PENDING_EMAIL_KEY, JSON.stringify(state));
  } catch {
    // Ignore restricted storage errors.
  }
}

export function loadPendingVerification(): PendingVerificationState | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(PENDING_EMAIL_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PendingVerificationState>;
    if (
      typeof parsed.email !== "string" ||
      !parsed.email ||
      typeof parsed.resendCooldownSeconds !== "number" ||
      typeof parsed.sentAtMs !== "number"
    ) {
      return null;
    }
    return {
      email: parsed.email,
      otpExpiresInSeconds:
        typeof parsed.otpExpiresInSeconds === "number" ? parsed.otpExpiresInSeconds : 300,
      resendCooldownSeconds: parsed.resendCooldownSeconds,
      sentAtMs: parsed.sentAtMs,
    };
  } catch {
    return null;
  }
}

export function clearPendingVerification(): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.removeItem(PENDING_EMAIL_KEY);
  } catch {
    // Ignore restricted storage errors.
  }
}
