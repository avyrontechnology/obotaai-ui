import {
  focusRequestSchema,
  onboardingProfileFormSchema,
  onboardingSignupFormSchema,
  onboardingStateResponseSchema,
  onboardingStepToPath,
  referralRequestSchema,
  sanitizeOnboardingRedirect,
  verifyEmailRequestSchema,
} from "@/lib/schemas/onboarding";

describe("onboarding schemas", () => {
  it("validates and normalizes signup inputs with mandatory workspace_name and strong password", () => {
    const parsed = onboardingSignupFormSchema.parse({
      name: "  Sam Altman  ",
      workspace_name: "  Acme Corp  ",
      email: "  SAM@Acme.com ",
      password: "StrongPassword!1",
    });
    expect(parsed).toEqual({
      name: "Sam Altman",
      workspace_name: "Acme Corp",
      email: "sam@acme.com",
      password: "StrongPassword!1",
    });

    expect(
      onboardingSignupFormSchema.safeParse({
        name: "Sam Altman",
        workspace_name: "   ",
        email: "sam@acme.com",
        password: "StrongPassword!1",
      }).success
    ).toBe(false);
    expect(
      onboardingSignupFormSchema.safeParse({
        name: "Sam Altman",
        workspace_name: "Acme Corp",
        email: "sam@acme.com",
        password: "weak",
      }).success
    ).toBe(false);
    expect(
      onboardingSignupFormSchema.safeParse({
        name: "S",
        workspace_name: "Acme Corp",
        email: "sam@acme.com",
        password: "StrongPassword!1",
      }).success
    ).toBe(false);
  });

  it("accepts empty optional profile fields and validates E.164 phone numbers", () => {
    expect(
      onboardingProfileFormSchema.safeParse({
        designation: "  ",
        phone_number: "",
        alternate_phone_number: "+919876543210",
        country_id: "",
        state_id: "",
        city_id: "",
      }).success
    ).toBe(true);

    expect(
      onboardingProfileFormSchema.safeParse({ phone_number: "98765" }).success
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
    expect(onboardingStepToPath("profile")).toBe("/onboarding/about-you");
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
