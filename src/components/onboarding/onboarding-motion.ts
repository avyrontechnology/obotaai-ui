import type { Variants } from "framer-motion";

/** Shared unhurried deceleration curve for onboarding choreography. */
export const EASE_SMOOTH = [0.22, 1, 0.36, 1] as const;

export const SCREEN_ENTER_TRANSITION = {
  duration: 0.55,
  ease: EASE_SMOOTH,
};

/** Container variant that softly staggers direct `fadeUpItem` children. */
export const staggerContainer: Variants = {
  hidden: {},
  visible: {
    transition: {
      staggerChildren: 0.07,
      delayChildren: 0.06,
    },
  },
};

/** Tighter stagger for dense collections (cards, pills, OTP boxes). */
export const tightStaggerContainer: Variants = {
  hidden: {},
  visible: {
    transition: {
      staggerChildren: 0.05,
      delayChildren: 0.04,
    },
  },
};

/** Soft vertical drift + blur-to-crisp settle for sections and headings. */
export const fadeUpItem: Variants = {
  hidden: {
    opacity: 0,
    y: 16,
    filter: "blur(3px)",
  },
  visible: {
    opacity: 1,
    y: 0,
    filter: "blur(0px)",
    transition: {
      duration: 0.52,
      ease: EASE_SMOOTH,
    },
  },
};

/** Gentle lift for interactive cards (Focus grid, Ready cards). */
export const cardItem: Variants = {
  hidden: {
    opacity: 0,
    y: 20,
    scale: 0.975,
  },
  visible: {
    opacity: 1,
    y: 0,
    scale: 1,
    transition: {
      duration: 0.48,
      ease: EASE_SMOOTH,
    },
  },
};

/** Soft pop for pills and OTP boxes. */
export const pillItem: Variants = {
  hidden: {
    opacity: 0,
    y: 10,
    scale: 0.94,
  },
  visible: {
    opacity: 1,
    y: 0,
    scale: 1,
    transition: {
      duration: 0.4,
      ease: EASE_SMOOTH,
    },
  },
};
