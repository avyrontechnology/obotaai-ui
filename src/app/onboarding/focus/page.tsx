"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Check, Loader2 } from "lucide-react";
import { OnboardingGuard } from "@/components/onboarding/onboarding-guard";
import { OnboardingShell } from "@/components/onboarding/onboarding-shell";
import { FOCUS_OPTIONS } from "@/components/onboarding/onboarding-constants";
import {
  focusRequestSchema,
  type ActiveOnboardingStateResponse,
  type AgentFocus,
} from "@/lib/schemas/onboarding";
import { useSaveOnboardingFocus } from "@/services/onboarding";
import { cn } from "@/lib/utils";

export default function OnboardingFocusPage() {
  return (
    <OnboardingShell step={1}>
      <OnboardingGuard expectedStep="focus">
        {(state) => <FocusForm initialState={state} />}
      </OnboardingGuard>
    </OnboardingShell>
  );
}

function FocusForm({ initialState }: { initialState: ActiveOnboardingStateResponse }) {
  const router = useRouter();
  const saveFocus = useSaveOnboardingFocus();
  const [selected, setSelected] = useState<AgentFocus | null>(
    initialState.onboarding.agent_focus ?? null
  );
  const [customText, setCustomText] = useState(
    initialState.onboarding.agent_focus_custom ?? ""
  );
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const canSubmit =
    selected !== null &&
    (selected !== "something_else" || customText.trim().length > 0) &&
    !saveFocus.isPending;

  const handleSubmit = async () => {
    setErrorMsg(null);
    const parsed = focusRequestSchema.safeParse({
      agent_focus: selected,
      agent_focus_custom: selected === "something_else" ? customText : null,
    });
    if (!parsed.success) {
      setErrorMsg(parsed.error.issues[0]?.message ?? "Pick an option to continue.");
      return;
    }

    try {
      await saveFocus.mutateAsync(parsed.data);
      router.push("/onboarding/referral");
    } catch (error) {
      setErrorMsg(error instanceof Error ? error.message : "Could not save your choice.");
    }
  };

  return (
    <div className="w-full max-w-[780px] flex flex-col">
      <div className="text-center">
        <h1 className="text-[30px] font-bold tracking-[-0.025em] text-[#111827] leading-tight">
          What will your agents mostly help with?
        </h1>
        <p className="mt-2 text-[15px] text-[#6B7280]">
          Pick one to start. You can add more later.
        </p>
      </div>

      <div
        role="radiogroup"
        aria-label="Primary agent focus"
        className="mt-9 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3"
      >
        {FOCUS_OPTIONS.map((option) => {
          const Icon = option.icon;
          const isSelected = selected === option.value;
          return (
            <button
              key={option.value}
              type="button"
              role="radio"
              aria-checked={isSelected}
              onClick={() => {
                setSelected(option.value);
                if (errorMsg) setErrorMsg(null);
              }}
              className={cn(
                "relative flex min-h-[146px] flex-col items-start rounded-2xl border bg-white p-5 text-left transition-all",
                "focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-[#5B3FF5]/20",
                isSelected
                  ? "border-[#5B3FF5] bg-[#FCFBFF] ring-1 ring-[#5B3FF5]/20 shadow-[0_6px_20px_-10px_rgba(91,63,245,0.28)]"
                  : "border-[#E5E7EB] hover:border-[#C7BFFC] hover:shadow-[0_4px_14px_-8px_rgba(17,24,39,0.12)]"
              )}
            >
              {isSelected && (
                <span
                  className="absolute right-4 top-4 flex h-5 w-5 items-center justify-center rounded-full bg-[#5B3FF5] text-white"
                  aria-hidden="true"
                >
                  <Check className="h-3 w-3" strokeWidth={3} />
                </span>
              )}
              <span className="flex h-9 w-9 items-center justify-center rounded-[10px] bg-[#F3F0FF] text-[#5B3FF5]">
                <Icon className="h-[18px] w-[18px]" aria-hidden="true" />
              </span>
              <span className="mt-4 text-[15px] font-semibold text-[#111827] leading-snug">
                {option.title}
              </span>
              <span className="mt-1.5 text-[13.5px] leading-relaxed text-[#6B7280]">
                {option.description}
              </span>
            </button>
          );
        })}
      </div>

      {selected === "something_else" && (
        <div className="mt-4">
          <label
            htmlFor="agent-focus-custom"
            className="block text-[13px] font-medium text-[#374151] mb-1.5"
          >
            Describe what you&apos;d like your agents to do
          </label>
          <textarea
            id="agent-focus-custom"
            rows={3}
            maxLength={500}
            value={customText}
            onChange={(event) => {
              setCustomText(event.target.value);
              if (errorMsg) setErrorMsg(null);
            }}
            placeholder="e.g., Schedule patient follow-ups and verify insurance details"
            className="w-full rounded-[12px] border border-[#D8DCE3] bg-white px-3.5 py-2.5 text-[14.5px] text-[#111827] placeholder:text-[#9CA3AF] focus:outline-none focus:border-[#5B3FF5] focus:ring-[3px] focus:ring-[#5B3FF5]/15 resize-none"
          />
          <p className="mt-1 text-right text-[12px] text-[#9CA3AF] tabular-nums">
            {customText.length}/500
          </p>
        </div>
      )}

      {errorMsg && (
        <p role="alert" className="mt-4 text-right text-[13px] text-red-600">
          {errorMsg}
        </p>
      )}

      <div className="mt-7 flex justify-end">
        <button
          type="button"
          onClick={() => void handleSubmit()}
          disabled={!canSubmit}
          className="inline-flex h-11 items-center justify-center gap-2 rounded-[10px] bg-[#5B3FF5] px-5 text-[14.5px] font-medium text-white shadow-[0_4px_12px_-2px_rgba(91,63,245,0.45)] hover:bg-[#4D33DC] disabled:opacity-50 disabled:cursor-not-allowed transition-colors focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-[#5B3FF5]/30"
        >
          {saveFocus.isPending ? (
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          ) : (
            <>
              <span>Continue</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </>
          )}
        </button>
      </div>
    </div>
  );
}
