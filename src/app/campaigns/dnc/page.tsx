"use client";

import { useState } from "react";
import { ArrowLeft, Loader2 } from "lucide-react";
import Link from "next/link";
import { PageHeader } from "@/components/common/page-header";
import { fieldStyles } from "@/lib/field-styles";
import { parsePhones } from "@/lib/campaign-phones";
import { notify } from "@/lib/notify";
import { useCan } from "@/lib/rbac";
import { useDncAdd, useDncList, useDncRemove } from "@/services/platform/campaigns";

export default function DncPage() {
  const canWrite = useCan("campaigns.write");
  const [text, setText] = useState("");
  const { data, isLoading, error } = useDncList();
  const add = useDncAdd();
  const remove = useDncRemove();

  const phones = () => parsePhones(text);

  const submit = async () => {
    const list = phones();
    if (list.length === 0) return;
    if (list.length > 1000) {
      notify.error("Add at most 1000 numbers at a time");
      return;
    }
    try {
      const r = await add.mutateAsync(list);
      notify.success(`${r.added} added`, {
        description: `${r.already_listed} were already listed, ${r.invalid} were not valid numbers.`,
      });
      setText("");
    } catch (e) {
      notify.error("Could not update the list", e);
    }
  };

  return (
    <div className="flex flex-col flex-1 max-w-3xl mx-auto w-full pt-6 md:pt-8 pb-16 px-4 md:px-8 space-y-6">
      <Link href="/campaigns" className="text-sm text-muted-foreground inline-flex items-center gap-1">
        <ArrowLeft className="w-4 h-4" /> All campaigns
      </Link>
      <PageHeader
        title="Do-not-call list"
        description="Numbers here are never dialed by any campaign in your workspace, even ones already running."
      />
      <div className="space-y-3">
          <textarea
            aria-label="Phone numbers"
            className={`${fieldStyles.field} h-28 py-3`}
            placeholder="One per line or comma separated, e.g. 98765 43210"
            value={text}
            disabled={!canWrite}
            onChange={(e) => setText(e.target.value)}
          />
          <button
            type="button"
            onClick={submit}
            disabled={!canWrite || add.isPending || phones().length === 0}
            className="h-11 px-5 rounded-2xl bg-primary text-primary-foreground text-sm font-medium disabled:opacity-50 flex items-center gap-2"
          >
            {add.isPending && <Loader2 className="w-4 h-4 animate-spin" />} Add to list
          </button>
      </div>
      {error ? (
        <p role="alert" className="text-sm text-red-600">Could not load the list.</p>
      ) : isLoading ? (
        <p className="text-sm text-muted-foreground">Loading…</p>
      ) : (data ?? []).length === 0 ? (
        <p className="text-sm text-muted-foreground">The list is empty.</p>
      ) : (
        <ul className="rounded-2xl border border-border divide-y divide-border">
          {(data ?? []).map((phone) => (
            <li key={phone} className="flex items-center justify-between p-3 font-mono text-sm">
              {phone}
              {canWrite && (
                <button
                  type="button"
                  className="text-xs underline"
                  disabled={remove.isPending}
                  onClick={() => remove.mutate([phone], { onError: (e) => notify.error("Could not remove", e) })}
                >
                  Remove
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
