"use client";

import { useState } from "react";
import { AlertCircle, Check, Code2, Copy, Loader2, RefreshCw, ShieldOff, X } from "lucide-react";
import { FormSection } from "./form-controls";
import { useIssueWidgetSecret, useRevokeWidgetSecret, useRotateWidgetSecret, useWidgetStatus } from "@/services/platform/widget";
import type { WidgetSecretIssued } from "@/lib/schemas/platform";
import { timeAgo } from "@/lib/format";
import { cn } from "@/lib/utils";

/** Embed-widget admin panel (spec 0038 Phase E). Mirrors `InboundConfigForm`'s
 *  shape: its own endpoint, its own save state, no RHF wiring into the
 *  agent's global config form. The plaintext secret is shown exactly once
 *  right after issue/rotate — this component is the only place it ever
 *  renders; `useWidgetStatus` afterward reports only enabled/timestamps. */

function CopyButton({ value, label }: { value: string; label: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      onClick={() => {
        void navigator.clipboard
          .writeText(value)
          .then(() => {
            setCopied(true);
            window.setTimeout(() => setCopied(false), 2000);
          })
          .catch(() => undefined);
      }}
      aria-label={label}
      title={label}
      className="h-9 w-9 shrink-0 flex items-center justify-center rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white transition-colors"
    >
      {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
    </button>
  );
}

function SnippetBlock({ title, code }: { title: string; code: string }) {
  return (
    <div className="col-span-1 md:col-span-2 space-y-2">
      <span className="text-sm font-medium text-foreground">{title}</span>
      <div className="flex items-start gap-2">
        <pre className="flex-1 min-w-0 overflow-x-auto rounded-xl bg-muted/50 border border-border p-3 text-xs font-mono text-foreground whitespace-pre-wrap break-all">
          {code}
        </pre>
        <CopyButton value={code} label={`Copy ${title}`} />
      </div>
    </div>
  );
}

function FreshSecretReveal({ issued, onDone }: { issued: WidgetSecretIssued; onDone: () => void }) {
  return (
    <FormSection
      title="Your embed is ready"
      description="This secret shows once — copy it (or the snippets below, which already carry it) before closing this panel. It never shows again."
    >
      <div className="col-span-1 md:col-span-2 flex items-center gap-2">
        <code className="flex-1 min-w-0 overflow-x-auto rounded-xl bg-muted/50 border border-border p-3 text-xs font-mono text-foreground">
          {issued.secret}
        </code>
        <CopyButton value={issued.secret} label="Copy widget secret" />
      </div>
      <SnippetBlock title="<iframe> snippet" code={issued.iframe_snippet} />
      <SnippetBlock title="React snippet" code={issued.react_snippet} />
      <div className="col-span-1 md:col-span-2">
        <button
          type="button"
          onClick={onDone}
          className="h-9 px-4 rounded-xl border border-border text-sm text-muted-foreground hover:text-foreground transition-colors"
        >
          Done — I&apos;ve copied it
        </button>
      </div>
    </FormSection>
  );
}

export function EmbedConfigForm({ agentId }: { agentId: string }) {
  const { data: status, isLoading } = useWidgetStatus(agentId);
  const issueSecret = useIssueWidgetSecret(agentId);
  const rotateSecret = useRotateWidgetSecret(agentId);
  const revokeSecret = useRevokeWidgetSecret(agentId);

  const [freshSecret, setFreshSecret] = useState<WidgetSecretIssued | null>(null);
  const [confirmRevoke, setConfirmRevoke] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const busy = issueSecret.isPending || rotateSecret.isPending || revokeSecret.isPending;

  const handleIssue = async () => {
    setActionError(null);
    try {
      setFreshSecret(await issueSecret.mutateAsync());
    } catch {
      setActionError("Could not create the embed secret.");
    }
  };

  const handleRotate = async () => {
    setActionError(null);
    try {
      setFreshSecret(await rotateSecret.mutateAsync());
    } catch {
      setActionError("Could not rotate the embed secret.");
    }
  };

  const handleRevoke = async () => {
    setActionError(null);
    try {
      await revokeSecret.mutateAsync();
      setFreshSecret(null);
      setConfirmRevoke(false);
    } catch {
      setActionError("Could not revoke the embed secret.");
    }
  };

  if (isLoading) {
    return (
      <div className="space-y-4">
        <div className="h-24 rounded-2xl bg-muted/50 animate-pulse" />
      </div>
    );
  }

  return (
    <div className="space-y-10">
      {freshSecret && <FreshSecretReveal issued={freshSecret} onDone={() => setFreshSecret(null)} />}

      <FormSection
        title="Website Chat Widget"
        description="Let visitors on your own site chat with this agent through an embedded widget. The secret authenticates the widget alone — it carries no admin access."
      >
        <div className="col-span-1 md:col-span-2 flex items-center justify-between gap-4 p-4 rounded-xl bg-muted/50 border border-border">
          <div className="flex items-center gap-3">
            <div
              className={cn(
                "w-9 h-9 rounded-xl flex items-center justify-center",
                status?.enabled ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400" : "bg-muted text-muted-foreground",
              )}
            >
              <Code2 className="w-4 h-4" />
            </div>
            <div className="flex flex-col">
              <span className="text-sm font-medium text-foreground">
                {status?.enabled ? "Widget enabled" : "No widget yet"}
              </span>
              <span className="text-xs text-muted-foreground">
                {status?.enabled
                  ? status.rotated_at
                    ? `Secret rotated ${timeAgo(status.rotated_at)}`
                    : status.created_at
                      ? `Issued ${timeAgo(status.created_at)}`
                      : "Active"
                  : "Issue a secret to get an embeddable snippet."}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {!status?.enabled ? (
              <button
                onClick={() => void handleIssue()}
                disabled={busy}
                className="flex items-center gap-2 px-4 h-9 rounded-xl bg-primary text-primary-foreground text-sm font-semibold hover:bg-primary/90 disabled:opacity-50 transition-colors"
              >
                {issueSecret.isPending && <Loader2 className="w-4 h-4 animate-spin" />}
                Create embed
              </button>
            ) : confirmRevoke ? (
              <span className="flex items-center gap-1.5">
                <button
                  onClick={() => void handleRevoke()}
                  disabled={busy}
                  className="h-9 px-3 rounded-lg bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white text-xs font-semibold transition-colors flex items-center gap-1.5"
                >
                  {revokeSecret.isPending && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  Confirm revoke
                </button>
                <button
                  onClick={() => setConfirmRevoke(false)}
                  aria-label="Cancel revoking the widget"
                  className="p-2 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </span>
            ) : (
              <>
                <button
                  onClick={() => void handleRotate()}
                  disabled={busy}
                  className="flex items-center gap-2 px-3 h-9 rounded-xl border border-border text-sm text-foreground hover:bg-muted transition-colors disabled:opacity-50"
                >
                  {rotateSecret.isPending && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <RefreshCw className="w-3.5 h-3.5" /> Rotate
                </button>
                <button
                  onClick={() => setConfirmRevoke(true)}
                  disabled={busy}
                  className="flex items-center gap-2 px-3 h-9 rounded-xl text-sm text-muted-foreground hover:text-red-600 dark:hover:text-red-400 hover:bg-red-500/10 transition-colors disabled:opacity-50"
                >
                  <ShieldOff className="w-3.5 h-3.5" /> Revoke
                </button>
              </>
            )}
          </div>
        </div>
        {actionError && (
          <span className="col-span-1 md:col-span-2 flex items-center gap-1.5 text-sm text-red-700 dark:text-red-400">
            <AlertCircle className="w-4 h-4" /> {actionError}
          </span>
        )}
      </FormSection>
    </div>
  );
}
