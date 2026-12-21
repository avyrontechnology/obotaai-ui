"use client";

import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { FormProvider, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { motion } from "framer-motion";
import { Eye, EyeOff, Loader2 } from "lucide-react";
import { LegacyOwnerSignup } from "@/components/auth/legacy-owner-signup";
import { GoogleMark } from "@/components/auth/fields";
import { LegalDialog, type LegalDoc } from "@/components/auth/info-dialogs";
import { OnboardingShell } from "@/components/onboarding/onboarding-shell";
import { fadeUpItem, staggerContainer } from "@/components/onboarding/onboarding-motion";
import { ApiError } from "@/lib/api-client";
import {
  onboardingSignupFormSchema,
  type OnboardingSignupFormInput,
} from "@/lib/schemas/onboarding";
import { useOnboardingSignup } from "@/services/onboarding";

export default function SignupPage() {
  return (
    <Suspense>
      <SignupRouter />
    </Suspense>
  );
}

/**
 * `/signup` renders the new passwordless Figma onboarding flow (Screen 03) by
 * default. The legacy password-based owner setup remains accessible behind
 * `/signup?type=password` while we migrate away from it.
 */
function SignupRouter() {
  const searchParams = useSearchParams();
  if (searchParams.get("type") === "password") {
    return <LegacyOwnerSignup />;
  }
  return <OnboardingSignupScreen />;
}

function OnboardingSignupScreen() {
  const router = useRouter();
  const signup = useOnboardingSignup();
  const [formError, setFormError] = useState<string | null>(null);
  const [accountExists, setAccountExists] = useState(false);
  const [legalDoc, setLegalDoc] = useState<LegalDoc | null>(null);
  const [ssoNotice, setSsoNotice] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const form = useForm<OnboardingSignupFormInput>({
    resolver: zodResolver(onboardingSignupFormSchema),
    defaultValues: { name: "", workspace_name: "", email: "", password: "" },
  });

  const {
    register,
    formState: { errors },
  } = form;

  const onSubmit = async (values: OnboardingSignupFormInput) => {
    setFormError(null);
    setAccountExists(false);
    try {
      await signup.mutateAsync(values);
      router.push("/onboarding/verify-email");
    } catch (error) {
      if (error instanceof ApiError && error.status === 409) {
        setAccountExists(true);
        setFormError(error.message || "Account already exists. Please log in.");
      } else {
        setFormError(error instanceof Error ? error.message : "Could not send verification code.");
      }
    }
  };

  return (
    <OnboardingShell>
      <motion.div
        variants={staggerContainer}
        initial="hidden"
        animate="visible"
        className="w-full max-w-[360px] flex flex-col items-center"
      >
        <motion.h1
          variants={fadeUpItem}
          className="text-[30px] font-bold tracking-[-0.025em] text-[#111827] text-center leading-tight"
        >
          Create your account
        </motion.h1>
        <motion.p variants={fadeUpItem} className="mt-2 text-[15px] text-[#6B7280] text-center">
          Create your workspace and verify your email to get started.
        </motion.p>

        {/* Static Google SSO trigger — wired to Better Auth in a follow-up step. */}
        <motion.button
          variants={fadeUpItem}
          whileTap={{ scale: 0.985 }}
          type="button"
          onClick={() => setSsoNotice(true)}
          aria-describedby={ssoNotice ? "google-sso-notice" : undefined}
          className="mt-7 flex h-11 w-full items-center justify-center gap-2.5 rounded-[10px] border border-[#D8DCE3] bg-white text-[14.5px] font-medium text-[#111827] shadow-[0_1px_2px_rgba(16,24,40,0.04)] hover:bg-[#F9FAFB] transition-colors focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-[#5B3FF5]/15"
        >
          <GoogleMark />
          <span>Continue with Google</span>
        </motion.button>
        {ssoNotice && (
          <motion.p
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            id="google-sso-notice"
            role="status"
            className="mt-2 w-full text-center text-[12.5px] text-[#6B7280]"
          >
            Google sign-in is coming soon — continue with your work email below.
          </motion.p>
        )}

        <motion.div variants={fadeUpItem} className="my-5 flex w-full items-center gap-3.5" aria-hidden="true">
          <span className="h-px flex-1 bg-[#E5E7EB]" />
          <span className="text-[12.5px] text-[#9CA3AF]">or</span>
          <span className="h-px flex-1 bg-[#E5E7EB]" />
        </motion.div>

        <FormProvider {...form}>
          <motion.form
            variants={fadeUpItem}
            onSubmit={form.handleSubmit(onSubmit)}
            className="w-full space-y-4"
            noValidate
          >
            <div className="flex flex-col gap-1.5">
              <label htmlFor="onboarding-name" className="text-[13px] font-medium text-[#374151]">
                Full name
              </label>
              <input
                id="onboarding-name"
                type="text"
                autoComplete="name"
                placeholder="Sam Altman"
                aria-invalid={errors.name ? true : undefined}
                aria-describedby={errors.name ? "onboarding-name-error" : undefined}
                className="h-11 w-full rounded-[10px] border border-[#D8DCE3] bg-white px-3.5 text-[15px] text-[#111827] placeholder:text-[#9CA3AF] shadow-[0_1px_2px_rgba(16,24,40,0.04)] focus:outline-none focus:border-[#5B3FF5] focus:ring-[3px] focus:ring-[#5B3FF5]/15 transition-all"
                {...register("name")}
              />
              {errors.name && (
                <p id="onboarding-name-error" role="alert" className="text-[12.5px] text-red-600">
                  {errors.name.message}
                </p>
              )}
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="onboarding-workspace-name" className="text-[13px] font-medium text-[#374151]">
                Workspace name
              </label>
              <input
                id="onboarding-workspace-name"
                type="text"
                autoComplete="organization"
                placeholder="Acme Corp"
                aria-invalid={errors.workspace_name ? true : undefined}
                aria-describedby={errors.workspace_name ? "onboarding-workspace-name-error" : undefined}
                className="h-11 w-full rounded-[10px] border border-[#D8DCE3] bg-white px-3.5 text-[15px] text-[#111827] placeholder:text-[#9CA3AF] shadow-[0_1px_2px_rgba(16,24,40,0.04)] focus:outline-none focus:border-[#5B3FF5] focus:ring-[3px] focus:ring-[#5B3FF5]/15 transition-all"
                {...register("workspace_name")}
              />
              {errors.workspace_name && (
                <p id="onboarding-workspace-name-error" role="alert" className="text-[12.5px] text-red-600">
                  {errors.workspace_name.message}
                </p>
              )}
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="onboarding-work-email" className="text-[13px] font-medium text-[#374151]">
                Work email
              </label>
              <input
                id="onboarding-work-email"
                type="email"
                autoComplete="email"
                placeholder="sam@acme.com"
                aria-invalid={errors.email ? true : undefined}
                aria-describedby={errors.email ? "onboarding-work-email-error" : undefined}
                className="h-11 w-full rounded-[10px] border border-[#D8DCE3] bg-white px-3.5 text-[15px] text-[#111827] placeholder:text-[#9CA3AF] shadow-[0_1px_2px_rgba(16,24,40,0.04)] focus:outline-none focus:border-[#5B3FF5] focus:ring-[3px] focus:ring-[#5B3FF5]/15 transition-all"
                {...register("email")}
              />
              {errors.email && (
                <p id="onboarding-work-email-error" role="alert" className="text-[12.5px] text-red-600">
                  {errors.email.message}
                </p>
              )}
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="onboarding-password" className="text-[13px] font-medium text-[#374151]">
                Password
              </label>
              <div className="relative">
                <input
                  id="onboarding-password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="new-password"
                  placeholder="8+ chars, upper, lower, number, symbol"
                  aria-invalid={errors.password ? true : undefined}
                  aria-describedby={errors.password ? "onboarding-password-error" : undefined}
                  className="h-11 w-full rounded-[10px] border border-[#D8DCE3] bg-white pl-3.5 pr-10 text-[15px] text-[#111827] placeholder:text-[#9CA3AF] shadow-[0_1px_2px_rgba(16,24,40,0.04)] focus:outline-none focus:border-[#5B3FF5] focus:ring-[3px] focus:ring-[#5B3FF5]/15 transition-all"
                  {...register("password")}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#6B7280] hover:text-[#111827] transition-colors"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" aria-hidden="true" /> : <Eye className="h-4 w-4" aria-hidden="true" />}
                </button>
              </div>
              {errors.password && (
                <p id="onboarding-password-error" role="alert" className="text-[12.5px] text-red-600">
                  {errors.password.message}
                </p>
              )}
            </div>

            {formError && (
              <p
                role="alert"
                className="rounded-[10px] border border-red-200 bg-red-50 px-3.5 py-2.5 text-[13px] text-red-700"
              >
                {formError}{" "}
                {accountExists && (
                  <Link href="/login" className="font-semibold underline underline-offset-2 hover:text-red-900">
                    Log in
                  </Link>
                )}
              </p>
            )}

            <button
              type="submit"
              disabled={signup.isPending}
              className="mt-1 flex h-11 w-full items-center justify-center gap-2 rounded-[10px] bg-[#5B3FF5] text-[15px] font-medium text-white shadow-[0_4px_12px_-2px_rgba(91,63,245,0.45)] hover:bg-[#4D33DC] disabled:opacity-60 transition-colors focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-[#5B3FF5]/30"
            >
              {signup.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                "Continue"
              )}
            </button>
          </motion.form>
        </FormProvider>

        <motion.p variants={fadeUpItem} className="mt-5 text-center text-[12.5px] leading-relaxed text-[#6B7280]">
          By continuing you agree to our{" "}
          <button
            type="button"
            onClick={() => setLegalDoc("terms")}
            className="text-[#4B5563] underline decoration-[#D1D5DB] underline-offset-2 hover:text-[#111827] transition-colors"
          >
            Terms
          </button>{" "}
          and{" "}
          <button
            type="button"
            onClick={() => setLegalDoc("privacy")}
            className="text-[#4B5563] underline decoration-[#D1D5DB] underline-offset-2 hover:text-[#111827] transition-colors"
          >
            Privacy Policy
          </button>
          .
        </motion.p>

        <motion.p variants={fadeUpItem} className="mt-6 text-center text-[13.5px] text-[#6B7280]">
          Already have an account?{" "}
          <Link
            href="/login"
            className="font-medium text-[#5B3FF5] hover:text-[#4D33DC] hover:underline underline-offset-4"
          >
            Log in
          </Link>
        </motion.p>
      </motion.div>

      <LegalDialog doc={legalDoc} onChange={setLegalDoc} onClose={() => setLegalDoc(null)} />
    </OnboardingShell>
  );
}
