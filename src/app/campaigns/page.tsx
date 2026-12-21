"use client";

import { useMemo, useState } from "react";
import { AlertTriangle, Archive, ArchiveRestore, CheckCircle2, Megaphone, Play, Plus, ShieldOff } from "lucide-react";
import Link from "next/link";
import { CampaignCreateDialog } from "@/components/campaigns/campaign-create-dialog";
import { CampaignStatusBadge } from "@/components/campaigns/campaign-status-badge";
import { EmptyState } from "@/components/common/empty-state";
import { ErrorState } from "@/components/common/error-state";
import { PageHeader } from "@/components/common/page-header";
import { SearchInput } from "@/components/common/search-input";
import { SkeletonList } from "@/components/common/skeleton-list";
import { SettingsStatCard, SettingsStatsGrid } from "@/components/settings/settings-stats";
import { ApiError } from "@/lib/api-client";
import { minRoleFor, useCan } from "@/lib/rbac";
import type { CampaignStatus } from "@/lib/schemas/campaigns";
import { cn } from "@/lib/utils";
import { notify } from "@/lib/notify";
import { useArchiveCampaign, useCampaigns } from "@/services/platform/campaigns";

type StatusFilter = "all" | CampaignStatus | "archived";
const STATUS_OPTIONS: StatusFilter[] = ["all", "draft", "scheduled", "running", "paused", "completed", "stopped", "archived"];
// Only these may be archived, matching the engine rule.
const ARCHIVABLE: CampaignStatus[] = ["draft", "completed", "stopped"];

export default function CampaignsPage() {
  const canWrite = useCan("campaigns.write");
  const [open, setOpen] = useState(false);
  const { data, isLoading, error, refetch } = useCampaigns();
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const archive = useArchiveCampaign();
  const toggleArchive = async (id: string, archived: boolean) => {
    try {
      await archive.mutateAsync({ id, archived });
      notify.success(archived ? "Campaign archived" : "Campaign restored");
    } catch (e) {
      notify.error(archived ? "Could not archive the campaign" : "Could not restore the campaign", e);
    }
  };

  // The list endpoint has no status/search parameter, so summary and filters work on the loaded rows.
  const summary = useMemo(() => {
    const out = { total: 0, running: 0, scheduled: 0, paused: 0, completed: 0, recipients: 0, answered: 0, failed: 0, queued: 0 };
    for (const c of data ?? []) {
      if (c.archived) continue; // archived campaigns are tucked away, not counted
      out.total += 1;
      if (c.status === "running") out.running += 1;
      if (c.status === "scheduled") out.scheduled += 1;
      if (c.status === "paused") out.paused += 1;
      if (c.status === "completed") out.completed += 1;
      out.recipients += Object.values(c.counts).reduce((a, b) => a + b, 0);
      out.answered += c.counts.answered ?? 0;
      out.failed += (c.counts.failed ?? 0) + (c.counts.exhausted ?? 0);
      out.queued += (c.counts.pending ?? 0) + (c.counts.retry_wait ?? 0);
    }
    return out;
  }, [data]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (data ?? []).filter((c) => {
      if (statusFilter === "archived") {
        if (!c.archived) return false;
      } else {
        if (c.archived) return false;
        if (statusFilter !== "all" && c.status !== statusFilter) return false;
      }
      return !q || c.name.toLowerCase().includes(q) || c.purpose.toLowerCase().includes(q);
    });
  }, [data, query, statusFilter]);

  // The backend answers 404 for workspaces the feature is not enabled for (same as an unknown id).
  const notEnabled = error instanceof ApiError && error.status === 404;

  return (
    <div className="flex flex-col flex-1 min-h-[100dvh] max-w-7xl mx-auto w-full pt-6 md:pt-8 pb-16 px-4 md:px-8">
      <PageHeader
        title="Campaigns"
        description="Call a list of people with an agent. Retries, calling hours and do-not-call are handled for you."
        actions={
          <>
            <SearchInput value={query} onChange={setQuery} placeholder="Search campaigns..." label="Search campaigns" />
            <Link href="/campaigns/dnc" className="h-11 px-4 rounded-2xl border border-border text-sm flex items-center gap-2">
              <ShieldOff className="w-4 h-4" /> Do-not-call list
            </Link>
            <button
              type="button"
              disabled={!canWrite}
              title={canWrite ? undefined : `Requires ${minRoleFor("campaigns.write")} role`}
              onClick={() => setOpen(true)}
              className="h-11 px-5 rounded-2xl bg-primary text-primary-foreground text-sm font-medium flex items-center gap-2 disabled:opacity-50"
            >
              <Plus className="w-4 h-4" /> New campaign
            </button>
          </>
        }
      />
      <SettingsStatsGrid label="Campaign summary">
        <SettingsStatCard
          title="Total campaigns"
          icon={Megaphone}
          value={isLoading ? "—" : String(summary.total)}
          caption={isLoading ? "—" : `${summary.recipients.toLocaleString()} recipients total`}
          loading={isLoading}
          delay={0}
        />
        <SettingsStatCard
          title="Running"
          icon={Play}
          value={isLoading ? "—" : String(summary.running)}
          caption={isLoading ? "—" : `${summary.scheduled} scheduled · ${summary.paused} paused`}
          loading={isLoading}
          delay={0.05}
        />
        <SettingsStatCard
          title="Completed"
          icon={CheckCircle2}
          value={isLoading ? "—" : String(summary.completed)}
          caption={isLoading ? "—" : `${summary.answered.toLocaleString()} calls answered`}
          loading={isLoading}
          delay={0.1}
        />
        <SettingsStatCard
          title="Failed calls"
          icon={AlertTriangle}
          value={isLoading ? "—" : String(summary.failed)}
          caption={isLoading ? "—" : `${summary.queued.toLocaleString()} queued`}
          loading={isLoading}
          delay={0.15}
        />
      </SettingsStatsGrid>

      {!isLoading && !error && (data ?? []).length > 0 && (
        <div className="flex flex-wrap items-center gap-2 mb-6">
          {STATUS_OPTIONS.map((option) => (
            <button
              key={option}
              type="button"
              onClick={() => setStatusFilter(option)}
              aria-pressed={statusFilter === option}
              className={cn(
                "px-4 h-9 rounded-full text-xs font-mono border transition-colors duration-200 capitalize focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ember-400/50 motion-reduce:transition-none",
                statusFilter === option
                  ? "border-primary/40 bg-primary/10 text-foreground"
                  : "border-border text-muted-foreground hover:text-foreground hover:bg-muted/50"
              )}
            >
              {option}
            </button>
          ))}
          <span className="ml-auto text-xs font-mono text-muted-foreground tabular-nums" aria-live="polite">
            {filtered.length} of {statusFilter === "archived" ? (data ?? []).filter((c) => c.archived).length : summary.total} shown
          </span>
        </div>
      )}

      {isLoading ? (
        <SkeletonList />
      ) : notEnabled ? (
        <EmptyState
          icon={Megaphone}
          title="Campaigns are not enabled for your workspace yet"
          description="Ask your account manager to turn on the new campaigns."
        />
      ) : error ? (
        <ErrorState message="Could not load campaigns." onRetry={() => refetch()} />
      ) : (data ?? []).length === 0 ? (
        <EmptyState icon={Megaphone} title="No campaigns yet" description="Create one, upload a CSV, and start it." />
      ) : filtered.length === 0 ? (
        <EmptyState icon={Megaphone} title="No matching campaigns" description="Try a different status or search." />
      ) : (
        <ul className="space-y-3">
          {filtered.map((campaign) => {
            const total = Object.values(campaign.counts).reduce((a, b) => a + b, 0);
            const done = (campaign.counts.answered ?? 0) + (campaign.counts.failed ?? 0) + (campaign.counts.exhausted ?? 0);
            return (
              <li key={campaign.campaign_id} className="flex items-center gap-2">
                <Link
                  href={`/campaigns/${campaign.campaign_id}`}
                  className="flex flex-1 min-w-0 items-center justify-between gap-4 rounded-3xl border border-border bg-card p-5 hover:bg-accent/40"
                >
                  <div className="min-w-0">
                    <div className="font-semibold truncate">{campaign.name}</div>
                    <div className="text-xs text-muted-foreground">
                      {total.toLocaleString()} recipients · {done.toLocaleString()} finished · {campaign.purpose}
                    </div>
                  </div>
                  <CampaignStatusBadge status={campaign.status} />
                </Link>
                {canWrite && (campaign.archived || ARCHIVABLE.includes(campaign.status)) && (
                  <button
                    type="button"
                    disabled={archive.isPending}
                    onClick={() => toggleArchive(campaign.campaign_id, !campaign.archived)}
                    aria-label={`${campaign.archived ? "Restore" : "Archive"} ${campaign.name}`}
                    title={campaign.archived ? "Restore to the main list" : "Archive (hide from the main list)"}
                    className="h-11 w-11 shrink-0 rounded-2xl border border-border text-muted-foreground hover:text-foreground hover:bg-accent flex items-center justify-center disabled:opacity-50"
                  >
                    {campaign.archived ? <ArchiveRestore className="w-4 h-4" /> : <Archive className="w-4 h-4" />}
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}
      <CampaignCreateDialog open={open} onClose={() => setOpen(false)} />
    </div>
  );
}
