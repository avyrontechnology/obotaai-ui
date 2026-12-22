/** Pure helpers for the campaign create form: readiness checklist, retry preview, audience reach. */

export interface ReadinessInput {
  name: string;
  agentId: string;
  audienceContacts: number;
  hasListsPicked: boolean;
}

export interface ReadinessItem {
  key: string;
  label: string;
  ok: boolean;
  hint: string;
}

/** What is still missing before the campaign can be created and started. */
export function launchReadiness(input: ReadinessInput): ReadinessItem[] {
  return [
    { key: "name", label: "Campaign name", ok: input.name.trim().length > 0, hint: "Give the campaign a name" },
    { key: "agent", label: "AI agent", ok: input.agentId.length > 0, hint: "Choose the agent that makes the calls" },
    {
      key: "audience",
      label: "Audience",
      ok: input.hasListsPicked && input.audienceContacts > 0,
      hint: "Pick lead lists now, or upload a CSV on the campaign page",
    },
  ];
}

export function formatGap(minutes: number): string {
  if (minutes >= 60 && minutes % 60 === 0) return `${minutes / 60} h`;
  return `${minutes} min`;
}

export interface AttemptStep {
  label: string;
  gap: string | null;
}

/** First call followed by each retry, with the wait before it. */
export function attemptSequence(maxAttempts: number, retryMinutes: number): AttemptStep[] {
  const total = Math.max(1, Math.floor(maxAttempts));
  return Array.from({ length: total }, (_, i) => ({
    label: i === 0 ? "First call" : `Retry ${i}`,
    gap: i === 0 ? null : `+${formatGap(retryMinutes)}`,
  }));
}

/** "Up to 3 attempts over at least 1 h" for the summary line. */
export function attemptSummary(maxAttempts: number, retryMinutes: number): string {
  const total = Math.max(1, Math.floor(maxAttempts));
  if (total === 1) return "1 attempt, no retries";
  return `Up to ${total} attempts over at least ${formatGap(retryMinutes * (total - 1))}`;
}

export function audienceReach(
  lists: { list_id: string; lead_count: number }[],
  picked: string[],
): { contacts: number; lists: number } {
  const chosen = lists.filter((l) => picked.includes(l.list_id));
  return { contacts: chosen.reduce((sum, l) => sum + l.lead_count, 0), lists: chosen.length };
}

/** Calls the dialer may keep in flight: calls at once × pacing ratio. */
export function effectiveDialing(concurrency: number, pacingRatio: number): number {
  return Math.max(0, Math.floor(concurrency)) * Math.max(1, Math.floor(pacingRatio));
}
