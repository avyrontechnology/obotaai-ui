/** Digits-only form of a DID, with the Indian country code made explicit, so `+91 79…`, `0 79…` and `79…` compare equal. */
export function didDigits(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  if (digits.length === 10) return `91${digits}`;
  if (digits.length === 11 && digits.startsWith("0")) return `91${digits.slice(1)}`;
  return digits;
}
