"use client";

import { cn } from "@/lib/utils";
import type { CampaignStatus, RecipientStatus } from "@/lib/schemas/campaigns";

const NEUTRAL = "bg-muted text-muted-foreground border-border";
const ACTIVE = "bg-ember-400/10 text-ember-700 dark:text-ember-300 border-ember-400/20";
const WARN = "bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/20";
const GOOD = "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/20";
const BAD = "bg-red-500/10 text-red-700 dark:text-red-400 border-red-500/20";

const CAMPAIGN: Record<CampaignStatus, { pill: string; label: string }> = {
  draft: { pill: NEUTRAL, label: "Draft" },
  scheduled: { pill: ACTIVE, label: "Scheduled" },
  running: { pill: ACTIVE, label: "Running" },
  paused: { pill: WARN, label: "Paused" },
  blocked_no_funds: { pill: BAD, label: "Out of funds" },
  completed: { pill: GOOD, label: "Completed" },
  stopped: { pill: NEUTRAL, label: "Stopped" },
};

const RECIPIENT: Record<RecipientStatus, { pill: string; label: string }> = {
  pending: { pill: NEUTRAL, label: "Waiting" },
  leased: { pill: ACTIVE, label: "Queued" },
  dialing: { pill: ACTIVE, label: "Dialing" },
  awaiting_outcome: { pill: ACTIVE, label: "In call" },
  answered: { pill: GOOD, label: "Answered" },
  retry_wait: { pill: WARN, label: "Retrying" },
  failed: { pill: BAD, label: "Failed" },
  dnc: { pill: BAD, label: "Do not call" },
  exhausted: { pill: WARN, label: "No answer (gave up)" },
  skipped: { pill: NEUTRAL, label: "Skipped" },
};

function Pill({ pill, label }: { pill: string; label: string }) {
  return (
    <span className={cn("inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium", pill)}>
      {label}
    </span>
  );
}

export function CampaignStatusBadge({ status }: { status: CampaignStatus }) {
  return <Pill {...CAMPAIGN[status]} />;
}

/** A recipient waiting with attempts already made is shown as "Retrying" (the backend keeps it `pending`). */
export function RecipientStatusBadge({ status, attempts = 0 }: { status: RecipientStatus; attempts?: number }) {
  if (status === "pending" && attempts > 0) return <Pill {...RECIPIENT.retry_wait} />;
  return <Pill {...RECIPIENT[status]} />;
}
