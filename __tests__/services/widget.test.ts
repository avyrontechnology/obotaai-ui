import { renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import React from "react";
import {
  useIssueWidgetSecret,
  useRevokeWidgetSecret,
  useRotateWidgetSecret,
  useWidgetStatus,
  widgetKeys,
} from "@/services/platform/widget";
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

const ISSUED = {
  agent_id: "a1",
  secret: "wgt_live_abc",
  iframe_snippet: "<iframe ...></iframe>",
  react_snippet: "<WidgetChat ... />",
};

describe("widget admin service (spec 0038 Phase E)", () => {
  beforeEach(() => jest.clearAllMocks());

  it("exposes stable query keys", () => {
    expect(widgetKeys.status("a1")).toEqual(["widget", "status", "a1"]);
  });

  it("reports disabled when no secret has been issued", async () => {
    mockedApiClient.mockResolvedValue({ agent_id: "a1", enabled: false, rotated_at: null, created_at: null });
    const { result } = renderHook(() => useWidgetStatus("a1"), { wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(mockedApiClient).toHaveBeenCalledWith("/widget/secrets/a1");
    expect(result.current.data?.enabled).toBe(false);
  });

  it("stays disabled without an agent id", () => {
    const { result } = renderHook(() => useWidgetStatus(""), { wrapper });
    expect(result.current.fetchStatus).toBe("idle");
    expect(mockedApiClient).not.toHaveBeenCalled();
  });

  it("issues a secret and invalidates status", async () => {
    mockedApiClient.mockResolvedValue(ISSUED);
    const { result } = renderHook(() => useIssueWidgetSecret("a1"), { wrapper });
    let issued: typeof ISSUED | undefined;
    await React.act(async () => {
      issued = await result.current.mutateAsync();
    });
    expect(mockedApiClient).toHaveBeenCalledWith("/widget/secrets/a1", { method: "POST" });
    expect(issued).toEqual(ISSUED);
  });

  it("rotates a secret against the /rotate endpoint", async () => {
    mockedApiClient.mockResolvedValue({ ...ISSUED, secret: "wgt_live_def" });
    const { result } = renderHook(() => useRotateWidgetSecret("a1"), { wrapper });
    await React.act(async () => {
      await result.current.mutateAsync();
    });
    expect(mockedApiClient).toHaveBeenCalledWith("/widget/secrets/a1/rotate", { method: "POST" });
  });

  it("revokes a secret with DELETE", async () => {
    mockedApiClient.mockResolvedValue({ agent_id: "a1", revoked: true });
    const { result } = renderHook(() => useRevokeWidgetSecret("a1"), { wrapper });
    await React.act(async () => {
      await result.current.mutateAsync();
    });
    expect(mockedApiClient).toHaveBeenCalledWith("/widget/secrets/a1", { method: "DELETE" });
  });
});
