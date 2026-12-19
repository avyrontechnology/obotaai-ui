"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import { ArrowRight, Bot, Compass, Loader2 } from "lucide-react";
import { OnboardingGuard } from "@/components/onboarding/onboarding-guard";
import { OnboardingShell } from "@/components/onboarding/onboarding-shell";
import {
  cardItem,
  fadeUpItem,
  staggerContainer,
  tightStaggerContainer,
} from "@/components/onboarding/onboarding-motion";
import {
  getAgentFocusShortLabel,
  sanitizeOnboardingRedirect,
  type ActiveOnboardingStateResponse,
  type EntryAction,
} from "@/lib/schemas/onboarding";
import { useCompleteOnboarding } from "@/services/onboarding";

export default function OnboardingReadyPage() {
  return (
    <OnboardingShell>
      <OnboardingGuard expectedStep="ready">
        {(state) => <ReadyContent initialState={state} />}
      </OnboardingGuard>
    </OnboardingShell>
  );
}

function ReadyContent({ initialState }: { initialState: ActiveOnboardingStateResponse }) {
  const router = useRouter();
  const complete = useCompleteOnboarding();
  const [activeAction, setActiveAction] = useState<EntryAction | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const focusShortLabel = getAgentFocusShortLabel(initialState.onboarding.agent_focus);
  const draftAgentId = initialState.onboarding.draft_agent_id;

  const fallbackForAction = (action: EntryAction): string => {
    if (action === "open_draft" && draftAgentId) {
      return `/agents/${draftAgentId}/configure`;
    }
    if (action === "start_tour") {
      return "/?tour=start";
    }
    return "/";
  };

  const handleAction = async (action: EntryAction) => {
    if (complete.isPending) return;
    setActiveAction(action);
    setErrorMsg(null);
    try {
      const result = await complete.mutateAsync({ entry_action: action });
      const destination = sanitizeOnboardingRedirect(
        result.redirect_to,
        fallbackForAction(action)
      );
      router.push(destination);
    } catch (error) {
      setErrorMsg(error instanceof Error ? error.message : "Could not finish onboarding.");
      setActiveAction(null);
    }
  };

  return (
    <motion.div
      variants={staggerContainer}
      initial="hidden"
      animate="visible"
      className="w-full max-w-[720px] flex flex-col items-center text-center"
    >
      <motion.h1
        variants={fadeUpItem}
        className="text-[30px] sm:text-[32px] font-bold tracking-[-0.025em] text-[#111827] leading-tight"
      >
        Where would you like to start?
      </motion.h1>
      <motion.p variants={fadeUpItem} className="mt-2 text-[15px] text-[#6B7280]">
        Your {focusShortLabel} agent draft is ready whenever you are.
      </motion.p>

      <motion.div
        variants={tightStaggerContainer}
        className="mt-9 grid w-full grid-cols-1 gap-5 md:grid-cols-2 text-left"
      >
        {/* Recommended: Open draft */}
        <motion.button
          variants={cardItem}
          whileHover={{ y: -3, transition: { duration: 0.24 } }}
          whileTap={{ scale: 0.985 }}
          type="button"
          onClick={() => void handleAction("open_draft")}
          disabled={complete.isPending}
          className="group flex min-h-[210px] flex-col rounded-2xl border-[1.5px] border-[#5B3FF5] bg-white p-6 text-left shadow-[0_8px_24px_-14px_rgba(91,63,245,0.3)] hover:bg-[#FCFBFF] disabled:opacity-65 transition-all duration-300 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-[#5B3FF5]/25"
        >
          <div className="flex w-full items-start justify-between gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#F3F0FF] text-[#4B5563]">
              <Bot className="h-5 w-5" aria-hidden="true" />
            </span>
            <span className="inline-flex h-6 items-center rounded-full bg-[#FEF0E1] px-2.5 text-[12px] font-medium text-[#B86B22]">
              Recommended
            </span>
          </div>

          <h2 className="mt-6 text-[17px] font-semibold text-[#111827]">
            Set up your first agent
          </h2>
          <p className="mt-1.5 flex-1 text-[14px] leading-relaxed text-[#6B7280]">
            We drafted a {focusShortLabel} agent from your answers. Review it and go live in minutes.
          </p>

          <span className="mt-5 inline-flex items-center gap-1.5 text-[14px] font-medium text-[#5B3FF5] group-hover:gap-2 transition-all">
            {activeAction === "open_draft" ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <>
                <span>Open draft</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </>
            )}
          </span>
        </motion.button>

        {/* Quick tour */}
        <motion.button
          variants={cardItem}
          whileHover={{ y: -3, transition: { duration: 0.24 } }}
          whileTap={{ scale: 0.985 }}
          type="button"
          onClick={() => void handleAction("start_tour")}
          disabled={complete.isPending}
          className="group flex min-h-[210px] flex-col rounded-2xl border border-[#E5E7EB] bg-white p-6 text-left hover:border-[#C7BFFC] hover:shadow-[0_6px_20px_-12px_rgba(17,24,39,0.16)] disabled:opacity-65 transition-all duration-300 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-[#5B3FF5]/20"
        >
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#F3F0FF] text-[#5B3FF5]">
            <Compass className="h-5 w-5" aria-hidden="true" />
          </span>

          <h2 className="mt-6 text-[17px] font-semibold text-[#111827]">
            Take a quick tour
          </h2>
          <p className="mt-1.5 flex-1 text-[14px] leading-relaxed text-[#6B7280]">
            See where agents, knowledge and analytics live. About two minutes.
          </p>

          <span className="mt-5 inline-flex items-center gap-1.5 text-[14px] font-medium text-[#5B3FF5] group-hover:gap-2 transition-all">
            {activeAction === "start_tour" ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <>
                <span>Start tour</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </>
            )}
          </span>
        </motion.button>
      </motion.div>

      {errorMsg && (
        <p role="alert" className="mt-5 text-[13px] text-red-600">
          {errorMsg}
        </p>
      )}

      <motion.button
        variants={fadeUpItem}
        type="button"
        onClick={() => void handleAction("skip_to_dashboard")}
        disabled={complete.isPending}
        className="mt-8 text-[14px] font-medium text-[#6B7280] hover:text-[#111827] disabled:opacity-50 transition-colors"
      >
        {activeAction === "skip_to_dashboard" ? "Opening dashboard..." : "Skip to dashboard"}
      </motion.button>
    </motion.div>
  );
}
