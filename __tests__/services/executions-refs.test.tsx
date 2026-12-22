import { renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import React from "react";
import { useExecutions } from "@/services/platform/executions";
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

const call = (id: string, ref: string | null) => ({
  execution_id: id, agent_id: "a", batch_id: null, direction: "outbound", to_number: null, from_number: null,
  status: "completed", variables: {}, transcript: [], summary: null, extracted_data: {}, latency: null,
  hangup_code: null, external_ref: ref, started_at: "2026-01-01T00:00:00Z", ended_at: null, duration_s: 5,
});

describe("useExecutions attempt-id filter", () => {
  beforeEach(() => jest.clearAllMocks());

  it("sends one repeated external_ref parameter per attempt and keeps the id on each call", async () => {
    mockedApiClient.mockResolvedValue({ executions: [call("e1", "att-1")] });
    const { result } = renderHook(() => useExecutions({ external_refs: ["att-1", "att 2"] }), { wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(mockedApiClient).toHaveBeenCalledTimes(1);
    expect(mockedApiClient).toHaveBeenCalledWith("/executions?external_ref=att-1&external_ref=att+2");
    expect(result.current.data?.[0].external_ref).toBe("att-1");
  });

  it("never asks the server when the list is empty, because no filter would mean every call", async () => {
    const { result } = renderHook(() => useExecutions({ external_refs: [] }), { wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toEqual([]);
    expect(mockedApiClient).not.toHaveBeenCalled();
  });

  it("leaves the plain list request untouched when no attempt ids are given", async () => {
    mockedApiClient.mockResolvedValue({ executions: [] });
    const { result } = renderHook(() => useExecutions({ agent_id: "a1" }), { wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(mockedApiClient).toHaveBeenCalledWith("/executions?agent_id=a1");
  });

  it("asks for at most 50 attempt ids in one request", async () => {
    mockedApiClient.mockResolvedValue({ executions: [] });
    const refs = Array.from({ length: 60 }, (_, i) => `a${i}`);
    const { result } = renderHook(() => useExecutions({ external_refs: refs }), { wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    const url = mockedApiClient.mock.calls[0][0] as string;
    expect(url.split("external_ref=").length - 1).toBe(50);
  });
});
