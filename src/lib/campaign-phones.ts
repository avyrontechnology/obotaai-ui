/** Split pasted phone numbers. Whitespace is NOT a separator: "98765 43210" is one number; the backend normalizes formats. */
export function parsePhones(text: string): string[] {
  return text
    .split(/[\n\r,;]+/)
    .map((p) => p.trim())
    .filter(Boolean);
}
