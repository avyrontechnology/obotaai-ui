"use client";

import { useMemo, useState } from "react";
import { AlertCircle, GitBranch, Loader2, Plus, Trash2 } from "lucide-react";
import { FormSection } from "./form-controls";
import { useAgents } from "@/services/api";
import { useAgentRoutes, useCreateAgentRoute, useDeleteAgentRoute } from "@/services/platform/orchestration";
import { fieldStyles } from "@/lib/field-styles";
import { cn } from "@/lib/utils";

/** Multi-agent orchestration admin panel (Feature 5). Mirrors
 *  `InboundConfigForm`'s/`EmbedConfigForm`'s shape: its own endpoint, its
 *  own save state, no RHF wiring into the agent's global config form.
 *
 *  A route only ever surfaces the `delegate_to_agent` tool once the backend's
 *  global `ORCHESTRATION_ENABLED` flag is also on — this panel can declare
 *  routes regardless, same as `EmbedConfigForm` can issue a secret before
 *  the widget is otherwise reachable. */

function agentLabel(agent: { agent_id: string; agent_name: string }): string {
  return `${agent.agent_name} · ${agent.agent_id.slice(0, 8)}`;
}

export function OrchestrationConfigForm({ agentId }: { agentId: string }) {
  const { data: routes, isLoading } = useAgentRoutes(agentId);
  const { data: agents } = useAgents();
  const createRoute = useCreateAgentRoute(agentId);
  const deleteRoute = useDeleteAgentRoute(agentId);

  const [childAgentId, setChildAgentId] = useState("");
  const [description, setDescription] = useState("");
  const [createError, setCreateError] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  // Candidates exclude this agent itself (no self-delegation) and any agent
  // that already has an active route from here (no duplicates) — the
  // backend rejects both anyway, this just keeps the picker honest.
  const routedChildIds = useMemo(() => new Set((routes ?? []).map((route) => route.child_agent_id)), [routes]);
  const candidates = (agents ?? []).filter(
    (agent) => agent.agent_id !== agentId && !routedChildIds.has(agent.agent_id)
  );

  const agentNameFor = (id: string) => (agents ?? []).find((agent) => agent.agent_id === id)?.agent_name ?? id;

  const handleCreate = async () => {
    if (!childAgentId) return;
    setCreateError(null);
    try {
      await createRoute.mutateAsync({ childAgentId, routingDescription: description.trim() || undefined });
      setChildAgentId("");
      setDescription("");
    } catch {
      setCreateError("Could not create this route. It may already exist.");
    }
  };

  const handleDelete = async (routeId: string) => {
    setDeletingId(routeId);
    try {
      await deleteRoute.mutateAsync(routeId);
    } finally {
      setDeletingId(null);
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
      <FormSection
        title="Delegation Routes"
        description="Let this agent hand off part of a conversation to another agent and bring the result back. Routed agents can use their own tools, but can never delegate further (two-tier limit)."
      >
        <div className="col-span-1 md:col-span-2 space-y-3">
          {(routes ?? []).length === 0 ? (
            <p className="text-sm text-muted-foreground rounded-2xl border border-dashed border-border p-4 text-center">
              No delegation routes yet.
            </p>
          ) : (
            <ul className="space-y-2">
              {(routes ?? []).map((route) => (
                <li
                  key={route.route_id}
                  className="flex items-center gap-3 rounded-2xl border border-border bg-muted/40 px-4 py-3"
                >
                  <div className="w-9 h-9 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center shrink-0">
                    <GitBranch className="w-4 h-4 text-ember-700 dark:text-ember-300" aria-hidden="true" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-foreground truncate">
                      {agentNameFor(route.child_agent_id)}
                    </p>
                    <p className="text-xs text-muted-foreground truncate">
                      {route.routing_description_override || "No routing description set"}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleDelete(route.route_id)}
                    disabled={deletingId === route.route_id}
                    aria-label={`Remove route to ${agentNameFor(route.child_agent_id)}`}
                    className="h-9 w-9 shrink-0 flex items-center justify-center rounded-xl text-muted-foreground hover:text-red-600 dark:hover:text-red-400 hover:bg-red-500/10 transition-colors disabled:opacity-50"
                  >
                    {deletingId === route.route_id ? (
                      <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                    ) : (
                      <Trash2 className="w-4 h-4" aria-hidden="true" />
                    )}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <label className="flex flex-col gap-2">
          <span className="text-sm font-medium text-foreground">Delegate to</span>
          <select
            value={childAgentId}
            onChange={(event) => setChildAgentId(event.target.value)}
            aria-label="Agent to delegate to"
            className={fieldStyles.field}
          >
            <option value="">Select an agent…</option>
            {candidates.map((agent) => (
              <option key={agent.agent_id} value={agent.agent_id}>
                {agentLabel(agent)}
              </option>
            ))}
          </select>
          {candidates.length === 0 && (
            <p className="text-xs text-muted-foreground">No other agents available to route to.</p>
          )}
        </label>
        <label className="flex flex-col gap-2">
          <span className="text-sm font-medium text-foreground">Routing Description (optional)</span>
          <input
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            placeholder="e.g. Handles billing and refund questions"
            aria-label="Routing description"
            className={fieldStyles.field}
          />
        </label>

        <div className="col-span-1 md:col-span-2 flex items-center gap-3">
          <button
            type="button"
            onClick={() => void handleCreate()}
            disabled={!childAgentId || createRoute.isPending}
            className={cn(
              "flex items-center gap-2 px-5 h-11 rounded-2xl bg-primary text-primary-foreground font-medium text-sm hover:bg-primary/90 disabled:opacity-50 transition-colors duration-200"
            )}
          >
            {createRoute.isPending ? (
              <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
            ) : (
              <Plus className="w-4 h-4" aria-hidden="true" />
            )}
            Add Route
          </button>
          {createError && (
            <span className="flex items-center gap-1.5 text-sm text-red-700 dark:text-red-400">
              <AlertCircle className="w-4 h-4" aria-hidden="true" /> {createError}
            </span>
          )}
        </div>
      </FormSection>
    </div>
  );
}
