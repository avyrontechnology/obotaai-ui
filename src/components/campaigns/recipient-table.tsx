"use client";

import { useState } from "react";
import { ExternalLink } from "lucide-react";
import { Modal } from "@/components/common/modal";
import { formatDuration } from "@/lib/format";
import { fieldStyles } from "@/lib/field-styles";
import { RECIPIENT_STATUSES, type RecipientStatus } from "@/lib/schemas/campaigns";
import Link from "next/link";
import { useCampaignRecipients, useRecipientTimeline } from "@/services/platform/campaigns";
import { useExecutions } from "@/services/platform/executions";
import { RecipientStatusBadge } from "./campaign-status-badge";

const PAGE = 50;

/** Phone numbers are customer data: shown in full only to the owning tenant, as the API already guarantees. */
export function RecipientTable({ campaignId }: { campaignId: string }) {
  const [status, setStatus] = useState<RecipientStatus | "">("");
  const [cursors, setCursors] = useState<string[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const after = cursors[cursors.length - 1];
  const { data: rows, isLoading, error } = useCampaignRecipients(campaignId, status || undefined, after, PAGE);

  return (
    <section className="space-y-3" aria-label="Recipients list">
      <div className="flex items-center gap-3">
        <select
          aria-label="Filter by status"
          className={`${fieldStyles.fieldSm} max-w-xs`}
          value={status}
          onChange={(e) => {
            setStatus(e.target.value as RecipientStatus | "");
            setCursors([]);
          }}
        >
          <option value="">All statuses</option>
          {RECIPIENT_STATUSES.map((s) => (
            <option key={s} value={s}>
              {s.replace(/_/g, " ")}
            </option>
          ))}
        </select>
      </div>
      {error ? (
        <p role="alert" className="text-sm text-red-600">
          Could not load recipients.
        </p>
      ) : isLoading ? (
        <p className="text-sm text-muted-foreground">Loading…</p>
      ) : (rows ?? []).length === 0 ? (
        <p className="text-sm text-muted-foreground">No recipients{status ? " with this status" : " yet"}.</p>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-border">
          <table className="w-full text-sm">
            <thead className="bg-muted/50 text-left text-xs text-muted-foreground">
              <tr>
                <th className="p-3">Phone</th>
                <th className="p-3">Status</th>
                <th className="p-3">Attempts</th>
                <th className="p-3">Timezone</th>
                <th className="p-3">Why skipped</th>
              </tr>
            </thead>
            <tbody>
              {(rows ?? []).map((row) => (
                <tr
                  key={row.recipient_id}
                  className="border-t border-border hover:bg-accent/40 cursor-pointer"
                  onClick={() => setSelected(row.recipient_id)}
                >
                  <td className="p-3 font-mono">
                    <button type="button" className="underline-offset-2 hover:underline" onClick={() => setSelected(row.recipient_id)}>
                      {row.phone_e164}
                    </button>
                  </td>
                  <td className="p-3">
                    <RecipientStatusBadge status={row.status} attempts={row.attempt_count} />
                  </td>
                  <td className="p-3 tabular-nums">{row.attempt_count}</td>
                  <td className="p-3">{row.timezone ?? (row.timezone_source === "ambiguous" ? "several (strictest applies)" : "—")}</td>
                  <td className="p-3">{row.skip_reason ? row.skip_reason.replace(/_/g, " ") : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <div className="flex justify-between">
        <button
          type="button"
          disabled={cursors.length === 0}
          onClick={() => setCursors((c) => c.slice(0, -1))}
          className="h-9 px-4 rounded-xl border border-border text-sm disabled:opacity-40"
        >
          Previous
        </button>
        <button
          type="button"
          disabled={(rows ?? []).length < PAGE}
          onClick={() => rows && setCursors((c) => [...c, rows[rows.length - 1].recipient_id])}
          className="h-9 px-4 rounded-xl border border-border text-sm disabled:opacity-40"
        >
          Next
        </button>
      </div>
      <TimelineModal campaignId={campaignId} recipientId={selected} onClose={() => setSelected(null)} />
    </section>
  );
}

function TimelineModal({ campaignId, recipientId, onClose }: { campaignId: string; recipientId: string | null; onClose: () => void }) {
  const { data, isLoading, error } = useRecipientTimeline(campaignId, recipientId);
  // One request for the whole history: only attempts that connected can have a saved call.
  const connected = (data?.attempts ?? []).filter((a) => a.talk_seconds > 0).map((a) => a.attempt_id);
  const { data: calls } = useExecutions({ external_refs: connected }, { staleTime: 60_000 });
  const callByAttempt = new Map<string, string>();
  for (const call of calls ?? []) if (call.external_ref) callByAttempt.set(call.external_ref, call.execution_id);
  return (
    <Modal open={recipientId !== null} onClose={onClose} label="Recipient timeline" title="Call history">
      <div className="p-1 space-y-3 text-sm">
        {error ? (
          <p role="alert" className="text-red-600">Could not load this recipient.</p>
        ) : isLoading || !data ? (
          <p className="text-muted-foreground">Loading…</p>
        ) : (
          <>
            <p className="font-mono">{data.recipient.phone_e164}</p>
            {data.attempts.length === 0 ? (
              <p className="text-muted-foreground">No calls placed to this person yet.</p>
            ) : (
              <ol className="space-y-3">
                {data.attempts.map((a, index) => (
                  <li key={a.attempt_id} className="rounded-2xl border border-border p-3 space-y-1">
                    <div className="flex justify-between">
                      <strong>Attempt {index + 1}</strong>
                      <span>{(a.disposition ?? a.state).replace(/_/g, " ")}</span>
                    </div>
                    <div className="text-xs text-muted-foreground">
                      {a.started_at ? new Date(a.started_at).toLocaleString() : "—"} · talk {formatDuration(a.talk_seconds)} · billing{" "}
                      {a.billing_state.replace(/_/g, " ")}
                      {a.hangup_cause ? ` · ${a.hangup_cause}` : ""}
                    </div>
                    {callByAttempt.has(a.attempt_id) && (
                      <Link
                        href={`/calls?execution_id=${encodeURIComponent(callByAttempt.get(a.attempt_id) ?? "")}`}
                        className="mr-3 inline-flex items-center gap-1 text-xs underline"
                      >
                        View transcript and recording
                      </Link>
                    )}
                    {a.recording_url && (
                      <a
                        href={a.recording_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-xs underline"
                      >
                        Listen to the call <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                  </li>
                ))}
              </ol>
            )}
          </>
        )}
      </div>
    </Modal>
  );
}
