import { renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import React from "react";
import {
  orchestrationKeys,
  useAgentRoutes,
  useCreateAgentRoute,
  useDeleteAgentRoute,
} from "@/services/platform/orchestration";
import { apiClient } from "@/lib/api-client";

jest.mock("@/lib/api-client", () => {
  const actual = jest.requireActual("@/lib/api-client");
  return { ...actual, apiClient: jest.fn() };
});

const mockedApiClient = apiClient as jest.Mock;

function wrapper({ children }: { children: React.ReactNode }) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return React.createElement(QueryClientProvider, { client }, children);
}

const ROUTE = {
  route_id: "route_1",
  parent_agent_id: "agt-parent",
  child_agent_id: "agt-child",
  routing_description_override: "Handles billing",
  is_active: true,
  priority: 0,
  created_at: "2026-01-01T00:00:00Z",
};

describe("orchestration admin service (Feature 5)", () => {
  beforeEach(() => jest.clearAllMocks());

  it("exposes stable query keys", () => {
    expect(orchestrationKeys.routes("agt-parent")).toEqual(["orchestration", "routes", "agt-parent"]);
  });

  it("lists the declared routes for an agent", async () => {
    mockedApiClient.mockResolvedValue([ROUTE]);
    const { result } = renderHook(() => useAgentRoutes("agt-parent"), { wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(mockedApiClient).toHaveBeenCalledWith("/agents/agt-parent/routes");
    expect(result.current.data).toEqual([ROUTE]);
  });

  it("stays disabled without an agent id", () => {
    const { result } = renderHook(() => useAgentRoutes(""), { wrapper });
    expect(result.current.fetchStatus).toBe("idle");
    expect(mockedApiClient).not.toHaveBeenCalled();
  });

  it("creates a route with the child id and description", async () => {
    mockedApiClient.mockResolvedValue(ROUTE);
    const { result } = renderHook(() => useCreateAgentRoute("agt-parent"), { wrapper });
    await React.act(async () => {
      await result.current.mutateAsync({ childAgentId: "agt-child", routingDescription: "Handles billing" });
    });
    expect(mockedApiClient).toHaveBeenCalledWith("/agents/agt-parent/routes", {
      method: "POST",
      body: JSON.stringify({ child_agent_id: "agt-child", routing_description: "Handles billing" }),
    });
  });

  it("creates a route with no description as null", async () => {
    mockedApiClient.mockResolvedValue(ROUTE);
    const { result } = renderHook(() => useCreateAgentRoute("agt-parent"), { wrapper });
    await React.act(async () => {
      await result.current.mutateAsync({ childAgentId: "agt-child" });
    });
    expect(mockedApiClient).toHaveBeenCalledWith("/agents/agt-parent/routes", {
      method: "POST",
      body: JSON.stringify({ child_agent_id: "agt-child", routing_description: null }),
    });
  });

  it("deletes a route by id", async () => {
    mockedApiClient.mockResolvedValue({ state: "deleted" });
    const { result } = renderHook(() => useDeleteAgentRoute("agt-parent"), { wrapper });
    await React.act(async () => {
      await result.current.mutateAsync("route_1");
    });
    expect(mockedApiClient).toHaveBeenCalledWith("/agents/agt-parent/routes/route_1", { method: "DELETE" });
  });
});
