"use client";

import type { ReactNode } from "react";
import { usePathname } from "next/navigation";
import { MotionConfig, motion } from "framer-motion";
import { OtobaOnboardingLogo } from "./otoba-logo";
import { EASE_SMOOTH, SCREEN_ENTER_TRANSITION } from "./onboarding-motion";
import { cn } from "@/lib/utils";

/**
 * Shared light-surface chromeless layout matching Figma Screens 03–08.
 * Top bar stays calm while progress segments fill smoothly; centered screen
 * content glides in with a gentle lift, scale, and blur-to-crisp settle.
 * Respects `prefers-reduced-motion` via `<MotionConfig reducedMotion="user">`.
 */
export function OnboardingShell({
  step,
  children,
  contentClassName,
}: {
  step?: 1 | 2 | 3;
  children: ReactNode;
  contentClassName?: string;
}) {
  const pathname = usePathname();
  const totalSteps = 3;

  return (
    <MotionConfig reducedMotion="user">
      <div className="auth-surface min-h-dvh w-full bg-white text-[#111827] flex flex-col">
        <header className="w-full px-6 md:px-10 h-[76px] flex items-center justify-between shrink-0">
          <OtobaOnboardingLogo href="/signup" />
          {step && (
            <div className="flex items-center gap-3" aria-label={`Step ${step} of ${totalSteps}`}>
              <div className="flex items-center gap-1.5" aria-hidden="true">
                {[1, 2, 3].map((segment) => {
                  const active = step >= segment;
                  return (
                    <span
                      key={segment}
                      className="relative h-[3.5px] w-7 overflow-hidden rounded-full bg-[#E5E0FC]"
                    >
                      <motion.span
                        initial={segment === step ? { scaleX: 0 } : false}
                        animate={{ scaleX: active ? 1 : 0 }}
                        transition={{ duration: 0.65, ease: EASE_SMOOTH, delay: 0.12 }}
                        style={{ transformOrigin: "left center" }}
                        className="absolute inset-0 rounded-full bg-[#5B3FF5]"
                      />
                    </span>
                  );
                })}
              </div>
              <motion.span
                key={`step-label-${step}`}
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.4, ease: EASE_SMOOTH }}
                className="text-[12.5px] font-medium text-[#6B7280] tabular-nums whitespace-nowrap"
              >
                Step {step} of {totalSteps}
              </motion.span>
            </div>
          )}
        </header>
        <main
          className={cn(
            "flex-1 w-full flex flex-col items-center justify-center px-6 pb-16 pt-4 overflow-x-clip",
            contentClassName
          )}
        >
          <motion.div
            key={pathname}
            initial={{ opacity: 0, y: 22, scale: 0.985, filter: "blur(4px)" }}
            animate={{ opacity: 1, y: 0, scale: 1, filter: "blur(0px)" }}
            transition={SCREEN_ENTER_TRANSITION}
            className="w-full flex flex-col items-center"
          >
            {children}
          </motion.div>
        </main>
      </div>
    </MotionConfig>
  );
}
