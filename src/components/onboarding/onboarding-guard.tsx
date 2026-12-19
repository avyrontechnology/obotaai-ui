"use client";

import { useEffect, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import { Loader2 } from "lucide-react";
import { ApiError } from "@/lib/api-client";
import { useMounted } from "@/lib/use-mounted";
import { useOnboardingState } from "@/services/onboarding";
import {
  onboardingStepToPath,
  type ActiveOnboardingStateResponse,
  type OnboardingStep,
} from "@/lib/schemas/onboarding";

/**
 * Resume & step guard for authenticated onboarding screens (05–08).
 * Calls `GET /console-service/v1/onboarding/state` and redirects to the
 * canonical route for `current_step` (or `/` if `onboarding` is `null`) when
 * the user reloads or jumps ahead.
 */
export function OnboardingGuard({
  expectedStep,
  children,
}: {
  expectedStep: OnboardingStep;
  children: (state: ActiveOnboardingStateResponse) => ReactNode;
}) {
  const router = useRouter();
  const mounted = useMounted();
  // Always probe /onboarding/state once mounted so cookie-only sessions
  // (e.g. page reload or new tab with the HttpOnly `otoba_session` cookie)
  // resume cleanly even when the in-memory access token is empty.
  const { data, isLoading, isFetching, error } = useOnboardingState(mounted);

  const isUnauthorized = mounted && error instanceof ApiError && error.status === 401;
  const actualStep = data?.onboarding?.current_step;
  const isCompletedOrMissing = Boolean(data && data.onboarding === null);
  const stepMismatch = Boolean(actualStep && actualStep !== expectedStep);
  // Wait for any in-flight refetch before redirecting on a step mismatch so a
  // just-completed step transition never bounces back off stale cached state.
  const waitingForFreshStep = isFetching && stepMismatch;
  const redirectTarget = isUnauthorized
    ? "/signup"
    : waitingForFreshStep
      ? null
      : isCompletedOrMissing
        ? "/"
        : stepMismatch
          ? onboardingStepToPath(actualStep!)
          : null;

  useEffect(() => {
    if (redirectTarget) {
      router.replace(redirectTarget);
    }
  }, [redirectTarget, router]);

  if (!mounted || isLoading || waitingForFreshStep || redirectTarget) {
    return (
      <div className="flex flex-1 items-center justify-center py-24" role="status" aria-live="polite">
        <Loader2 className="h-6 w-6 animate-spin text-[#5B3FF5] motion-reduce:animate-none" aria-hidden="true" />
        <span className="sr-only">Loading your workspace setup...</span>
      </div>
    );
  }

  if (error || !data || !data.onboarding) {
    return (
      <div className="flex flex-col items-center justify-center gap-4 py-20 text-center max-w-md">
        <h1 className="text-xl font-semibold text-[#111827]">Could not load your setup progress</h1>
        <p className="text-sm text-[#6B7280]">
          {error instanceof Error ? error.message : "Please try again in a moment."}
        </p>
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="h-10 rounded-[10px] bg-[#5B3FF5] px-5 text-sm font-medium text-white hover:bg-[#4D33DC] transition-colors"
        >
          Retry
        </button>
      </div>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 18, scale: 0.985, filter: "blur(3px)" }}
      animate={{ opacity: 1, y: 0, scale: 1, filter: "blur(0px)" }}
      transition={{ duration: 0.52, ease: [0.22, 1, 0.36, 1] }}
      className="w-full flex flex-col items-center"
    >
      {children({ ...data, onboarding: data.onboarding })}
    </motion.div>
  );
}
