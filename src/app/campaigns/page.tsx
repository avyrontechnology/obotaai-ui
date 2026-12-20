"use client";

import { useState } from "react";
import { Megaphone, Plus, ShieldOff } from "lucide-react";
import Link from "next/link";
import { CampaignCreateDialog } from "@/components/campaigns/campaign-create-dialog";
import { CampaignStatusBadge } from "@/components/campaigns/campaign-status-badge";
import { EmptyState } from "@/components/common/empty-state";
import { ErrorState } from "@/components/common/error-state";
import { PageHeader } from "@/components/common/page-header";
import { SkeletonList } from "@/components/common/skeleton-list";
import { ApiError } from "@/lib/api-client";
import { minRoleFor, useCan } from "@/lib/rbac";
import { useCampaigns } from "@/services/platform/campaigns";

export default function CampaignsPage() {
  const canWrite = useCan("campaigns.write");
  const [open, setOpen] = useState(false);
  const { data, isLoading, error, refetch } = useCampaigns();

  // The backend answers 404 for workspaces the feature is not enabled for (same as an unknown id).
  const notEnabled = error instanceof ApiError && error.status === 404;

  return (
    <div className="flex flex-col flex-1 min-h-[100dvh] max-w-7xl mx-auto w-full pt-6 md:pt-8 pb-16 px-4 md:px-8">
      <PageHeader
        title="Campaigns"
        description="Call a list of people with an agent. Retries, calling hours and do-not-call are handled for you."
        actions={
          <>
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
      ) : (
        <ul className="space-y-3">
          {(data ?? []).map((campaign) => {
            const total = Object.values(campaign.counts).reduce((a, b) => a + b, 0);
            const done = (campaign.counts.answered ?? 0) + (campaign.counts.failed ?? 0) + (campaign.counts.exhausted ?? 0);
            return (
              <li key={campaign.campaign_id}>
                <Link
                  href={`/campaigns/${campaign.campaign_id}`}
                  className="flex items-center justify-between gap-4 rounded-3xl border border-border bg-card p-5 hover:bg-accent/40"
                >
                  <div className="min-w-0">
                    <div className="font-semibold truncate">{campaign.name}</div>
                    <div className="text-xs text-muted-foreground">
                      {total.toLocaleString()} recipients · {done.toLocaleString()} finished · {campaign.purpose}
                    </div>
                  </div>
                  <CampaignStatusBadge status={campaign.status} />
                </Link>
              </li>
            );
          })}
        </ul>
      )}
      <CampaignCreateDialog open={open} onClose={() => setOpen(false)} />
    </div>
  );
}
