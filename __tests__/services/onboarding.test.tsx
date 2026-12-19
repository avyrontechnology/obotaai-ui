import { renderHook, act } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { getAccessToken, setAccessToken } from "@/lib/auth-token";
import { loadPendingVerification } from "@/lib/onboarding-session";
import {
  useCompleteOnboarding,
  useOnboardingSignup,
  useSaveOnboardingReferral,
  useVerifyOnboardingEmail,
} from "@/services/onboarding";

function createWrapper() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return function Wrapper({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  };
}

describe("onboarding services", () => {
  beforeEach(() => {
    setAccessToken(null);
    window.sessionStorage.clear();
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("useOnboardingSignup sends terms_accepted and persists pending email", async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      status: 201,
      json: async () => ({
        status: "success",
        message: "Verification code sent.",
        data: {
          email: "sam@acme.com",
          otp_expires_in_seconds: 300,
          resend_cooldown_seconds: 30,
          current_step: "verify_email",
        },
      }),
    } as Response);

    const { result } = renderHook(() => useOnboardingSignup(), { wrapper: createWrapper() });
    await act(async () => {
      await result.current.mutateAsync({ first_name: "Sam", work_email: "sam@acme.com" });
    });

    const [, init] = (global.fetch as jest.Mock).mock.calls[0] as [string, RequestInit];
    expect(JSON.parse(init.body as string)).toMatchObject({
      first_name: "Sam",
      work_email: "sam@acme.com",
      terms_accepted: true,
      terms_version: "2026-01",
    });
    expect(loadPendingVerification()?.email).toBe("sam@acme.com");
  });

  it("useVerifyOnboardingEmail stores JWT and clears pending verification", async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        status: "success",
        message: "Email verified.",
        data: {
          access_token: "jwt-verified",
          token_type: "bearer",
          user: { id: "u1", name: "Sam", email: "sam@acme.com" },
          onboarding: { current_step: "focus", status: "in_progress" },
        },
      }),
    } as Response);

    const { result } = renderHook(() => useVerifyOnboardingEmail(), { wrapper: createWrapper() });
    await act(async () => {
      await result.current.mutateAsync({ work_email: "sam@acme.com", otp: "481920" });
    });

    expect(getAccessToken()).toBe("jwt-verified");
    expect(loadPendingVerification()).toBeNull();
  });

  it("useSaveOnboardingReferral sends skip payload cleanly", async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        status: "success",
        data: {
          current_step: "provisioning",
          status: "provisioning",
          workspace_name: "Acme",
          agent_focus: "customer_support",
          provisioning_steps: [
            { key: "workspace", label: "Created your Acme workspace", status: "in_progress" },
          ],
        },
      }),
    } as Response);

    const { result } = renderHook(() => useSaveOnboardingReferral(), { wrapper: createWrapper() });
    await act(async () => {
      await result.current.mutateAsync({ skip: true });
    });

    const [, init] = (global.fetch as jest.Mock).mock.calls[0] as [string, RequestInit];
    expect(JSON.parse(init.body as string)).toEqual({ skip: true });
  });

  it("useCompleteOnboarding replaces stored access_token with refreshed JWT", async () => {
    setAccessToken("jwt-without-partner");
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        status: "success",
        message: "Onboarding completed.",
        data: {
          current_step: "completed",
          status: "completed",
          entry_action: "open_draft",
          partner_id: "partner-123",
          draft_agent_id: "agt_1",
          redirect_to: "/agents/agt_1/setup",
          access_token: "jwt-with-partner",
          token_type: "bearer",
        },
      }),
    } as Response);

    const { result } = renderHook(() => useCompleteOnboarding(), { wrapper: createWrapper() });
    await act(async () => {
      await result.current.mutateAsync({ entry_action: "open_draft" });
    });

    expect(getAccessToken()).toBe("jwt-with-partner");
  });
});
