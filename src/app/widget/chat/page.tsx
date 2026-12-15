"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Loader2, SendHorizonal } from "lucide-react";
import { postWidgetChatTurn, type ChatToolEvent } from "@/services/platform/chat";
import { useMounted } from "@/lib/use-mounted";
import { cn } from "@/lib/utils";

/**
 * The embeddable widget chat page (spec 0038 Phase E, Obotaai/Makunai
 * Feature 4 parity). Addressed from a third-party site's `<iframe>`, never
 * directly by a signed-in admin — so it carries no session, no sidebar
 * (see `AppShell`'s `isPublicWidgetPath` check), and authenticates every
 * turn with the `agent`/`secret` pair the admin-issued embed snippet put in
 * the URL *fragment* (`#agent=...&secret=...`), never the query string —
 * fragments never reach a server, not even a third-party resource the
 * embedding page later loads, so the secret never shows up in a `Referer`
 * header or an access log.
 */

interface WidgetTurn {
  id: number;
  role: "user" | "agent" | "system";
  text: string;
}

function readHashParams(): { agentId: string | null; secret: string | null } {
  if (typeof window === "undefined") return { agentId: null, secret: null };
  const params = new URLSearchParams(window.location.hash.replace(/^#/, ""));
  return { agentId: params.get("agent"), secret: params.get("secret") };
}

function toolEventLabel(event: ChatToolEvent): string {
  if (event.type === "tool_call") return `Calling tool ${event.toolId}…`;
  return event.success ? `Tool ${event.toolId} succeeded.` : `Tool ${event.toolId} failed: ${event.summary ?? "unknown error"}`;
}

export default function WidgetChatPage() {
  const mounted = useMounted();
  // Read directly during render (no effect+setState): the hash is static
  // for the life of the embed, and `mounted` already keeps the server and
  // first-client-render pass identical (both see `{ agentId: null, secret:
  // null }`), so there's no hydration mismatch to guard against here.
  const params = useMemo(() => (mounted ? readHashParams() : { agentId: null, secret: null }), [mounted]);
  const [turns, setTurns] = useState<WidgetTurn[]>([]);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [streamingTurnId, setStreamingTurnId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const sessionIdRef = useRef<string | undefined>(undefined);
  const nextIdRef = useRef(0);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight });
  }, [turns]);

  const pushTurn = useCallback((role: WidgetTurn["role"], text: string) => {
    setTurns((prev) => [...prev, { id: nextIdRef.current++, role, text }]);
  }, []);

  const send = useCallback(async () => {
    const message = draft.trim();
    const { agentId, secret } = params;
    if (!message || !agentId || !secret || sending) return;
    setDraft("");
    setError(null);
    pushTurn("user", message);
    setSending(true);
    const agentTurnId = nextIdRef.current++;
    setTurns((prev) => [...prev, { id: agentTurnId, role: "agent", text: "" }]);
    setStreamingTurnId(agentTurnId);
    try {
      const result = await postWidgetChatTurn({
        agentId,
        secret,
        message,
        sessionId: sessionIdRef.current,
        onToken: (replySoFar) => {
          setTurns((prev) => prev.map((turn) => (turn.id === agentTurnId ? { ...turn, text: replySoFar } : turn)));
        },
        onToolEvent: (event) => pushTurn("system", toolEventLabel(event)),
      });
      if (result.sessionId) sessionIdRef.current = result.sessionId;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong — please try again.");
      setTurns((prev) => prev.filter((turn) => turn.id !== agentTurnId));
    } finally {
      setSending(false);
      setStreamingTurnId(null);
    }
  }, [draft, params, pushTurn, sending]);

  if (!mounted) return <div className="min-h-screen bg-background" />;

  if (!params.agentId || !params.secret) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background p-6 text-center">
        <p className="text-sm text-foreground/60">This chat widget is missing its configuration and cannot load.</p>
      </div>
    );
  }

  return (
    <div className="flex h-screen flex-col bg-background text-foreground">
      <div ref={listRef} className="flex-1 space-y-3 overflow-y-auto p-4">
        {turns.length === 0 && <p className="text-sm text-foreground/50">Say hello to get started.</p>}
        {turns.map((turn) => (
          <div
            key={turn.id}
            className={cn(
              "max-w-[85%] rounded-2xl px-3.5 py-2 text-sm leading-relaxed",
              turn.role === "user" && "ml-auto bg-ember-500 text-white",
              turn.role === "agent" && "mr-auto bg-ember-100 text-foreground dark:bg-white/10",
              turn.role === "system" && "mx-auto max-w-full bg-transparent text-center text-xs italic text-foreground/50",
            )}
          >
            {turn.text.length === 0 && turn.id === streamingTurnId ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              turn.text
            )}
          </div>
        ))}
      </div>
      {error && <p className="px-4 pb-1 text-xs text-ember-600">{error}</p>}
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void send();
        }}
        className="flex items-center gap-2 border-t border-foreground/10 p-3"
      >
        <input
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          placeholder="Type a message…"
          disabled={sending}
          className="h-10 flex-1 rounded-full border border-foreground/10 bg-transparent px-4 text-sm outline-none focus:border-ember-400 disabled:opacity-60"
        />
        <button
          type="submit"
          disabled={sending || draft.trim().length === 0}
          aria-label="Send"
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-ember-500 text-white disabled:opacity-40"
        >
          <SendHorizonal className="h-4 w-4" />
        </button>
      </form>
    </div>
  );
}
