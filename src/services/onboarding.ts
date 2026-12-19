import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { consoleApiClient } from "@/lib/console-api-client";
import { setAccessToken } from "@/lib/auth-token";
import {
  clearPendingVerification,
  savePendingVerification,
} from "@/lib/onboarding-session";
import {
  PROVISIONING_POLL_INTERVAL_MS,
  TERMS_VERSION,
  completeOnboardingResponseSchema,
  focusResponseSchema,
  googleOnboardingResponseSchema,
  onboardingSignupResponseSchema,
  onboardingStateResponseSchema,
  provisioningStatusResponseSchema,
  referralResponseSchema,
  resendOtpResponseSchema,
  verifyEmailResponseSchema,
  type CompleteOnboardingInput,
  type FocusInput,
  type OnboardingSignupFormInput,
  type OnboardingStateResponse,
  type ProvisioningStatusResponse,
  type ReferralInput,
  type VerifyEmailInput,
} from "@/lib/schemas/onboarding";

export const onboardingKeys = {
  state: ["onboarding", "state"] as const,
  status: ["onboarding", "status"] as const,
};

/** Screen 03 — Start passwordless signup and send 6-digit OTP. */
export function useOnboardingSignup() {
  return useMutation({
    meta: { silentErrorToast: true },
    mutationFn: async (input: OnboardingSignupFormInput) => {
      const raw = await consoleApiClient<unknown>("/onboarding/signup", {
        method: "POST",
        skipAuthRedirect: true,
        body: JSON.stringify({
          first_name: input.first_name.trim(),
          work_email: input.work_email.trim().toLowerCase(),
          terms_accepted: true,
          terms_version: TERMS_VERSION,
        }),
      });
      const parsed = onboardingSignupResponseSchema.parse(raw);
      savePendingVerification({
        email: parsed.email,
        otpExpiresInSeconds: parsed.otp_expires_in_seconds,
        resendCooldownSeconds: parsed.resend_cooldown_seconds,
        sentAtMs: Date.now(),
      });
      return parsed;
    },
  });
}

/** Screen 03 — Google SSO endpoint wrapper (UI button stays static until Better Auth wiring). */
export function useOnboardingGoogle() {
  const queryClient = useQueryClient();
  return useMutation({
    meta: { silentErrorToast: true },
    mutationFn: async (input: { id_token: string; terms_accepted?: boolean }) => {
      const raw = await consoleApiClient<unknown>("/onboarding/google", {
        method: "POST",
        skipAuthRedirect: true,
        body: JSON.stringify({
          id_token: input.id_token,
          terms_accepted: input.terms_accepted ?? true,
          terms_version: TERMS_VERSION,
        }),
      });
      const parsed = googleOnboardingResponseSchema.parse(raw);
      setAccessToken(parsed.access_token);
      clearPendingVerification();
      return parsed;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: onboardingKeys.state });
    },
  });
}

/** Screen 04 — Verify 6-digit OTP and store issued JWT. */
export function useVerifyOnboardingEmail() {
  const queryClient = useQueryClient();
  return useMutation({
    meta: { silentErrorToast: true },
    mutationFn: async (input: VerifyEmailInput) => {
      const raw = await consoleApiClient<unknown>("/onboarding/verify-email", {
        method: "POST",
        skipAuthRedirect: true,
        body: JSON.stringify({
          work_email: input.work_email.trim().toLowerCase(),
          otp: input.otp,
        }),
      });
      const parsed = verifyEmailResponseSchema.parse(raw);
      setAccessToken(parsed.access_token);
      clearPendingVerification();
      return parsed;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: onboardingKeys.state });
    },
  });
}

/** Screen 04 — Resend 6-digit OTP code. */
export function useResendOnboardingOtp() {
  return useMutation({
    meta: { silentErrorToast: true },
    mutationFn: async (work_email: string) => {
      const raw = await consoleApiClient<unknown>("/onboarding/resend-otp", {
        method: "POST",
        skipAuthRedirect: true,
        body: JSON.stringify({ work_email: work_email.trim().toLowerCase() }),
      });
      const parsed = resendOtpResponseSchema.parse(raw);
      savePendingVerification({
        email: parsed.email,
        otpExpiresInSeconds: parsed.otp_expires_in_seconds,
        resendCooldownSeconds: parsed.resend_cooldown_seconds,
        sentAtMs: Date.now(),
      });
      return parsed;
    },
  });
}

/** Resume helper — Fetch current onboarding state for authenticated steps. */
export function useOnboardingState(enabled = true) {
  return useQuery({
    queryKey: onboardingKeys.state,
    queryFn: async () => {
      const raw = await consoleApiClient<unknown>("/onboarding/state", {
        skipAuthRedirect: true,
      });
      return onboardingStateResponseSchema.parse(raw);
    },
    enabled,
    staleTime: 0,
    refetchOnMount: "always",
    retry: false,
  });
}

/** Screen 05 — Save agent focus (Step 1 of 2). */
export function useSaveOnboardingFocus() {
  const queryClient = useQueryClient();
  return useMutation({
    meta: { silentErrorToast: true },
    mutationFn: async (input: FocusInput) => {
      const raw = await consoleApiClient<unknown>("/onboarding/focus", {
        method: "POST",
        body: JSON.stringify({
          agent_focus: input.agent_focus,
          agent_focus_custom:
            input.agent_focus === "something_else" ? input.agent_focus_custom?.trim() || null : null,
        }),
      });
      return focusResponseSchema.parse(raw);
    },
    onSuccess: (data) => {
      queryClient.setQueryData<OnboardingStateResponse>(onboardingKeys.state, (prev) =>
        prev?.onboarding
          ? {
              ...prev,
              onboarding: {
                ...prev.onboarding,
                current_step: data.current_step,
                status: data.status,
                agent_focus: data.agent_focus,
                agent_focus_custom: data.agent_focus_custom ?? null,
              },
            }
          : prev
      );
      queryClient.invalidateQueries({ queryKey: onboardingKeys.state });
    },
  });
}

/** Screen 06 — Save referral source (or skip) and kick off async provisioning. */
export function useSaveOnboardingReferral() {
  const queryClient = useQueryClient();
  return useMutation({
    meta: { silentErrorToast: true },
    mutationFn: async (input: ReferralInput) => {
      const payload = input.skip
        ? { skip: true }
        : {
            skip: false,
            referral_source: input.referral_source,
            referral_source_other:
              input.referral_source === "other" ? input.referral_source_other?.trim() || null : null,
          };
      const raw = await consoleApiClient<unknown>("/onboarding/referral", {
        method: "POST",
        body: JSON.stringify(payload),
      });
      return referralResponseSchema.parse(raw);
    },
    onSuccess: (data) => {
      queryClient.setQueryData<OnboardingStateResponse>(onboardingKeys.state, (prev) =>
        prev?.onboarding
          ? {
              ...prev,
              onboarding: {
                ...prev.onboarding,
                current_step: data.current_step,
                status: data.status,
                agent_focus: data.agent_focus ?? prev.onboarding.agent_focus,
                provisioning_steps: data.provisioning_steps,
              },
            }
          : prev
      );
      queryClient.invalidateQueries({ queryKey: onboardingKeys.state });
      queryClient.setQueryData<ProvisioningStatusResponse>(onboardingKeys.status, (prev) => ({
        current_step: data.current_step,
        status: data.status,
        first_name: prev?.first_name ?? null,
        workspace_name: data.workspace_name ?? prev?.workspace_name ?? null,
        agent_focus: data.agent_focus ?? prev?.agent_focus ?? null,
        provisioning_steps: data.provisioning_steps,
        draft_agent_id: prev?.draft_agent_id ?? null,
        starter_kb_id: prev?.starter_kb_id ?? null,
        error: null,
      }));
    },
  });
}

/** Screen 07 — Poll provisioning status every 1500ms while provisioning. */
export function useOnboardingStatus({
  enabled = true,
  timedOut = false,
}: {
  enabled?: boolean;
  timedOut?: boolean;
} = {}) {
  const queryClient = useQueryClient();
  return useQuery({
    queryKey: onboardingKeys.status,
    queryFn: async () => {
      const raw = await consoleApiClient<unknown>("/onboarding/status");
      const parsed = provisioningStatusResponseSchema.parse(raw);
      if (parsed.status === "ready" || parsed.status === "completed") {
        // Sync cached onboarding state immediately so navigating to /onboarding/ready
        // doesn't bounce back to /onboarding/setting-up on a stale cache entry.
        queryClient.setQueryData<OnboardingStateResponse>(onboardingKeys.state, (prev) =>
          prev?.onboarding
            ? {
                ...prev,
                partner:
                  parsed.workspace_name && !prev.partner?.name
                    ? { ...prev.partner, name: parsed.workspace_name }
                    : prev.partner,
                onboarding: {
                  ...prev.onboarding,
                  current_step: parsed.current_step,
                  status: parsed.status,
                  agent_focus: parsed.agent_focus ?? prev.onboarding.agent_focus,
                  provisioning_steps: parsed.provisioning_steps,
                  draft_agent_id: parsed.draft_agent_id ?? prev.onboarding.draft_agent_id,
                  starter_kb_id: parsed.starter_kb_id ?? prev.onboarding.starter_kb_id,
                },
              }
            : prev
        );
      }
      return parsed;
    },
    enabled,
    retry: false,
    refetchInterval: (query) => {
      if (timedOut) return false;
      const status = query.state.data?.status;
      if (status === "ready" || status === "failed" || status === "completed") {
        return false;
      }
      return PROVISIONING_POLL_INTERVAL_MS;
    },
  });
}

/** Screen 07 — Retry failed provisioning steps. */
export function useRetryProvisioning() {
  const queryClient = useQueryClient();
  return useMutation({
    meta: { silentErrorToast: true },
    mutationFn: async () => {
      const raw = await consoleApiClient<unknown>("/onboarding/retry-provisioning", {
        method: "POST",
      });
      return provisioningStatusResponseSchema.parse(raw);
    },
    onSuccess: (data) => {
      queryClient.setQueryData(onboardingKeys.status, data);
      queryClient.invalidateQueries({ queryKey: onboardingKeys.state });
    },
  });
}

/** Screen 08 — Record entry action, complete onboarding, and replace stored JWT
 *  with the refreshed `access_token` carrying the newly provisioned `partner_id`. */
export function useCompleteOnboarding() {
  const queryClient = useQueryClient();
  return useMutation({
    meta: { silentErrorToast: true },
    mutationFn: async (input: CompleteOnboardingInput) => {
      const raw = await consoleApiClient<unknown>("/onboarding/complete", {
        method: "POST",
        body: JSON.stringify(input),
      });
      const parsed = completeOnboardingResponseSchema.parse(raw);
      if (parsed.access_token) {
        setAccessToken(parsed.access_token);
      }
      return parsed;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: onboardingKeys.state });
    },
  });
}
