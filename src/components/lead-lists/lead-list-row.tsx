"use client";

import { memo, useState } from "react";
import { motion } from "framer-motion";
import { Check, ChevronRight, Trash2, Users, X } from "lucide-react";
import Link from "next/link";
import { timeAgo } from "@/lib/format";
import { notify } from "@/lib/notify";
import { minRoleFor, useCan } from "@/lib/rbac";
import { cn } from "@/lib/utils";
import { useDeleteLeadList } from "@/services/platform/lead-lists";
import type { LeadList } from "@/lib/schemas/platform";

export const LeadListRow = memo(function LeadListRow({ leadList, index }: { leadList: LeadList; index: number }) {
  const canWrite = useCan("leadLists.write");
  const deleteMutation = useDeleteLeadList();
  const [confirming, setConfirming] = useState(false);
  const detailHref = `/lead-lists/${leadList.list_id}`;

  const handleDelete = () => {
    deleteMutation.mutate(leadList.list_id, {
      onSuccess: () => notify.success("Lead list deleted", { description: leadList.name }),
      onError: (error) => notify.error("Delete failed", error),
    });
    setConfirming(false);
  };

  return (
    <motion.div
      layout="position"
      initial={{ opacity: 0, x: -8 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: -8 }}
      transition={{ duration: 0.18, delay: Math.min(index * 0.03, 0.24) }}
      className="grid grid-cols-1 lg:grid-cols-12 gap-4 lg:items-center p-5 md:p-6 bg-card border border-border rounded-3xl transition-colors duration-200 hover:bg-muted/60 hover:border-primary/25 focus-within:border-primary/40 group relative overflow-hidden min-w-0 motion-reduce:transition-none"
    >
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-gradient-to-r from-transparent via-white/5 to-transparent -translate-x-[100%] group-hover:translate-x-[100%] transition-transform duration-1000 ease-in-out pointer-events-none motion-reduce:hidden"
      />

      <Link
        href={detailHref}
        className="lg:col-span-5 flex items-center gap-4 min-w-0 rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ember-400/50"
      >
        <div className="w-12 h-12 rounded-2xl flex items-center justify-center border border-border shadow-inner shrink-0 bg-ember-500/10">
          <Users className="w-5 h-5 text-ember-700 dark:text-ember-300" strokeWidth={1.5} aria-hidden="true" />
        </div>
        <div className="min-w-0">
          <h3
            title={leadList.name}
            className="font-medium text-foreground tracking-tight truncate group-hover:text-ember-700 dark:group-hover:text-ember-300 transition-colors motion-reduce:transition-none"
          >
            {leadList.name}
          </h3>
          <div className="flex items-center gap-2 mt-1 min-w-0">
            <span className="text-xs text-muted-foreground truncate capitalize">{leadList.source_type}</span>
            <span className="w-1 h-1 rounded-full bg-muted shrink-0" aria-hidden="true" />
            <time
              dateTime={leadList.created_at}
              title={leadList.created_at}
              className="text-xs text-muted-foreground tabular-nums shrink-0"
            >
              {timeAgo(leadList.created_at)}
            </time>
          </div>
        </div>
      </Link>

      <div className="lg:col-span-3 min-w-0">
        <p className="text-sm font-mono text-foreground tabular-nums">{leadList.lead_count.toLocaleString()} leads</p>
        <p className="mt-1 text-[11px] font-mono text-muted-foreground capitalize">duplicates: {leadList.duplicate_option}</p>
      </div>

      <div className="lg:col-span-2 min-w-0">
        <p title={leadList.list_id} className="text-[10px] font-mono text-muted-foreground truncate opacity-80 tabular-nums">
          {leadList.list_id.slice(0, 8)}…
        </p>
      </div>

      <div className="lg:col-span-2 flex items-center justify-end gap-1 min-w-0">
        {confirming ? (
          <span className="flex items-center gap-1">
            <button
              onClick={handleDelete}
              disabled={deleteMutation.isPending}
              aria-label={`Confirm delete ${leadList.name}`}
              className="w-8 h-8 rounded-full flex items-center justify-center bg-red-600 text-white hover:bg-red-700 transition-colors disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-400/60"
            >
              <Check className="w-4 h-4" aria-hidden="true" />
            </button>
            <button
              onClick={() => setConfirming(false)}
              aria-label="Cancel delete"
              className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-muted text-muted-foreground hover:text-foreground transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ember-400/50"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </span>
        ) : canWrite ? (
          <button
            onClick={() => setConfirming(true)}
            aria-label={`Delete ${leadList.name}`}
            title="Delete"
            className="w-8 h-8 rounded-full hidden sm:flex items-center justify-center hover:bg-red-500/10 text-muted-foreground hover:text-red-600 dark:hover:text-red-400 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-400/60"
          >
            <Trash2 className="w-4 h-4" aria-hidden="true" />
          </button>
        ) : (
          <span
            title={`Requires ${minRoleFor("leadLists.write")} role`}
            aria-label="Delete unavailable for your role"
            className="w-8 h-8 rounded-full hidden sm:flex items-center justify-center text-muted-foreground/40 cursor-not-allowed"
          >
            <Trash2 className="w-4 h-4" aria-hidden="true" />
          </span>
        )}
        <Link
          href={detailHref}
          aria-label={`Open ${leadList.name}`}
          title="Open lead list"
          className={cn(
            "w-8 h-8 rounded-full flex items-center justify-center hover:bg-muted text-muted-foreground hover:text-foreground transition-colors",
            "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ember-400/50"
          )}
        >
          <ChevronRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5 motion-reduce:transition-none" aria-hidden="true" />
        </Link>
      </div>
    </motion.div>
  );
});
