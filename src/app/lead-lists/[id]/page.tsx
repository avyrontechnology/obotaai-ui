"use client";

import { use, useState } from "react";
import { ArrowLeft, ChevronLeft, ChevronRight, Megaphone, Pencil, Plus, Trash2 } from "lucide-react";
import Link from "next/link";
import { LeadEditDialog } from "@/components/lead-lists/lead-edit-dialog";
import { ErrorState } from "@/components/common/error-state";
import { PageHeader } from "@/components/common/page-header";
import { timeAgo } from "@/lib/format";
import { notify } from "@/lib/notify";
import { useCan } from "@/lib/rbac";
import type { CampaignLead } from "@/lib/schemas/platform";
import { useDeleteLead, useLeadList, useLeadListLeads } from "@/services/platform/lead-lists";

const PAGE_SIZE = 20;

export default function LeadListDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const [page, setPage] = useState(1);
  const canWrite = useCan("leadLists.write");
  // `null` = closed, `"new"` = adding, a lead = editing it.
  const [editing, setEditing] = useState<CampaignLead | "new" | null>(null);
  const removeLead = useDeleteLead(id);
  const deleteLead = async (lead: CampaignLead) => {
    if (!window.confirm(`Remove ${lead.name ?? lead.phone} from this list?`)) return;
    try {
      await removeLead.mutateAsync(lead.lead_id);
      notify.success("Lead removed");
    } catch (e) {
      notify.error("Could not remove the lead", e);
    }
  };

  const { data: leadList, isLoading, error } = useLeadList(id);
  const { data: leadsPage, isLoading: leadsLoading } = useLeadListLeads(id, page, PAGE_SIZE, !!leadList);

  if (isLoading) {
    return (
      <div className="max-w-7xl mx-auto w-full pt-6 md:pt-8 pb-16 px-4 md:px-8 space-y-4" aria-hidden="true">
        <div className="h-12 w-64 rounded-2xl bg-card border border-border animate-pulse motion-reduce:animate-none" />
        <div className="h-40 rounded-[2rem] bg-card border border-border animate-pulse motion-reduce:animate-none" />
        <div className="h-64 rounded-[2rem] bg-card border border-border animate-pulse motion-reduce:animate-none" />
      </div>
    );
  }

  if (error || !leadList) {
    return (
      <div className="max-w-7xl mx-auto w-full pt-6 md:pt-8 pb-16 px-4 md:px-8">
        <ErrorState message="Lead list not found.">
          <Link
            href="/lead-lists"
            className="px-6 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-400/60 motion-reduce:transition-none"
          >
            Back to Lead Lists
          </Link>
        </ErrorState>
      </div>
    );
  }

  const leads = leadsPage?.leads ?? [];
  const pagination = leadsPage?.pagination;

  return (
    <div className="flex flex-col flex-1 min-h-[100dvh] max-w-7xl mx-auto w-full pt-6 md:pt-8 pb-16 px-4 md:px-8">
      <Link
        href="/lead-lists"
        className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors mb-6 w-fit rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ember-400/50 motion-reduce:transition-none"
      >
        <ArrowLeft className="w-4 h-4" /> Lead Lists
      </Link>

      <PageHeader
        title={<span className="truncate" title={leadList.name}>{leadList.name}</span>}
        description={
          <span>
            {leadList.lead_count.toLocaleString()} leads · created {timeAgo(leadList.created_at)} · duplicates:{" "}
            {leadList.duplicate_option}
          </span>
        }
        className="mb-8"
        actions={
          <Link
            href="/campaigns"
            className="h-11 px-5 rounded-2xl bg-primary text-primary-foreground font-medium text-sm shadow-lg shadow-primary/20 transition-all hover:bg-primary/90 flex items-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ember-400/50 motion-reduce:transition-none"
          >
            <Megaphone className="w-4 h-4" aria-hidden="true" /> New campaign from this list
          </Link>
        }
      />

      <div className="flex items-center justify-between gap-2 mb-3">
        <h2 className="text-lg font-medium text-foreground truncate">Leads</h2>
        <div className="flex items-center gap-3">
          {pagination && (
            <span className="text-xs font-mono text-muted-foreground tabular-nums">
              Page {pagination.page} of {Math.max(pagination.pages, 1)} · {pagination.total.toLocaleString()} total
            </span>
          )}
          {canWrite && (
            <button
              type="button"
              onClick={() => setEditing("new")}
              className="h-9 px-4 rounded-full border border-border text-sm flex items-center gap-1.5 hover:bg-accent"
            >
              <Plus className="w-4 h-4" aria-hidden="true" /> Add lead
            </button>
          )}
        </div>
      </div>

      {leadsLoading ? (
        <div className="flex flex-col gap-2" aria-hidden="true">
          {Array.from({ length: 5 }).map((_, index) => (
            <div key={index} className="h-14 rounded-2xl bg-card border border-border animate-pulse motion-reduce:animate-none" />
          ))}
        </div>
      ) : leads.length === 0 ? (
        <div className="bg-card border border-border rounded-3xl p-6 md:p-8 text-center text-sm text-muted-foreground">
          No leads on this page.
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          <div className="hidden lg:grid grid-cols-12 gap-4 px-6 py-2 text-[11px] font-mono uppercase tracking-widest text-muted-foreground">
            <div className="col-span-4 truncate">Phone</div>
            <div className="col-span-3 truncate">Name</div>
            <div className="col-span-4 truncate">Custom fields</div>
            <div className="col-span-1" />
          </div>
          {leads.map((lead) => (
            <div
              key={lead.lead_id}
              className="grid grid-cols-1 lg:grid-cols-12 gap-2 lg:gap-4 lg:items-center p-4 lg:px-6 bg-card border border-border rounded-3xl min-w-0"
            >
              <div className="lg:col-span-4 font-mono text-sm text-foreground truncate">{lead.phone}</div>
              <div className="lg:col-span-3 text-sm text-muted-foreground truncate">{lead.name ?? "—"}</div>
              <div className="lg:col-span-4 text-xs font-mono text-muted-foreground truncate" title={JSON.stringify(lead.custom_fields)}>
                {Object.entries(lead.custom_fields)
                  .map(([key, value]) => `${key}=${String(value)}`)
                  .join(" · ") || "—"}
              </div>
              <div className="lg:col-span-1 flex items-center justify-end gap-1">
                {canWrite && (
                  <>
                    <button
                      type="button"
                      onClick={() => setEditing(lead)}
                      aria-label={`Edit ${lead.name ?? lead.phone}`}
                      className="p-2 rounded-xl text-muted-foreground hover:text-foreground hover:bg-muted"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteLead(lead)}
                      aria-label={`Remove ${lead.name ?? lead.phone}`}
                      className="p-2 rounded-xl text-muted-foreground hover:text-destructive hover:bg-muted"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {editing !== null && (
        <LeadEditDialog
          key={editing === "new" ? "new" : editing.lead_id}
          open
          listId={id}
          lead={editing === "new" ? undefined : editing}
          onClose={() => setEditing(null)}
        />
      )}

      {pagination && pagination.pages > 1 && (
        <div className="flex items-center justify-center gap-2 mt-6">
          <button
            onClick={() => setPage((current) => Math.max(1, current - 1))}
            disabled={!pagination || page <= 1}
            aria-label="Previous page"
            className="w-9 h-9 rounded-full flex items-center justify-center bg-card border border-border text-foreground hover:bg-accent disabled:opacity-40 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ember-400/50"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <span className="text-xs font-mono text-muted-foreground tabular-nums px-2">
            {pagination.page} / {Math.max(pagination.pages, 1)}
          </span>
          <button
            onClick={() => setPage((current) => (pagination.has_next ? current + 1 : current))}
            disabled={!pagination.has_next}
            aria-label="Next page"
            className="w-9 h-9 rounded-full flex items-center justify-center bg-card border border-border text-foreground hover:bg-accent disabled:opacity-40 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ember-400/50"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      )}
    </div>
  );
}
