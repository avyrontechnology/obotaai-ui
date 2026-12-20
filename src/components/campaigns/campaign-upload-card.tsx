"use client";

import { useRef, useState } from "react";
import { FileUp, Loader2 } from "lucide-react";
import { ProgressBar } from "@/components/common/progress-bar";
import { notify } from "@/lib/notify";
import type { UploadComplete } from "@/lib/schemas/campaigns";
import { useUploadRecipients } from "@/services/platform/campaigns";

const HELP =
  "Columns: phone (required). Optional: timezone (e.g. Asia/Kolkata), consent_source, consent_at (ISO date). Any other column becomes a variable for the agent.";

export function CampaignUploadCard({ campaignId, disabled }: { campaignId: string; disabled?: boolean }) {
  const input = useRef<HTMLInputElement>(null);
  const upload = useUploadRecipients(campaignId);
  const [percent, setPercent] = useState(0);
  const [result, setResult] = useState<UploadComplete | null>(null);

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    setResult(null);
    setPercent(0);
    try {
      const done = await upload.mutateAsync({
        file,
        options: { onProgress: ({ sent, total }) => setPercent(Math.round((sent / total) * 100)) },
      });
      setResult(done);
      notify.success(`${done.accepted.toLocaleString()} recipients added`);
    } catch (error) {
      notify.error("Upload failed", error);
    } finally {
      if (input.current) input.current.value = "";
    }
  };

  return (
    <section className="rounded-3xl border border-border bg-card p-5 space-y-3" aria-label="Upload recipients">
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-semibold">Recipients</h2>
        <button
          type="button"
          disabled={disabled || upload.isPending}
          onClick={() => input.current?.click()}
          className="h-10 px-4 rounded-xl border border-border text-sm flex items-center gap-2 disabled:opacity-50"
        >
          {upload.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileUp className="w-4 h-4" />}
          Upload CSV
        </button>
        <input
          ref={input}
          type="file"
          accept=".csv,text/csv"
          className="sr-only"
          aria-label="CSV file"
          onChange={(e) => onFile(e.target.files?.[0])}
        />
      </div>
      <p className="text-xs text-muted-foreground">{HELP}</p>
      {upload.isPending && (
        <div className="flex items-center gap-3">
          <ProgressBar value={percent} />
          <span className="text-xs tabular-nums">{percent}%</span>
        </div>
      )}
      {result && (
        <div role="status" className="text-sm space-y-1">
          <p>
            <strong>{result.accepted.toLocaleString()}</strong> added · {result.duplicates.toLocaleString()} duplicates ·{" "}
            {result.invalid.toLocaleString()} invalid rows
          </p>
          {result.errors.length > 0 && (
            <ul className="text-xs text-muted-foreground list-disc pl-5">
              {result.errors.slice(0, 10).map(([line, why]) => (
                <li key={`${line}-${why}`}>
                  Line {line}: {why}
                </li>
              ))}
              {result.errors.length > 10 && <li>…and {result.errors.length - 10} more</li>}
            </ul>
          )}
        </div>
      )}
    </section>
  );
}
