"use client";

import { useRef, type ClipboardEvent, type KeyboardEvent } from "react";
import { cn } from "@/lib/utils";

const OTP_LENGTH = 6;

/**
 * Accessible 6-digit OTP input matching Figma Screen 04:
 *   - numeric-only single-character cells
 *   - auto-advance on entry
 *   - Backspace clears current cell or steps back
 *   - Left/Right arrow navigation
 *   - full 6-digit paste support (strips spaces/non-digits)
 */
export function OtpInput({
  value,
  onChange,
  onComplete,
  disabled = false,
  invalid = false,
  autoFocus = true,
}: {
  value: string;
  onChange: (next: string) => void;
  onComplete?: (code: string) => void;
  disabled?: boolean;
  invalid?: boolean;
  autoFocus?: boolean;
}) {
  const inputRefs = useRef<Array<HTMLInputElement | null>>([]);
  const digits = Array.from({ length: OTP_LENGTH }, (_, idx) => value[idx] ?? "");

  const focusIndex = (index: number) => {
    const clamped = Math.max(0, Math.min(OTP_LENGTH - 1, index));
    inputRefs.current[clamped]?.focus();
    inputRefs.current[clamped]?.select();
  };

  const commitDigits = (nextDigits: string[], nextFocusIndex: number) => {
    const nextValue = nextDigits.join("").slice(0, OTP_LENGTH);
    onChange(nextValue);
    if (nextValue.length === OTP_LENGTH && /^\d{6}$/.test(nextValue)) {
      onComplete?.(nextValue);
    } else {
      focusIndex(nextFocusIndex);
    }
  };

  const handleChange = (index: number, raw: string) => {
    const cleaned = raw.replace(/\D/g, "");
    if (!cleaned) {
      const next = [...digits];
      next[index] = "";
      onChange(next.join(""));
      return;
    }

    const next = [...digits];
    if (cleaned.length > 1) {
      // Handle multi-digit mobile autofill or quick typing
      const slice = cleaned.slice(0, OTP_LENGTH - index).split("");
      slice.forEach((digit, offset) => {
        next[index + offset] = digit;
      });
      commitDigits(next, index + slice.length);
      return;
    }

    next[index] = cleaned;
    commitDigits(next, index + 1);
  };

  const handleKeyDown = (index: number, event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Backspace") {
      if (digits[index]) {
        event.preventDefault();
        const next = [...digits];
        next[index] = "";
        onChange(next.join(""));
      } else if (index > 0) {
        event.preventDefault();
        const next = [...digits];
        next[index - 1] = "";
        onChange(next.join(""));
        focusIndex(index - 1);
      }
      return;
    }
    if (event.key === "ArrowLeft" && index > 0) {
      event.preventDefault();
      focusIndex(index - 1);
      return;
    }
    if (event.key === "ArrowRight" && index < OTP_LENGTH - 1) {
      event.preventDefault();
      focusIndex(index + 1);
    }
  };

  const handlePaste = (event: ClipboardEvent<HTMLInputElement>) => {
    const pasted = event.clipboardData.getData("text").replace(/\D/g, "").slice(0, OTP_LENGTH);
    if (!pasted) return;
    event.preventDefault();
    const next = Array.from({ length: OTP_LENGTH }, (_, idx) => pasted[idx] ?? "");
    commitDigits(next, pasted.length);
  };

  return (
    <div className="flex items-center justify-center gap-2.5 sm:gap-3" role="group" aria-label="6-digit verification code">
      {digits.map((digit, index) => (
        <input
          key={index}
          ref={(el) => {
            inputRefs.current[index] = el;
          }}
          type="text"
          inputMode="numeric"
          pattern="[0-9]*"
          autoComplete={index === 0 ? "one-time-code" : "off"}
          autoFocus={autoFocus && index === 0}
          maxLength={OTP_LENGTH}
          value={digit}
          disabled={disabled}
          aria-label={`Digit ${index + 1} of ${OTP_LENGTH}`}
          aria-invalid={invalid ? true : undefined}
          onChange={(event) => handleChange(index, event.target.value)}
          onKeyDown={(event) => handleKeyDown(index, event)}
          onPaste={handlePaste}
          onFocus={(event) => event.currentTarget.select()}
          className={cn(
            "h-[56px] w-[48px] sm:h-[58px] sm:w-[50px] rounded-[12px] border bg-white text-center text-[22px] font-semibold text-[#111827] tabular-nums shadow-[0_1px_2px_rgba(16,24,40,0.04)] transition-all caret-[#5B3FF5]",
            "focus:outline-none focus:border-[#5B3FF5] focus:ring-[3px] focus:ring-[#5B3FF5]/15",
            "disabled:opacity-50 disabled:cursor-not-allowed",
            invalid
              ? "border-red-400 focus:border-red-500 focus:ring-red-500/15"
              : "border-[#D8DCE3]"
          )}
        />
      ))}
    </div>
  );
}
