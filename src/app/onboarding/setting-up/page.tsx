"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import { OnboardingGuard } from "@/components/onboarding/onboarding-guard";
import { OnboardingShell } from "@/components/onboarding/onboarding-shell";
import { ProvisioningStatusCard } from "@/components/onboarding/provisioning-status-card";
import { fadeUpItem, staggerContainer } from "@/components/onboarding/onboarding-motion";
import {
  PROVISIONING_TIMEOUT_MS,
  getAgentFocusLabel,
  type ActiveOnboardingStateResponse,
} from "@/lib/schemas/onboarding";
import {
  useOnboardingStatus,
  useRetryProvisioning,
} from "@/services/onboarding";

const READY_SETTLE_DELAY_MS = 900;

export default function OnboardingSettingUpPage() {
  return (
    <OnboardingShell>
      <OnboardingGuard expectedStep="provisioning">
        {(state) => <SettingUpContent initialState={state} />}
      </OnboardingGuard>
    </OnboardingShell>
  );
}

function SettingUpContent({ initialState }: { initialState: ActiveOnboardingStateResponse }) {
  const router = useRouter();
  const [timedOut, setTimedOut] = useState(false);
  const [retrySeed, setRetrySeed] = useState(0);

  const { data: statusData, refetch } = useOnboardingStatus({
    enabled: true,
    timedOut,
  });
  const retryMutation = useRetryProvisioning();

  const status = statusData?.status ?? initialState.onboarding.status;
  const firstName =
    statusData?.first_name ||
    initialState.user.first_name ||
    initialState.user.name?.split(" ")[0] ||
    "there";
  const workspaceName =
    statusData?.workspace_name || initialState.partner?.name || "your";
  const focus = statusData?.agent_focus ?? initialState.onboarding.agent_focus;
  const focusLabel = getAgentFocusLabel(focus, initialState.onboarding.agent_focus_custom);
  const steps =
    statusData?.provisioning_steps && statusData.provisioning_steps.length > 0
      ? statusData.provisioning_steps
      : initialState.onboarding.provisioning_steps;
  const errorText = timedOut
    ? "Setup is taking longer than expected. You can keep checking or retry."
    : status === "failed"
      ? statusData?.error || "Workspace setup ran into an issue."
      : null;

  // Client timeout fallback after 90s while still provisioning.
  useEffect(() => {
    if (status === "ready" || status === "failed" || status === "completed") return;
    const timer = window.setTimeout(() => setTimedOut(true), PROVISIONING_TIMEOUT_MS);
    return () => window.clearTimeout(timer);
  }, [status, retrySeed]);

  // Brief settle delay when ready so all 4 green checks render before transitioning.
  useEffect(() => {
    if (status !== "ready") return;
    const timer = window.setTimeout(() => {
      router.replace("/onboarding/ready");
    }, READY_SETTLE_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [status, router]);

  const handleRetry = async () => {
    setTimedOut(false);
    setRetrySeed((value) => value + 1);
    if (status === "failed") {
      await retryMutation.mutateAsync().catch(() => {
        // Error state comes from status / mutation.
      });
    } else {
      await refetch();
    }
  };

  return (
    <motion.div
      variants={staggerContainer}
      initial="hidden"
      animate="visible"
      className="w-full max-w-[540px] flex flex-col items-center text-center"
    >
      <motion.div variants={fadeUpItem} className="inline-flex items-center gap-2 text-[13px] font-medium text-[#6B7280]">
        <span className="inline-flex items-center gap-1" aria-hidden="true">
          <span className="h-1.5 w-1.5 rounded-full bg-[#5B3FF5] animate-pulse motion-reduce:animate-none" />
          <span className="h-1.5 w-1.5 rounded-full bg-[#9A89F7] animate-pulse [animation-delay:200ms] motion-reduce:animate-none" />
          <span className="h-1.5 w-1.5 rounded-full bg-[#CFC6FC] animate-pulse [animation-delay:400ms] motion-reduce:animate-none" />
        </span>
        <span>Working on it</span>
      </motion.div>

      <motion.h1
        variants={fadeUpItem}
        className="mt-4 text-[30px] sm:text-[32px] font-bold tracking-[-0.025em] text-[#111827] leading-tight"
      >
        Getting things ready, {firstName}
      </motion.h1>
      <motion.p variants={fadeUpItem} className="mt-2.5 text-[15px] text-[#6B7280]">
        We&apos;re setting up{" "}
        {workspaceName === "your" ? "your workspace" : `${workspaceName}'s workspace`} around{" "}
        {focusLabel}.
      </motion.p>

      <motion.div variants={fadeUpItem} className="mt-8 w-full flex justify-center text-left">
        <ProvisioningStatusCard
          steps={steps}
          error={errorText}
          retrying={retryMutation.isPending}
          onRetry={errorText ? () => void handleRetry() : undefined}
        />
      </motion.div>

      <motion.p variants={fadeUpItem} className="mt-6 text-[13px] text-[#6B7280]">
        This usually takes under a minute.
      </motion.p>
    </motion.div>
  );
}
