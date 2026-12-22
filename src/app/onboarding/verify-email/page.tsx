"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import { Loader2, Mail } from "lucide-react";
import { OnboardingShell } from "@/components/onboarding/onboarding-shell";
import { OtpInput } from "@/components/onboarding/otp-input";
import { EASE_SMOOTH, fadeUpItem, staggerContainer } from "@/components/onboarding/onboarding-motion";
import { ApiError } from "@/lib/api-client";
import {
  loadPendingVerification,
  type PendingVerificationState,
} from "@/lib/onboarding-session";
import { useMounted } from "@/lib/use-mounted";
import {
  useResendOnboardingOtp,
  useVerifyOnboardingEmail,
} from "@/services/onboarding";

export default function VerifyEmailPage() {
  return (
    <Suspense>
      <VerifyEmailContent />
    </Suspense>
  );
}

function computeRemainingSeconds(state: PendingVerificationState | null, nowMs: number): number {
  if (!state) return 0;
  const elapsedSeconds = Math.floor((nowMs - state.sentAtMs) / 1000);
  return Math.max(0, state.resendCooldownSeconds - elapsedSeconds);
}

function VerifyEmailContent() {
  const router = useRouter();
  const mounted = useMounted();
  const verify = useVerifyOnboardingEmail();
  const resend = useResendOnboardingOtp();

  // Lazily initialized once mounted to preserve reload safety without setState-in-effect.
  const [pendingOverride, setPendingOverride] = useState<PendingVerificationState | null>(null);
  const storedPending = mounted ? loadPendingVerification() : null;
  const pending = pendingOverride ?? storedPending;

  const [otp, setOtp] = useState("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [missingPendingSignup, setMissingPendingSignup] = useState(false);
  const [resentNotice, setResentNotice] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const submittingRef = useRef(false);

  const cooldownRemaining = computeRemainingSeconds(pending, nowMs);

  useEffect(() => {
    if (cooldownRemaining <= 0) return;
    const timer = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [cooldownRemaining]);

  const submitCode = async (code: string) => {
    if (!pending || code.length !== 6 || submittingRef.current || verify.isPending) return;
    submittingRef.current = true;
    setErrorMsg(null);
    setResentNotice(false);
    setMissingPendingSignup(false);
    try {
      await verify.mutateAsync({ work_email: pending.email, otp: code });
      router.push("/onboarding/about-you");
    } catch (error) {
      if (error instanceof ApiError && error.status === 404) {
        setMissingPendingSignup(true);
        setErrorMsg(error.message || "No pending signup found for this email.");
      } else {
        setErrorMsg(error instanceof Error ? error.message : "Invalid verification code.");
      }
    } finally {
      submittingRef.current = false;
    }
  };

  const handleResend = async () => {
    if (!pending || cooldownRemaining > 0 || resend.isPending) return;
    setErrorMsg(null);
    setResentNotice(false);
    try {
      const data = await resend.mutateAsync(pending.email);
      const nextNow = Date.now();
      setPendingOverride({
        email: data.email,
        otpExpiresInSeconds: data.otp_expires_in_seconds,
        resendCooldownSeconds: data.resend_cooldown_seconds,
        sentAtMs: nextNow,
      });
      setNowMs(nextNow);
      setOtp("");
      setResentNotice(true);
    } catch (error) {
      setErrorMsg(error instanceof Error ? error.message : "Could not resend verification code.");
    }
  };

  if (!mounted) {
    return (
      <OnboardingShell>
        <div className="flex items-center justify-center py-24" role="status">
          <Loader2 className="h-6 w-6 animate-spin text-[#5B3FF5]" aria-hidden="true" />
        </div>
      </OnboardingShell>
    );
  }

  if (!pending) {
    return (
      <OnboardingShell>
        <div className="w-full max-w-[380px] flex flex-col items-center text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#F3F0FF] text-[#5B3FF5]">
            <Mail className="h-5 w-5" aria-hidden="true" />
          </div>
          <h1 className="mt-5 text-[28px] font-bold tracking-[-0.025em] text-[#111827]">
            Start with your email
          </h1>
          <p className="mt-2 text-[15px] text-[#6B7280]">
            We couldn&apos;t find a verification code in progress. Enter your work email to receive a new one.
          </p>
          <Link
            href="/signup"
            className="mt-7 inline-flex h-11 items-center justify-center rounded-[10px] bg-[#5B3FF5] px-6 text-[15px] font-medium text-white shadow-[0_4px_12px_-2px_rgba(91,63,245,0.45)] hover:bg-[#4D33DC] transition-colors"
          >
            Back to sign up
          </Link>
        </div>
      </OnboardingShell>
    );
  }

  return (
    <OnboardingShell>
      <motion.div
        variants={staggerContainer}
        initial="hidden"
        animate="visible"
        className="w-full max-w-[380px] flex flex-col items-center text-center"
      >
        <motion.div
          variants={{
            hidden: { opacity: 0, scale: 0.8, y: 12 },
            visible: { opacity: 1, scale: 1, y: 0, transition: { duration: 0.5, ease: EASE_SMOOTH } },
          }}
          className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#F3F0FF] text-[#5B3FF5]"
        >
          <Mail className="h-5 w-5" aria-hidden="true" />
        </motion.div>

        <motion.h1
          variants={fadeUpItem}
          className="mt-6 text-[30px] font-bold tracking-[-0.025em] text-[#111827] leading-tight"
        >
          Check your inbox
        </motion.h1>
        <motion.p variants={fadeUpItem} className="mt-2 text-[15px] text-[#6B7280]">
          We sent a 6-digit code to <span className="font-medium text-[#374151]">{pending.email}</span>
        </motion.p>

        <motion.form
          variants={fadeUpItem}
          onSubmit={(event) => {
            event.preventDefault();
            void submitCode(otp);
          }}
          className="mt-8 w-full flex flex-col items-center"
          noValidate
        >
          <OtpInput
            value={otp}
            onChange={(next) => {
              setOtp(next);
              if (errorMsg) setErrorMsg(null);
            }}
            onComplete={(code) => {
              void submitCode(code);
            }}
            disabled={verify.isPending}
            invalid={Boolean(errorMsg)}
          />

          {errorMsg && (
            <motion.p
              initial={{ opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              role="alert"
              className="mt-4 w-full max-w-[348px] rounded-[10px] border border-red-200 bg-red-50 px-3.5 py-2.5 text-[13px] text-red-700"
            >
              {errorMsg}{" "}
              {missingPendingSignup && (
                <Link href="/signup" className="font-semibold underline underline-offset-2">
                  Sign up again
                </Link>
              )}
            </motion.p>
          )}

          {resentNotice && !errorMsg && (
            <motion.p
              initial={{ opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              role="status"
              className="mt-4 text-[13px] font-medium text-[#159A5B]"
            >
              A new verification code has been sent.
            </motion.p>
          )}

          <button
            type="submit"
            disabled={otp.length !== 6 || verify.isPending}
            className="mt-6 flex h-11 w-full max-w-[348px] items-center justify-center gap-2 rounded-[10px] bg-[#5B3FF5] text-[15px] font-medium text-white shadow-[0_4px_12px_-2px_rgba(91,63,245,0.45)] hover:bg-[#4D33DC] disabled:opacity-55 disabled:cursor-not-allowed transition-colors focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-[#5B3FF5]/30"
          >
            {verify.isPending ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              "Verify and continue"
            )}
          </button>
        </motion.form>

        <motion.button
          variants={fadeUpItem}
          type="button"
          onClick={() => void handleResend()}
          disabled={cooldownRemaining > 0 || resend.isPending}
          className="mt-5 text-[14px] font-medium text-[#4B5563] hover:text-[#111827] disabled:text-[#9CA3AF] disabled:cursor-not-allowed transition-colors"
        >
          {resend.isPending
            ? "Sending..."
            : cooldownRemaining > 0
              ? `Resend code in ${cooldownRemaining}s`
              : "Resend code"}
        </motion.button>
      </motion.div>
    </OnboardingShell>
  );
}
