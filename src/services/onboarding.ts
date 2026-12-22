import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { consoleApiClient } from "@/lib/console-api-client";
import { setAccessToken } from "@/lib/auth-token";
import {
  clearPendingVerification,
  savePendingVerification,
} from "@/lib/onboarding-session";
import { z } from "zod";
import {
  PROVISIONING_POLL_INTERVAL_MS,
  TERMS_VERSION,
  cityOptionSchema,
  completeOnboardingResponseSchema,
  countryOptionSchema,
  focusResponseSchema,
  googleOnboardingResponseSchema,
  onboardingProfileResponseSchema,
  onboardingSignupResponseSchema,
  onboardingStateResponseSchema,
  provisioningStatusResponseSchema,
  referralResponseSchema,
  resendOtpResponseSchema,
  stateOptionSchema,
  verifyEmailResponseSchema,
  type CompleteOnboardingInput,
  type FocusInput,
  type OnboardingProfileRequest,
  type OnboardingSignupFormInput,
  type OnboardingStateResponse,
  type ProvisioningStatusResponse,
  type ReferralInput,
  type VerifyEmailInput,
} from "@/lib/schemas/onboarding";

export const onboardingKeys = {
  state: ["onboarding", "state"] as const,
  status: ["onboarding", "status"] as const,
  countries: ["location", "countries"] as const,
  states: (countryId: string) => ["location", "states", countryId] as const,
  cities: (stateId: string) => ["location", "cities", stateId] as const,
};

/** Screen 03 — Start self-serve signup via `console-core` `POST /do_signup`.
 *  Stores pending signup in Redis and sends 6-digit OTP; Partner/User/Wallet
 *  are created only after OTP verification succeeds. */
export function useOnboardingSignup() {
  return useMutation({
    meta: { silentErrorToast: true },
    mutationFn: async (input: OnboardingSignupFormInput) => {
      const raw = await consoleApiClient<unknown>("/do_signup", {
        method: "POST",
        skipAuthRedirect: true,
        body: JSON.stringify({
          name: input.name.trim(),
          workspace_name: input.workspace_name.trim(),
          email: input.email.trim().toLowerCase(),
          password: input.password,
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

/** Screen 05 ("Tell us about you") — Save optional profile & location details (Step 1 of 3). */
export function useSaveOnboardingProfile() {
  const queryClient = useQueryClient();
  return useMutation({
    meta: { silentErrorToast: true },
    mutationFn: async (input: OnboardingProfileRequest) => {
      const raw = await consoleApiClient<unknown>("/onboarding/profile", {
        method: "POST",
        body: JSON.stringify({
          skip: Boolean(input.skip),
          designation: input.designation?.trim() || null,
          phone_number: input.phone_number?.trim() || null,
          alternate_phone_number: input.alternate_phone_number?.trim() || null,
          country_id: input.country_id?.trim() || null,
          state_id: input.state_id?.trim() || null,
          city_id: input.city_id?.trim() || null,
        }),
      });
      return onboardingProfileResponseSchema.parse(raw);
    },
    onSuccess: (data) => {
      queryClient.setQueryData<OnboardingStateResponse>(onboardingKeys.state, (prev) =>
        prev?.onboarding
          ? {
              ...prev,
              user: data.user ? { ...prev.user, ...data.user } : prev.user,
              onboarding: {
                ...prev.onboarding,
                current_step: data.current_step,
                status: data.status,
              },
            }
          : prev
      );
      queryClient.invalidateQueries({ queryKey: onboardingKeys.state });
    },
  });
}

export function useCountries() {
  return useQuery({
    queryKey: onboardingKeys.countries,
    queryFn: async () => {
      const raw = await consoleApiClient<unknown>("/countries", {
        skipAuthRedirect: true,
      });
      return z.array(countryOptionSchema).parse(raw);
    },
    staleTime: 60 * 60 * 1000,
    retry: 1,
  });
}

export function useStates(countryId: string | null | undefined) {
  return useQuery({
    queryKey: onboardingKeys.states(countryId ?? ""),
    queryFn: async () => {
      const raw = await consoleApiClient<unknown>(
        `/states?country_id=${encodeURIComponent(countryId!)}`,
        { skipAuthRedirect: true }
      );
      return z.array(stateOptionSchema).parse(raw);
    },
    enabled: Boolean(countryId),
    staleTime: 30 * 60 * 1000,
    retry: 1,
  });
}

export function useCities(stateId: string | null | undefined) {
  return useQuery({
    queryKey: onboardingKeys.cities(stateId ?? ""),
    queryFn: async () => {
      const raw = await consoleApiClient<unknown>(
        `/cities?state_id=${encodeURIComponent(stateId!)}`,
        { skipAuthRedirect: true }
      );
      return z.array(cityOptionSchema).parse(raw);
    },
    enabled: Boolean(stateId),
    staleTime: 30 * 60 * 1000,
    retry: 1,
  });
}

/** Screen 06 — Save agent focus (Step 2 of 3). */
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
