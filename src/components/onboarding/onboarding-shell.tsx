import type { ReactNode } from "react";
import { OtobaOnboardingLogo } from "./otoba-logo";
import { cn } from "@/lib/utils";

/**
 * Shared light-surface chromeless layout matching Figma Screens 03–08.
 * Top bar holds the `otoba` logo on the left and optional 2-step progress
 * indicator on the right (`step={1}` or `step={2}`).
 */
export function OnboardingShell({
  step,
  children,
  contentClassName,
}: {
  step?: 1 | 2;
  children: ReactNode;
  contentClassName?: string;
}) {
  return (
    <div className="auth-surface min-h-dvh w-full bg-white text-[#111827] flex flex-col">
      <header className="w-full px-6 md:px-10 h-[76px] flex items-center justify-between shrink-0">
        <OtobaOnboardingLogo href="/signup" />
        {step && (
          <div className="flex items-center gap-3" aria-label={`Step ${step} of 2`}>
            <div className="flex items-center gap-1.5" aria-hidden="true">
              <span
                className={cn(
                  "h-[3.5px] w-7 rounded-full transition-colors",
                  step >= 1 ? "bg-[#5B3FF5]" : "bg-[#E5E0FC]"
                )}
              />
              <span
                className={cn(
                  "h-[3.5px] w-7 rounded-full transition-colors",
                  step >= 2 ? "bg-[#5B3FF5]" : "bg-[#E5E0FC]"
                )}
              />
            </div>
            <span className="text-[12.5px] font-medium text-[#6B7280] tabular-nums whitespace-nowrap">
              Step {step} of 2
            </span>
          </div>
        )}
      </header>
      <main
        className={cn(
          "flex-1 w-full flex flex-col items-center justify-center px-6 pb-16 pt-4",
          contentClassName
        )}
      >
        {children}
      </main>
    </div>
  );
}
