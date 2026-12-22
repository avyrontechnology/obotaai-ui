"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowRight, Check, Loader2 } from "lucide-react";
import { OnboardingGuard } from "@/components/onboarding/onboarding-guard";
import { OnboardingShell } from "@/components/onboarding/onboarding-shell";
import { REFERRAL_OPTIONS } from "@/components/onboarding/onboarding-constants";
import {
  fadeUpItem,
  pillItem,
  staggerContainer,
  tightStaggerContainer,
} from "@/components/onboarding/onboarding-motion";
import type {
  ActiveOnboardingStateResponse,
  ReferralSource,
} from "@/lib/schemas/onboarding";
import { useSaveOnboardingReferral } from "@/services/onboarding";
import { cn } from "@/lib/utils";

export default function OnboardingReferralPage() {
  return (
    <OnboardingShell step={3}>
      <OnboardingGuard expectedStep="referral">
        {(state) => <ReferralForm initialState={state} />}
      </OnboardingGuard>
    </OnboardingShell>
  );
}

function ReferralForm({ initialState }: { initialState: ActiveOnboardingStateResponse }) {
  const router = useRouter();
  const saveReferral = useSaveOnboardingReferral();
  const [selected, setSelected] = useState<ReferralSource | null>(
    initialState.onboarding.referral_source ?? null
  );
  const [otherText, setOtherText] = useState(
    initialState.onboarding.referral_source_other ?? ""
  );
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSkip = async () => {
    setErrorMsg(null);
    try {
      await saveReferral.mutateAsync({ skip: true });
      router.push("/onboarding/setting-up");
    } catch (error) {
      setErrorMsg(error instanceof Error ? error.message : "Could not continue right now.");
    }
  };

  const handleContinue = async () => {
    if (!selected) return;
    setErrorMsg(null);
    try {
      await saveReferral.mutateAsync({
        skip: false,
        referral_source: selected,
        referral_source_other: selected === "other" ? otherText.trim() || null : null,
      });
      router.push("/onboarding/setting-up");
    } catch (error) {
      setErrorMsg(error instanceof Error ? error.message : "Could not save your answer.");
    }
  };

  return (
    <motion.div
      variants={staggerContainer}
      initial="hidden"
      animate="visible"
      className="w-full max-w-[600px] flex flex-col items-center text-center"
    >
      <motion.h1
        variants={fadeUpItem}
        className="text-[30px] font-bold tracking-[-0.025em] text-[#111827] leading-tight"
      >
        How did you hear about otoba?
      </motion.h1>
      <motion.p variants={fadeUpItem} className="mt-2 text-[15px] text-[#6B7280]">
        Optional. It helps us know where to show up.
      </motion.p>

      <motion.div
        variants={tightStaggerContainer}
        role="radiogroup"
        aria-label="How you heard about otoba"
        className="mt-8 flex flex-wrap items-center justify-center gap-2.5"
      >
        {REFERRAL_OPTIONS.map((option) => {
          const isSelected = selected === option.value;
          return (
            <motion.button
              key={option.value}
              variants={pillItem}
              whileHover={{ y: -1, transition: { duration: 0.18 } }}
              whileTap={{ scale: 0.96 }}
              type="button"
              role="radio"
              aria-checked={isSelected}
              onClick={() => {
                setSelected(isSelected ? null : option.value);
                if (errorMsg) setErrorMsg(null);
              }}
              className={cn(
                "inline-flex h-10 items-center gap-1.5 rounded-full border px-4 text-[13.5px] font-medium transition-all duration-250 whitespace-nowrap",
                "focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-[#5B3FF5]/15",
                isSelected
                  ? "border-[#5B3FF5] bg-[#F3F0FF] text-[#5B3FF5]"
                  : "border-[#E5E7EB] bg-white text-[#374151] hover:border-[#C7BFFC] hover:bg-[#FAF9FF]"
              )}
            >
              {isSelected && <Check className="h-3.5 w-3.5" strokeWidth={2.75} aria-hidden="true" />}
              <span>{option.label}</span>
            </motion.button>
          );
        })}
      </motion.div>

      <AnimatePresence initial={false}>
        {selected === "other" && (
          <motion.div
            key="referral-other-field"
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            className="mt-5 w-full max-w-[360px] text-left"
          >
            <label htmlFor="referral-other" className="block text-[13px] font-medium text-[#374151] mb-1.5">
              Where did you find us? <span className="font-normal text-[#9CA3AF]">(optional)</span>
            </label>
            <input
              id="referral-other"
              type="text"
              maxLength={200}
              value={otherText}
              onChange={(event) => setOtherText(event.target.value)}
              placeholder="Podcast, X, Discord..."
              className="h-11 w-full rounded-[10px] border border-[#D8DCE3] bg-white px-3.5 text-[14.5px] text-[#111827] placeholder:text-[#9CA3AF] focus:outline-none focus:border-[#5B3FF5] focus:ring-[3px] focus:ring-[#5B3FF5]/15"
            />
          </motion.div>
        )}
      </AnimatePresence>

      {errorMsg && (
        <p role="alert" className="mt-5 text-[13px] text-red-600">
          {errorMsg}
        </p>
      )}

      <motion.div variants={fadeUpItem} className="mt-8 flex items-center justify-center gap-6">
        <button
          type="button"
          onClick={() => void handleSkip()}
          disabled={saveReferral.isPending}
          className="h-11 px-3 text-[14.5px] font-medium text-[#6B7280] hover:text-[#111827] disabled:opacity-50 transition-colors"
        >
          Skip
        </button>
        <motion.button
          whileTap={{ scale: 0.97 }}
          type="button"
          onClick={() => void handleContinue()}
          disabled={!selected || saveReferral.isPending}
          className="inline-flex h-11 items-center justify-center gap-2 rounded-[10px] bg-[#5B3FF5] px-5 text-[14.5px] font-medium text-white shadow-[0_4px_12px_-2px_rgba(91,63,245,0.45)] hover:bg-[#4D33DC] disabled:opacity-50 disabled:cursor-not-allowed transition-colors focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-[#5B3FF5]/30"
        >
          {saveReferral.isPending ? (
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          ) : (
            <>
              <span>Continue</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </>
          )}
        </motion.button>
      </motion.div>
    </motion.div>
  );
}
