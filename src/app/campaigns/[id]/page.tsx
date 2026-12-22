"use client";

import { use, useState } from "react";
import { ArrowLeft, CalendarClock, CalendarX, Loader2, Pause, Play, RotateCcw, Square, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CampaignReportPanel } from "@/components/campaigns/campaign-report-panel";
import { CampaignStatusBadge } from "@/components/campaigns/campaign-status-badge";
import { CampaignUploadCard } from "@/components/campaigns/campaign-upload-card";
import { RecipientTable } from "@/components/campaigns/recipient-table";
import { ErrorState } from "@/components/common/error-state";
import { PageHeader } from "@/components/common/page-header";
import { notify } from "@/lib/notify";
import { useCan } from "@/lib/rbac";
import { legalActions, type CampaignAction } from "@/lib/schemas/campaigns";
import {
  useCampaign,
  useCampaignAction,
  useCampaignReport,
  useDeleteCampaign,
  useRetryFailedCampaign,
} from "@/services/platform/campaigns";

const ACTION_LABEL: Record<CampaignAction, string> = { start: "Start", pause: "Pause", resume: "Resume", stop: "Stop", schedule: "Schedule", unschedule: "Cancel schedule" };
const ACTION_DONE: Record<CampaignAction, string> = {
  start: "Campaign started",
  pause: "Campaign paused",
  resume: "Campaign resumed",
  stop: "Campaign stopped",
  schedule: "Campaign scheduled",
  unschedule: "Schedule cancelled",
};
const ACTION_ICON = { start: Play, pause: Pause, resume: Play, stop: Square, schedule: CalendarClock, unschedule: CalendarX } as const;
type Tab = "overview" | "report" | "recipients";

export default function CampaignDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const canWrite = useCan("campaigns.write");
  const [tab, setTab] = useState<Tab>("overview");
  // Poll while it can change under us; stop when it is at rest.
  const { data: campaign, isLoading, error, refetch } = useCampaign(id, 5000);
  const report = useCampaignReport(id, tab === "report");
  const act = useCampaignAction();
  const retry = useRetryFailedCampaign();
  const remove = useDeleteCampaign();
  const router = useRouter();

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

  const finished = campaign.status === "completed" || campaign.status === "stopped";
  const failedCount = (campaign.counts.failed ?? 0) + (campaign.counts.exhausted ?? 0);
  const canDelete = finished || campaign.status === "draft";
  const retryFailed = async () => {
    try {
      const fresh = await retry.mutateAsync(id);
      notify.success("Retry campaign created — review it and start it");
      router.push(`/campaigns/${fresh.campaign_id}`);
    } catch (e) {
      notify.error("Could not create the retry campaign", e);
    }
  };
  const deleteIt = async () => {
    if (!window.confirm("Delete this campaign? It will disappear from your list.")) return;
    try {
      await remove.mutateAsync(id);
      notify.success("Campaign deleted");
      router.push("/campaigns");
    } catch (e) {
      notify.error("Could not delete the campaign", e);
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
            {campaign.status === "running" && campaign.daily_call_cap && (campaign.daily_calls_today ?? 0) >= campaign.daily_call_cap && (
              <span className="ml-2 rounded-full border border-border px-2 py-0.5 text-xs font-normal text-muted-foreground">
                Daily limit reached, resumes at midnight
              </span>
            )}
          </>
        }
        description={`${total.toLocaleString()} recipients · up to ${campaign.max_attempts} attempts each · ${campaign.max_concurrency} calls at once${campaign.daily_call_cap ? ` · ${campaign.daily_calls_today ?? 0} of ${campaign.daily_call_cap.toLocaleString()} calls today` : ""}${campaign.scheduled_at && (campaign.status === "scheduled" || campaign.status === "draft") ? ` · ${campaign.status === "scheduled" ? "starts" : "set to start"} ${new Date(campaign.scheduled_at).toLocaleString()}` : ""}`}
        actions={
          canWrite ? (
            <>
              {finished && failedCount > 0 && (
                <button
                  type="button"
                  disabled={retry.isPending}
                  onClick={retryFailed}
                  className="h-11 px-5 rounded-2xl border border-border text-sm flex items-center gap-2 disabled:opacity-50"
                >
                  {retry.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <RotateCcw className="w-4 h-4" />}
                  Retry failed ({failedCount.toLocaleString()})
                </button>
              )}
              {canDelete && (
                <button
                  type="button"
                  disabled={remove.isPending}
                  onClick={deleteIt}
                  className="h-11 px-5 rounded-2xl border border-border text-sm text-destructive flex items-center gap-2 disabled:opacity-50"
                >
                  {remove.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4" />}
                  Delete
                </button>
              )}
              {legalActions(campaign.status).filter((action) => action !== "schedule" || campaign.scheduled_at).map((action) => {
                const Icon = ACTION_ICON[action];
                return (
                  <button
                    key={action}
                    type="button"
                    disabled={act.isPending || ((action === "start" || action === "schedule") && total === 0)}
                    onClick={() => run(action)}
                    className="h-11 px-5 rounded-2xl border border-border text-sm flex items-center gap-2 disabled:opacity-50"
                  >
                    {act.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Icon className="w-4 h-4" />}
                    {ACTION_LABEL[action]}
                  </button>
                );
              })}
            </>
          ) : null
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
