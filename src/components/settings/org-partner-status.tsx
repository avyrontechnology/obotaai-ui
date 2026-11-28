"use client";

import { Building2 } from "lucide-react";
import { usePartnerStatus } from "@/services/platform/partner-status";
import { StatusPill } from "@/components/integrations/status-pill";

function FeatureBadge({ label, enabled }: { label: string; enabled: boolean }) {
  return (
    <span
      className={
        enabled
          ? "inline-flex items-center px-2 py-0.5 rounded-full text-[11px] border bg-primary/10 text-ember-700 dark:text-ember-300 border-primary/20"
          : "inline-flex items-center px-2 py-0.5 rounded-full text-[11px] border bg-muted text-muted-foreground border-border"
      }
    >
      {label}
    </span>
  );
}

export function OrgPartnerStatus() {
  const { data, isLoading, error } = usePartnerStatus();

  return (
    <section className="rounded-3xl border border-border bg-card p-5 md:p-6 min-w-0">
      <div className="flex items-center gap-3 mb-6">
        <Building2 className="w-5 h-5 text-muted-foreground shrink-0" aria-hidden="true" />
        <div>
          <h3 className="font-semibold text-foreground tracking-tight">Partner status</h3>
          <p className="text-sm text-muted-foreground mt-1">
            Live from console-core — status, plan, and feature flags for your partner.
          </p>
        </div>
      </div>

      {isLoading ? (
        <div className="h-24 rounded-2xl bg-muted/50 border border-border animate-pulse motion-reduce:animate-none" />
      ) : error ? (
        <p className="text-sm text-muted-foreground rounded-2xl border border-dashed border-border p-6 text-center">
          Could not load partner status. Is console-core reachable?
        </p>
      ) : !data?.partner_id ? (
        <p className="text-sm text-muted-foreground rounded-2xl border border-dashed border-border p-6 text-center">
          This account isn&apos;t linked to a console-core partner yet.
        </p>
      ) : (
        <div className="rounded-2xl border border-border bg-muted/40 p-4 space-y-3 min-w-0">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="font-medium text-foreground truncate" title={data.details?.name}>
                {data.details?.name ?? `Partner ${data.partner_id}`}
              </p>
              <p className="text-[11px] font-mono uppercase tracking-wider text-muted-foreground truncate">
                partner {data.partner_id}
              </p>
            </div>
            <StatusPill status={data.details?.is_active ? "live" : "attention"} />
          </div>

          <div className="flex flex-wrap gap-3 text-xs text-muted-foreground">
            {data.details && (
              <>
                <span>Status: {data.details.partner_status}</span>
                <span>Licenses: {data.details.active_license}</span>
              </>
            )}
            {data.meta?.subscription_mode && <span>Plan: {data.meta.subscription_mode}</span>}
          </div>

          {data.meta && (
            <div className="flex flex-wrap gap-2">
              <FeatureBadge label="Obota" enabled={data.meta.is_obotaai_enabled} />
              <FeatureBadge label="Talko" enabled={data.meta.is_talko_enabled} />
            </div>
          )}
        </div>
      )}
    </section>
  );
}
