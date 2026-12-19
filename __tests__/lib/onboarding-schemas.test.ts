import {
  focusRequestSchema,
  onboardingSignupFormSchema,
  onboardingStateResponseSchema,
  onboardingStepToPath,
  referralRequestSchema,
  sanitizeOnboardingRedirect,
  verifyEmailRequestSchema,
} from "@/lib/schemas/onboarding";

describe("onboarding schemas", () => {
  it("validates and normalizes signup inputs", () => {
    const parsed = onboardingSignupFormSchema.parse({
      first_name: "  Sam  ",
      work_email: "  SAM@Acme.com ",
    });
    expect(parsed).toEqual({ first_name: "Sam", work_email: "sam@acme.com" });

    expect(
      onboardingSignupFormSchema.safeParse({ first_name: "S", work_email: "sam@acme.com" }).success
    ).toBe(false);
    expect(
      onboardingSignupFormSchema.safeParse({ first_name: "Sam", work_email: "not-an-email" }).success
    ).toBe(false);
  });

  it("requires exactly 6 numeric digits for OTP", () => {
    expect(
      verifyEmailRequestSchema.safeParse({ work_email: "sam@acme.com", otp: "481920" }).success
    ).toBe(true);
    expect(
      verifyEmailRequestSchema.safeParse({ work_email: "sam@acme.com", otp: "48192a" }).success
    ).toBe(false);
    expect(
      verifyEmailRequestSchema.safeParse({ work_email: "sam@acme.com", otp: "4819" }).success
    ).toBe(false);
  });

  it("requires custom text only when agent_focus is something_else", () => {
    expect(
      focusRequestSchema.safeParse({ agent_focus: "customer_support", agent_focus_custom: null })
        .success
    ).toBe(true);
    expect(
      focusRequestSchema.safeParse({ agent_focus: "something_else", agent_focus_custom: "   " })
        .success
    ).toBe(false);
    expect(
      focusRequestSchema.safeParse({
        agent_focus: "something_else",
        agent_focus_custom: "Handle patient intake",
      }).success
    ).toBe(true);
  });

  it("validates referral discriminated union for skip vs submit", () => {
    expect(referralRequestSchema.safeParse({ skip: true }).success).toBe(true);
    expect(referralRequestSchema.safeParse({ skip: false }).success).toBe(false);
    expect(
      referralRequestSchema.safeParse({ skip: false, referral_source: "friend_or_colleague" })
        .success
    ).toBe(true);
  });

  it("normalizes empty provisioning_steps object from GET /onboarding/state to []", () => {
    const parsed = onboardingStateResponseSchema.parse({
      user: { id: "u1", first_name: "Sam", email: "sam@acme.com" },
      partner: null,
      onboarding: {
        current_step: "focus",
        status: "in_progress",
        provisioning_steps: {},
      },
    });
    expect(parsed.onboarding?.provisioning_steps).toEqual([]);
  });

  it("accepts null onboarding in GET /onboarding/state for completed users", () => {
    const parsed = onboardingStateResponseSchema.parse({
      user: { id: "u1", first_name: "Sam", email: "sam@acme.com" },
      partner: { id: "p1", name: "Acme", slug: "acme" },
      onboarding: null,
    });
    expect(parsed.onboarding).toBeNull();
  });

  it("maps steps to routes and sanitizes redirects", () => {
    expect(onboardingStepToPath("verify_email")).toBe("/onboarding/verify-email");
    expect(onboardingStepToPath("focus")).toBe("/onboarding/focus");
    expect(onboardingStepToPath("referral")).toBe("/onboarding/referral");
    expect(onboardingStepToPath("provisioning")).toBe("/onboarding/setting-up");
    expect(onboardingStepToPath("ready")).toBe("/onboarding/ready");
    expect(onboardingStepToPath("completed")).toBe("/");

    expect(sanitizeOnboardingRedirect("/agents/agt_1/setup", "/")).toBe("/agents/agt_1/setup");
    expect(sanitizeOnboardingRedirect("//evil.com", "/")).toBe("/");
    expect(sanitizeOnboardingRedirect("https://evil.com", "/")).toBe("/");
    expect(sanitizeOnboardingRedirect(null, "/dashboard")).toBe("/dashboard");
  });
});
