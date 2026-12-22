import { z } from "zod";

export const TERMS_VERSION = "2026-01";
export const PROVISIONING_POLL_INTERVAL_MS = 1500;
export const PROVISIONING_TIMEOUT_MS = 90_000;

/* ------------------------------------------------------------------------ */
/* Enums                                                                    */
/* ------------------------------------------------------------------------ */

export const onboardingStepSchema = z.enum([
  "verify_email",
  "profile",
  "focus",
  "referral",
  "provisioning",
  "ready",
  "completed",
]);
export type OnboardingStep = z.infer<typeof onboardingStepSchema>;

export const onboardingStatusSchema = z.enum([
  "in_progress",
  "provisioning",
  "ready",
  "failed",
  "completed",
]);
export type OnboardingStatus = z.infer<typeof onboardingStatusSchema>;

export const agentFocusSchema = z.enum([
  "customer_support",
  "sales",
  "operations",
  "marketing",
  "research",
  "something_else",
]);
export type AgentFocus = z.infer<typeof agentFocusSchema>;

export const referralSourceSchema = z.enum([
  "linkedin",
  "friend_or_colleague",
  "google_search",
  "youtube",
  "newsletter_or_blog",
  "event_or_meetup",
  "other",
]);
export type ReferralSource = z.infer<typeof referralSourceSchema>;

export const entryActionSchema = z.enum([
  "open_draft",
  "start_tour",
  "skip_to_dashboard",
]);
export type EntryAction = z.infer<typeof entryActionSchema>;

export const provisioningStepStatusSchema = z.enum([
  "pending",
  "in_progress",
  "completed",
  "failed",
]);
export type ProvisioningStepStatus = z.infer<typeof provisioningStepStatusSchema>;

export const provisioningStepSchema = z.object({
  key: z.string(),
  label: z.string(),
  status: provisioningStepStatusSchema,
});
export type ProvisioningStep = z.infer<typeof provisioningStepSchema>;

/** `GET /onboarding/state` documents `{}` when empty, while `/referral` and
 *  `/status` return an array. Normalize both to an array so UI code stays uniform. */
export const normalizedProvisioningStepsSchema = z.preprocess((value) => {
  if (Array.isArray(value)) return value;
  if (value && typeof value === "object" && Object.keys(value as Record<string, unknown>).length === 0) {
    return [];
  }
  return [];
}, z.array(provisioningStepSchema));

/* ------------------------------------------------------------------------ */
/* Form / Request Schemas                                                   */
/* ------------------------------------------------------------------------ */

const NAME_REGEX = /^[A-Za-z]+([ '\-.][A-Za-z]+)*\.?$/;
const PASSWORD_REGEX = /^(?=.*[A-Z])(?=.*[a-z])(?=.*\d)(?=.*[!@#$%^&*(),.?":{}|<>]).{8,}$/;
const PHONE_REGEX = /^\+[1-9]\d{7,14}$/;

export const onboardingSignupFormSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Full name must be at least 2 characters")
    .max(56, "Full name must be 56 characters or fewer")
    .regex(NAME_REGEX, "Name contains invalid characters"),
  workspace_name: z
    .string()
    .trim()
    .min(2, "Workspace name must be at least 2 characters")
    .max(128, "Workspace name must be 128 characters or fewer"),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .email("Enter a valid work email"),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters")
    .regex(
      PASSWORD_REGEX,
      "Include an uppercase letter, a lowercase letter, a number, and a special character"
    ),
});
export type OnboardingSignupFormInput = z.infer<typeof onboardingSignupFormSchema>;

export const onboardingProfileFormSchema = z.object({
  designation: z.string().max(128, "Keep your role under 128 characters").optional(),
  phone_number: z
    .string()
    .optional()
    .refine(
      (value) => !value || value.trim() === "" || PHONE_REGEX.test(value.trim()),
      { message: "Enter a valid phone number (e.g., +919988776655)" }
    ),
  alternate_phone_number: z
    .string()
    .optional()
    .refine(
      (value) => !value || value.trim() === "" || PHONE_REGEX.test(value.trim()),
      { message: "Enter a valid phone number (e.g., +919988776655)" }
    ),
  country_id: z.string().optional(),
  state_id: z.string().optional(),
  city_id: z.string().optional(),
});
export type OnboardingProfileFormInput = z.infer<typeof onboardingProfileFormSchema>;

export type OnboardingProfileRequest = OnboardingProfileFormInput & {
  skip?: boolean;
};

export const countryOptionSchema = z.object({
  id: z.string(),
  name: z.string(),
  code: z.string().nullable().optional(),
});
export type CountryOption = z.infer<typeof countryOptionSchema>;

export const stateOptionSchema = z.object({
  id: z.string(),
  name: z.string(),
  country_id: z.string().nullable().optional(),
});
export type StateOption = z.infer<typeof stateOptionSchema>;

export const cityOptionSchema = z.object({
  id: z.string(),
  name: z.string(),
  state_id: z.string().nullable().optional(),
});
export type CityOption = z.infer<typeof cityOptionSchema>;

export const verifyEmailRequestSchema = z.object({
  work_email: z.string().trim().toLowerCase().email("Enter a valid work email"),
  otp: z.string().regex(/^\d{6}$/, "Enter the 6-digit code"),
});
export type VerifyEmailInput = z.infer<typeof verifyEmailRequestSchema>;

export const focusRequestSchema = z
  .object({
    agent_focus: agentFocusSchema,
    agent_focus_custom: z.string().trim().max(500, "Keep your description under 500 characters").nullable().optional(),
  })
  .superRefine((data, ctx) => {
    if (data.agent_focus === "something_else") {
      if (!data.agent_focus_custom || data.agent_focus_custom.trim().length === 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["agent_focus_custom"],
          message: "Tell us briefly what your agents will help with",
        });
      }
    }
  });
export type FocusInput = z.infer<typeof focusRequestSchema>;

export const referralRequestSchema = z.discriminatedUnion("skip", [
  z.object({
    skip: z.literal(true),
  }),
  z.object({
    skip: z.literal(false),
    referral_source: referralSourceSchema,
    referral_source_other: z
      .string()
      .trim()
      .max(200, "Keep your answer under 200 characters")
      .nullable()
      .optional(),
  }),
]);
export type ReferralInput = z.infer<typeof referralRequestSchema>;

export const completeOnboardingRequestSchema = z.object({
  entry_action: entryActionSchema,
});
export type CompleteOnboardingInput = z.infer<typeof completeOnboardingRequestSchema>;

/* ------------------------------------------------------------------------ */
/* API Response Schemas (inside `console-core` `data`)                      */
/* ------------------------------------------------------------------------ */

export const onboardingSignupResponseSchema = z.object({
  email: z.string().email(),
  workspace_name: z.string().optional(),
  otp_expires_in_seconds: z.number(),
  resend_cooldown_seconds: z.number(),
  current_step: onboardingStepSchema,
});
export type OnboardingSignupResponse = z.infer<typeof onboardingSignupResponseSchema>;

export const onboardingProfileResponseSchema = z.object({
  current_step: onboardingStepSchema,
  status: onboardingStatusSchema,
  user: z
    .object({
      id: z.string(),
      name: z.string().nullable().optional(),
      first_name: z.string().nullable().optional(),
      email: z.string().email(),
      designation: z.string().nullable().optional(),
      phone_number: z.string().nullable().optional(),
      alternate_phone_number: z.string().nullable().optional(),
      country_id: z.string().nullable().optional(),
      state_id: z.string().nullable().optional(),
      city_id: z.string().nullable().optional(),
    })
    .optional(),
});
export type OnboardingProfileResponse = z.infer<typeof onboardingProfileResponseSchema>;

export const resendOtpResponseSchema = z.object({
  email: z.string().email(),
  otp_expires_in_seconds: z.number(),
  resend_cooldown_seconds: z.number(),
  resend_count: z.number(),
});
export type ResendOtpResponse = z.infer<typeof resendOtpResponseSchema>;

export const verifyEmailResponseSchema = z.object({
  access_token: z.string(),
  token_type: z.string().default("bearer"),
  user: z.object({
    id: z.string(),
    name: z.string().nullable().optional(),
    first_name: z.string().nullable().optional(),
    email: z.string().email(),
    avatar_url: z.string().nullable().optional(),
    is_email_verified: z.boolean().optional(),
    is_obotaai_enabled: z.boolean().optional(),
  }),
  partner: z
    .object({
      id: z.string().nullable().optional(),
      name: z.string().nullable().optional(),
      slug: z.string().nullable().optional(),
    })
    .nullable()
    .optional(),
  onboarding: z.object({
    current_step: onboardingStepSchema,
    status: onboardingStatusSchema,
  }),
});
export type VerifyEmailResponse = z.infer<typeof verifyEmailResponseSchema>;

export const googleOnboardingResponseSchema = verifyEmailResponseSchema.extend({
  is_new_user: z.boolean().optional(),
});
export type GoogleOnboardingResponse = z.infer<typeof googleOnboardingResponseSchema>;

export const onboardingStateResponseSchema = z.object({
  user: z.object({
    id: z.string(),
    first_name: z.string().nullable().optional(),
    name: z.string().nullable().optional(),
    email: z.string().email(),
    designation: z.string().nullable().optional(),
    phone_number: z.string().nullable().optional(),
    alternate_phone_number: z.string().nullable().optional(),
    country_id: z.string().nullable().optional(),
    state_id: z.string().nullable().optional(),
    city_id: z.string().nullable().optional(),
    walkthrough_status: z.string().nullable().optional(),
    is_walkthrough_completed: z.boolean().optional(),
  }),
  partner: z
    .object({
      id: z.string().nullable().optional(),
      name: z.string().nullable().optional(),
      slug: z.string().nullable().optional(),
    })
    .nullable()
    .optional(),
  onboarding: z
    .object({
      current_step: onboardingStepSchema,
      status: onboardingStatusSchema,
      agent_focus: agentFocusSchema.nullable().optional(),
      agent_focus_custom: z.string().nullable().optional(),
      referral_source: referralSourceSchema.nullable().optional(),
      referral_source_other: z.string().nullable().optional(),
      provisioning_steps: normalizedProvisioningStepsSchema.default([]),
      draft_agent_id: z.string().nullable().optional(),
      starter_kb_id: z.string().nullable().optional(),
      entry_action: entryActionSchema.nullable().optional(),
    })
    .nullable(),
});
export type OnboardingStateResponse = z.infer<typeof onboardingStateResponseSchema>;

/** Narrowed state passed to guarded onboarding steps (05–08) where `onboarding` is non-null. */
export type ActiveOnboardingStateResponse = Omit<OnboardingStateResponse, "onboarding"> & {
  onboarding: NonNullable<OnboardingStateResponse["onboarding"]>;
};

export const focusResponseSchema = z.object({
  current_step: onboardingStepSchema,
  status: onboardingStatusSchema,
  agent_focus: agentFocusSchema,
  agent_focus_custom: z.string().nullable().optional(),
});
export type FocusResponse = z.infer<typeof focusResponseSchema>;

export const referralResponseSchema = z.object({
  current_step: onboardingStepSchema,
  status: onboardingStatusSchema,
  workspace_name: z.string().nullable().optional(),
  agent_focus: agentFocusSchema.nullable().optional(),
  provisioning_steps: normalizedProvisioningStepsSchema.default([]),
});
export type ReferralResponse = z.infer<typeof referralResponseSchema>;

export const provisioningStatusResponseSchema = z.object({
  current_step: onboardingStepSchema,
  status: onboardingStatusSchema,
  first_name: z.string().nullable().optional(),
  workspace_name: z.string().nullable().optional(),
  agent_focus: agentFocusSchema.nullable().optional(),
  provisioning_steps: normalizedProvisioningStepsSchema.default([]),
  draft_agent_id: z.string().nullable().optional(),
  starter_kb_id: z.string().nullable().optional(),
  error: z.string().nullable().optional(),
});
export type ProvisioningStatusResponse = z.infer<typeof provisioningStatusResponseSchema>;

export const completeOnboardingResponseSchema = z.object({
  current_step: onboardingStepSchema,
  status: onboardingStatusSchema,
  entry_action: entryActionSchema,
  partner_id: z.string().nullable().optional(),
  draft_agent_id: z.string().nullable().optional(),
  redirect_to: z.string().nullable().optional(),
  access_token: z.string().optional(),
  token_type: z.string().optional(),
});
export type CompleteOnboardingResponse = z.infer<typeof completeOnboardingResponseSchema>;

/* ------------------------------------------------------------------------ */
/* Route & Label Helpers                                                    */
/* ------------------------------------------------------------------------ */

export function onboardingStepToPath(step: OnboardingStep): string {
  switch (step) {
    case "verify_email":
      return "/onboarding/verify-email";
    case "profile":
      return "/onboarding/about-you";
    case "focus":
      return "/onboarding/focus";
    case "referral":
      return "/onboarding/referral";
    case "provisioning":
      return "/onboarding/setting-up";
    case "ready":
      return "/onboarding/ready";
    case "completed":
      return "/";
  }
}

export const AGENT_FOCUS_LABELS: Record<AgentFocus, string> = {
  customer_support: "customer support",
  sales: "sales",
  operations: "operations",
  marketing: "marketing",
  research: "research",
  something_else: "custom workflows",
};

/** Short adjective for Screen 08 copy ("Your support agent draft is ready"). */
export const AGENT_FOCUS_SHORT_LABELS: Record<AgentFocus, string> = {
  customer_support: "support",
  sales: "sales",
  operations: "operations",
  marketing: "marketing",
  research: "research",
  something_else: "custom",
};

export function getAgentFocusLabel(
  focus: AgentFocus | null | undefined,
  custom?: string | null
): string {
  if (!focus) return "your team";
  if (focus === "something_else" && custom?.trim()) return custom.trim();
  return AGENT_FOCUS_LABELS[focus];
}

export function getAgentFocusShortLabel(focus: AgentFocus | null | undefined): string {
  if (!focus) return "first";
  return AGENT_FOCUS_SHORT_LABELS[focus];
}

/** Validate `redirect_to` from backend so we only ever navigate to safe,
 *  same-origin relative paths. */
export function sanitizeOnboardingRedirect(target: string | null | undefined, fallback: string): string {
  if (!target || !target.startsWith("/") || target.startsWith("//") || target.startsWith("/\\")) {
    return fallback;
  }
  return target;
}
