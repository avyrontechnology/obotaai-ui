import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiClient } from "@/lib/api-client";
import {
  widgetSecretIssuedSchema,
  widgetStatusSchema,
  type WidgetSecretIssued,
  type WidgetStatus,
} from "@/lib/schemas/platform";

/** Embed-widget admin (spec 0038 Phase E): voiceai's `widget` module, same
 *  shape as `inbound.ts`/`lead-lists.ts` — a status read plus independent
 *  mutations, saved to their own endpoints rather than through the agent
 *  config form's global save button. */

export const widgetKeys = {
  status: (agentId: string) => ["widget", "status", agentId] as const,
};

export function useWidgetStatus(agentId: string, enabled = true) {
  return useQuery({
    queryKey: widgetKeys.status(agentId),
    queryFn: async () => {
      const raw = await apiClient<unknown>(`/widget/secrets/${agentId}`);
      return widgetStatusSchema.parse(raw) as WidgetStatus;
    },
    enabled: enabled && agentId.length > 0,
  });
}

function invalidateWidgetStatus(queryClient: ReturnType<typeof useQueryClient>, agentId: string) {
  queryClient.invalidateQueries({ queryKey: widgetKeys.status(agentId) });
}

/** Mints the first secret for this agent (400 if one already exists —
 *  `useRotateWidgetSecret` instead). The plaintext secret and ready-to-paste
 *  snippets are shown exactly once in the response; nothing later ever
 *  re-exposes it (`useWidgetStatus` reports only `enabled`/timestamps). */
export function useIssueWidgetSecret(agentId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      const raw = await apiClient<unknown>(`/widget/secrets/${agentId}`, { method: "POST" });
      return widgetSecretIssuedSchema.parse(raw) as WidgetSecretIssued;
    },
    onSuccess: () => invalidateWidgetStatus(queryClient, agentId),
  });
}

export function useRotateWidgetSecret(agentId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      const raw = await apiClient<unknown>(`/widget/secrets/${agentId}/rotate`, { method: "POST" });
      return widgetSecretIssuedSchema.parse(raw) as WidgetSecretIssued;
    },
    onSuccess: () => invalidateWidgetStatus(queryClient, agentId),
  });
}

export function useRevokeWidgetSecret(agentId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      await apiClient<unknown>(`/widget/secrets/${agentId}`, { method: "DELETE" });
      return agentId;
    },
    onSuccess: () => invalidateWidgetStatus(queryClient, agentId),
  });
}

export type { WidgetSecretIssued, WidgetStatus };
