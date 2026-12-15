import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiClient } from "@/lib/api-client";
import { agentRouteListSchema, agentRouteSchema, type AgentRoute } from "@/lib/schemas/platform";

/** Multi-agent orchestration admin (Feature 5): voiceai's `orchestration`
 *  module, same shape as `widget.ts`/`lead-lists.ts` — a list read plus
 *  independent create/delete mutations, saved to their own endpoints
 *  rather than through the agent config form's global save button. */

export const orchestrationKeys = {
  routes: (agentId: string) => ["orchestration", "routes", agentId] as const,
};

export function useAgentRoutes(agentId: string, enabled = true) {
  return useQuery({
    queryKey: orchestrationKeys.routes(agentId),
    queryFn: async () => {
      const raw = await apiClient<unknown>(`/agents/${agentId}/routes`);
      return agentRouteListSchema.parse(raw);
    },
    enabled: enabled && agentId.length > 0,
  });
}

function invalidateAgentRoutes(queryClient: ReturnType<typeof useQueryClient>, agentId: string) {
  queryClient.invalidateQueries({ queryKey: orchestrationKeys.routes(agentId) });
}

export interface CreateAgentRouteInput {
  childAgentId: string;
  routingDescription?: string;
}

export function useCreateAgentRoute(agentId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ childAgentId, routingDescription }: CreateAgentRouteInput) => {
      const raw = await apiClient<unknown>(`/agents/${agentId}/routes`, {
        method: "POST",
        body: JSON.stringify({
          child_agent_id: childAgentId,
          routing_description: routingDescription || null,
        }),
      });
      return agentRouteSchema.parse(raw) as AgentRoute;
    },
    onSuccess: () => invalidateAgentRoutes(queryClient, agentId),
  });
}

export function useDeleteAgentRoute(agentId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (routeId: string) => {
      await apiClient<unknown>(`/agents/${agentId}/routes/${routeId}`, { method: "DELETE" });
      return routeId;
    },
    onSuccess: () => invalidateAgentRoutes(queryClient, agentId),
  });
}

export type { AgentRoute };
