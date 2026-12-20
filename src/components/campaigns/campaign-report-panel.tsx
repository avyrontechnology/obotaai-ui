"use client";

import { AlertTriangle, CheckCircle2 } from "lucide-react";
import { formatDuration } from "@/lib/format";
import type { CampaignReport, Rate } from "@/lib/schemas/campaigns";

const DISPOSITION_LABEL: Record<string, string> = {
  answered: "Answered",
  answered_short: "Answered (under 3 s)",
  busy: "Busy",
  no_answer: "No answer",
  unreachable: "Unreachable",
  rejected: "Rejected / invalid",
  failed: "Failed",
  failed_trunk: "Carrier error",
  unknown: "Outcome unknown",
  in_flight: "In progress",
};

/** A rate always shows its working; an empty denominator is a dash, never 0%. */
export function RateValue({ rate }: { rate: Rate }) {
  if (rate.value === null) return <span title="No data yet">—</span>;
  return (
    <span title={`${rate.numerator} of ${rate.denominator}`}>
      {(rate.value * 100).toFixed(1)}% <span className="text-xs text-muted-foreground">({rate.numerator}/{rate.denominator})</span>
    </span>
  );
}

function Stat({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="rounded-2xl border border-border bg-card p-4">
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className="mt-1 text-xl font-semibold tabular-nums">{children}</div>
    </div>
  );
}

export function CampaignReportPanel({ report }: { report: CampaignReport }) {
  const mix = Object.entries(report.attempts.by_disposition).sort((a, b) => b[1] - a[1]);
  return (
    <section className="space-y-4" aria-label="Report">
      <div
        role="status"
        className={
          report.consistent
            ? "flex items-center gap-2 text-sm text-emerald-700 dark:text-emerald-400"
            : "flex items-center gap-2 text-sm text-red-600 dark:text-red-400"
        }
      >
        {report.consistent ? <CheckCircle2 className="w-4 h-4" /> : <AlertTriangle className="w-4 h-4" />}
        {report.consistent
          ? "Totals check out: every number below adds up to the stored call records."
          : "These totals do not add up. Do not rely on the rates; contact support."}
      </div>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Stat label="Recipients">{report.recipients.total.toLocaleString()}</Stat>
        <Stat label="Calls placed">{report.attempts.total.toLocaleString()}</Stat>
        <Stat label="Answer rate">
          <RateValue rate={report.rates.answer_rate} />
        </Stat>
        <Stat label="Talk time">{formatDuration(report.talk_seconds)}</Stat>
        <Stat label="People reached">
          <RateValue rate={report.rates.recipient_reach_rate} />
        </Stat>
        <Stat label="Hung up under 3 s">
          <RateValue rate={report.rates.answered_short_rate} />
        </Stat>
        <Stat label="Still in progress">{report.attempts.unresolved.toLocaleString()}</Stat>
        <Stat label="Charged calls">{(report.attempts.by_billing.charged ?? 0).toLocaleString()}</Stat>
      </div>
      <div className="rounded-3xl border border-border bg-card p-5">
        <h3 className="font-semibold mb-3">What happened on each call</h3>
        {mix.length === 0 ? (
          <p className="text-sm text-muted-foreground">No calls placed yet.</p>
        ) : (
          <table className="w-full text-sm">
            <tbody>
              {mix.map(([key, count]) => (
                <tr key={key} className="border-t border-border first:border-0">
                  <td className="py-2">{DISPOSITION_LABEL[key] ?? key}</td>
                  <td className="py-2 text-right tabular-nums">{count.toLocaleString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {report.notes.map((note) => (
          <p key={note} className="mt-3 text-xs text-muted-foreground">
            {note}
          </p>
        ))}
      </div>
    </section>
  );
}
