"use client";

import { motion } from "framer-motion";
import { AlertCircle, Check, Loader2 } from "lucide-react";
import type { ProvisioningStep } from "@/lib/schemas/onboarding";
import { EASE_SMOOTH, staggerContainer } from "./onboarding-motion";
import { cn } from "@/lib/utils";

/**
 * 4-row provisioning progress card matching Figma Screen 07:
 *   - completed: solid emerald circle + white check
 *   - in_progress: violet partial-arc spinner
 *   - pending: hollow light-gray circle
 *   - failed: red alert circle + optional retry CTA
 */
export function ProvisioningStatusCard({
  steps,
  error,
  retrying = false,
  onRetry,
}: {
  steps: ProvisioningStep[];
  error?: string | null;
  retrying?: boolean;
  onRetry?: () => void;
}) {
  const hasFailure = Boolean(error) || steps.some((step) => step.status === "failed");

  return (
    <div
      className="w-full max-w-[460px] rounded-2xl border border-[#EAECF0] bg-white px-6 py-5 shadow-[0_8px_28px_-16px_rgba(17,24,39,0.14)]"
      role="status"
      aria-live="polite"
    >
      <motion.ul
        variants={staggerContainer}
        initial="hidden"
        animate="visible"
        className="space-y-4"
      >
        {steps.map((step) => (
          <motion.li
            key={step.key}
            variants={{
              hidden: { opacity: 0, x: -10 },
              visible: { opacity: 1, x: 0, transition: { duration: 0.45, ease: EASE_SMOOTH } },
            }}
            className="flex items-center gap-3.5"
          >
            {step.status === "completed" && (
              <motion.span
                initial={{ scale: 0.55, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ type: "spring", stiffness: 280, damping: 20 }}
                className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#159A5B] text-white"
                aria-label="Completed"
              >
                <Check className="h-3.5 w-3.5" strokeWidth={3} aria-hidden="true" />
              </motion.span>
            )}
            {step.status === "in_progress" && (
              <span
                className="relative flex h-6 w-6 shrink-0 items-center justify-center"
                aria-label="In progress"
              >
                <span className="h-6 w-6 rounded-full border-2 border-[#E5E0FC] border-t-[#5B3FF5] animate-spin motion-reduce:animate-none" />
              </span>
            )}
            {step.status === "pending" && (
              <span
                className="h-6 w-6 shrink-0 rounded-full border-[1.75px] border-[#D0D5DD] bg-white"
                aria-label="Pending"
              />
            )}
            {step.status === "failed" && (
              <span
                className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-red-100 text-red-600"
                aria-label="Failed"
              >
                <AlertCircle className="h-4 w-4" aria-hidden="true" />
              </span>
            )}
            <span
              className={cn(
                "text-[15px] leading-snug transition-colors duration-500",
                step.status === "pending"
                  ? "text-[#6B7280] font-normal"
                  : step.status === "failed"
                    ? "text-red-700 font-medium"
                    : "text-[#111827] font-medium"
              )}
            >
              {step.label}
            </span>
          </motion.li>
        ))}
      </motion.ul>

      {hasFailure && (
        <div className="mt-5 border-t border-[#F2F4F7] pt-4 flex flex-col gap-3">
          <p className="text-[13.5px] leading-relaxed text-red-700">
            {error || "Something went wrong while setting up your workspace."}
          </p>
          {onRetry && (
            <button
              type="button"
              onClick={onRetry}
              disabled={retrying}
              className="inline-flex h-10 w-fit items-center justify-center gap-2 rounded-[10px] bg-[#5B3FF5] px-4 text-sm font-medium text-white hover:bg-[#4D33DC] disabled:opacity-60 transition-colors"
            >
              {retrying && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
              Retry setup
            </button>
          )}
        </div>
      )}
    </div>
  );
}
