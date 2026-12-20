"use client";

import { use, useState } from "react";
import { ArrowLeft, Loader2, Pause, Play, Square } from "lucide-react";
import Link from "next/link";
import { CampaignReportPanel } from "@/components/campaigns/campaign-report-panel";
import { CampaignStatusBadge } from "@/components/campaigns/campaign-status-badge";
import { CampaignUploadCard } from "@/components/campaigns/campaign-upload-card";
import { RecipientTable } from "@/components/campaigns/recipient-table";
import { ErrorState } from "@/components/common/error-state";
import { PageHeader } from "@/components/common/page-header";
import { notify } from "@/lib/notify";
import { useCan } from "@/lib/rbac";
import { legalActions, type CampaignAction } from "@/lib/schemas/campaigns";
import { useCampaign, useCampaignAction, useCampaignReport } from "@/services/platform/campaigns";

const ACTION_LABEL: Record<CampaignAction, string> = { start: "Start", pause: "Pause", resume: "Resume", stop: "Stop" };
const ACTION_DONE: Record<CampaignAction, string> = {
  start: "Campaign started",
  pause: "Campaign paused",
  resume: "Campaign resumed",
  stop: "Campaign stopped",
};
const ACTION_ICON = { start: Play, pause: Pause, resume: Play, stop: Square } as const;
type Tab = "overview" | "report" | "recipients";

export default function CampaignDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const canWrite = useCan("campaigns.write");
  const [tab, setTab] = useState<Tab>("overview");
  // Poll while it can change under us; stop when it is at rest.
  const { data: campaign, isLoading, error, refetch } = useCampaign(id, 5000);
  const report = useCampaignReport(id, tab === "report");
  const act = useCampaignAction();

  if (isLoading) return <p className="p-8 text-sm text-muted-foreground">Loading…</p>;
  if (error || !campaign) return <ErrorState message="This campaign was not found." onRetry={() => refetch()} />;

  const total = Object.values(campaign.counts).reduce((a, b) => a + b, 0);
  const run = async (action: CampaignAction) => {
    if (action === "stop" && !window.confirm("Stop this campaign for good? It cannot be restarted.")) return;
    try {
      await act.mutateAsync({ id, action });
      notify.success(ACTION_DONE[action]);
    } catch (e) {
      notify.error(`Could not ${action} the campaign`, e);
    }
  };

  return (
    <div className="flex flex-col flex-1 max-w-6xl mx-auto w-full pt-6 md:pt-8 pb-16 px-4 md:px-8 space-y-6">
      <Link href="/campaigns" className="text-sm text-muted-foreground inline-flex items-center gap-1">
        <ArrowLeft className="w-4 h-4" /> All campaigns
      </Link>
      <PageHeader
        title={
          <>
            <span className="truncate">{campaign.name}</span> <CampaignStatusBadge status={campaign.status} />
          </>
        }
        description={`${total.toLocaleString()} recipients · up to ${campaign.max_attempts} attempts each · ${campaign.max_concurrency} calls at once`}
        actions={
          canWrite
            ? legalActions(campaign.status).map((action) => {
                const Icon = ACTION_ICON[action];
                return (
                  <button
                    key={action}
                    type="button"
                    disabled={act.isPending || (action === "start" && total === 0)}
                    onClick={() => run(action)}
                    className="h-11 px-5 rounded-2xl border border-border text-sm flex items-center gap-2 disabled:opacity-50"
                  >
                    {act.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Icon className="w-4 h-4" />}
                    {ACTION_LABEL[action]}
                  </button>
                );
              })
            : null
        }
      />
      <div role="tablist" className="flex gap-2 border-b border-border">
        {(["overview", "report", "recipients"] as const).map((t) => (
          <button
            key={t}
            role="tab"
            aria-selected={tab === t}
            onClick={() => setTab(t)}
            className={`px-4 py-2 text-sm capitalize ${tab === t ? "border-b-2 border-primary font-semibold" : "text-muted-foreground"}`}
          >
            {t}
          </button>
        ))}
      </div>
      {tab === "overview" && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {Object.entries(campaign.counts)
              .filter(([, n]) => n > 0)
              .map(([status, n]) => (
                <div key={status} className="rounded-2xl border border-border bg-card p-4">
                  <div className="text-xs text-muted-foreground capitalize">{status.replace(/_/g, " ")}</div>
                  <div className="text-xl font-semibold tabular-nums">{n.toLocaleString()}</div>
                </div>
              ))}
          </div>
          {campaign.eta && campaign.eta.dial_hours > 0 && (
            <p className="text-sm text-muted-foreground">
              {campaign.eta.dial_hours < 1
                ? "Less than an hour of calling left."
                : `About ${Math.round(campaign.eta.dial_hours)} calling hours left (roughly ${campaign.eta.calendar_days} day${campaign.eta.calendar_days === 1 ? "" : "s"}).`}
            </p>
          )}
          {canWrite && <CampaignUploadCard campaignId={id} disabled={campaign.status === "completed" || campaign.status === "stopped"} />}
        </div>
      )}
      {tab === "report" &&
        (report.isLoading ? (
          <p className="text-sm text-muted-foreground">Calculating…</p>
        ) : report.error || !report.data ? (
          <ErrorState message="Could not build the report." onRetry={() => report.refetch()} />
        ) : (
          <CampaignReportPanel report={report.data} />
        ))}
      {tab === "recipients" && <RecipientTable campaignId={id} />}
    </div>
  );
}
