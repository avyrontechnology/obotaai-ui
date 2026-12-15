"use client";

import { useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Plus, Users } from "lucide-react";
import { CsvUploadDialog } from "@/components/lead-lists/csv-upload-dialog";
import { LeadListRow } from "@/components/lead-lists/lead-list-row";
import { EmptyState } from "@/components/common/empty-state";
import { PageHeader } from "@/components/common/page-header";
import { SearchInput } from "@/components/common/search-input";
import { SkeletonList } from "@/components/common/skeleton-list";
import { ErrorState } from "@/components/common/error-state";
import { useLeadLists } from "@/services/platform/lead-lists";
import { minRoleFor, useCan } from "@/lib/rbac";

export default function LeadListsPage() {
  const canWrite = useCan("leadLists.write");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [query, setQuery] = useState("");
  const { data: leadLists, isLoading, error, refetch } = useLeadLists();

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return leadLists ?? [];
    return (leadLists ?? []).filter(
      (list) => list.name.toLowerCase().includes(needle) || list.list_id.toLowerCase().includes(needle)
    );
  }, [leadLists, query]);

  const countBadge = isLoading ? "—" : `${(leadLists ?? []).length} list${(leadLists ?? []).length === 1 ? "" : "s"}`;

  return (
    <div className="flex flex-col flex-1 min-h-[100dvh] max-w-7xl mx-auto w-full pt-6 md:pt-8 pb-16 px-4 md:px-8">
      <PageHeader
        title={
          <>
            <span className="truncate">Lead Lists</span>
            <span
              title={isLoading ? "Loading lead lists" : `${(leadLists ?? []).length} lead lists`}
              className="font-mono text-xs font-normal tracking-normal px-2.5 py-1 rounded-full border border-border bg-muted/50 text-muted-foreground shrink-0 tabular-nums"
            >
              {countBadge}
            </span>
          </>
        }
        description="Upload a CSV of recipients once, then reuse it across campaigns."
        actions={
          <>
            <SearchInput
              value={query}
              onChange={setQuery}
              placeholder="Search lead lists..."
              label="Search lead lists"
              className="w-full sm:w-auto"
            />
            <motion.button
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ delay: 0.15 }}
              onClick={() => setDialogOpen(true)}
              disabled={!canWrite}
              title={canWrite ? undefined : `Requires ${minRoleFor("leadLists.write")} role`}
              className="h-11 px-6 rounded-2xl bg-primary text-primary-foreground font-medium text-sm shadow-lg shadow-primary/20 transition-all hover:bg-primary/90 disabled:opacity-50 flex items-center gap-2 self-start sm:self-auto shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ember-400/50 motion-reduce:transition-none"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span>Upload CSV</span>
            </motion.button>
          </>
        }
      />

      {isLoading ? (
        <SkeletonList rows={5} />
      ) : error ? (
        <ErrorState message="Failed to load lead lists. Is the backend running?" onRetry={() => refetch()} />
      ) : (leadLists ?? []).length === 0 ? (
        <EmptyState icon={Users} title="No lead lists yet" description="Upload a CSV to create your first reusable lead list.">
          <button
            onClick={() => setDialogOpen(true)}
            disabled={!canWrite}
            title={canWrite ? undefined : `Requires ${minRoleFor("leadLists.write")} role`}
            className="px-6 py-3 rounded-2xl bg-primary text-primary-foreground text-sm font-semibold shadow-lg transition-all hover:shadow-xl disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ember-400/50 motion-reduce:transition-none"
          >
            Upload CSV
          </button>
        </EmptyState>
      ) : filtered.length === 0 ? (
        <EmptyState icon={Users} title="No matching lead lists" description="No lead lists match this search. Try clearing it.">
          <button
            onClick={() => setQuery("")}
            className="px-6 py-3 rounded-2xl bg-card border border-border text-sm font-semibold transition-all hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ember-400/50 motion-reduce:transition-none"
          >
            Clear search
          </button>
        </EmptyState>
      ) : (
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -8 }}
          transition={{ duration: 0.2 }}
          className="flex flex-col gap-4 motion-reduce:transition-none"
        >
          <div className="hidden lg:grid grid-cols-12 gap-4 px-6 py-3 text-[11px] font-mono uppercase tracking-widest text-muted-foreground">
            <div className="col-span-5 truncate">Lead list</div>
            <div className="col-span-3 truncate">Leads</div>
            <div className="col-span-2 truncate">ID</div>
            <div className="col-span-2 text-right truncate">Actions</div>
          </div>

          <AnimatePresence initial={false}>
            {filtered.map((leadList, index) => (
              <LeadListRow key={leadList.list_id} leadList={leadList} index={index} />
            ))}
          </AnimatePresence>
        </motion.div>
      )}

      <CsvUploadDialog open={dialogOpen} onClose={() => setDialogOpen(false)} />
    </div>
  );
}
