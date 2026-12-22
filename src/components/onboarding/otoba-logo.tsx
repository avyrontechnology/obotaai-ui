import Link from "next/link";
import { cn } from "@/lib/utils";

/**
 * Onboarding brand mark matching the Figma design: rounded violet tile with a
 * crisp white ring and warm orange dot, paired with the lowercase `otoba`
 * wordmark. Kept scoped to onboarding so the existing OtobaAI lockup stays
 * untouched across the rest of the console.
 */
export function OtobaOnboardingLogo({
  href = "/",
  link = true,
  className,
}: {
  href?: string;
  link?: boolean;
  className?: string;
}) {
  const inner = (
    <>
      <span
        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[9px] bg-gradient-to-br from-[#6B4FF8] to-[#5134EC] shadow-[0_4px_12px_-4px_rgba(91,63,245,0.55)]"
        aria-hidden="true"
      >
        <svg viewBox="0 0 32 32" className="h-5 w-5" fill="none">
          <circle cx="15.5" cy="16.5" r="7.5" stroke="#FFFFFF" strokeWidth="3.2" />
          <circle cx="22.8" cy="9.2" r="2.6" fill="#F99B3D" />
        </svg>
      </span>
      <span className="text-[20px] font-bold tracking-[-0.03em] text-[#111827] leading-none">
        otoba
      </span>
    </>
  );

  if (!link) {
    return (
      <span className={cn("inline-flex items-center gap-2.5", className)} role="img" aria-label="otoba logo">
        {inner}
      </span>
    );
  }

  return (
    <Link
      href={href}
      aria-label="otoba home"
      className={cn("inline-flex items-center gap-2.5 shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#5B3FF5]/40 rounded-lg", className)}
    >
      {inner}
    </Link>
  );
}
