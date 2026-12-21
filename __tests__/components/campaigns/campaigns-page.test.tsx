import { fireEvent, render, screen } from "@testing-library/react";
import CampaignsPage from "@/app/campaigns/page";

const base = { agent_id: "a", shards: 1, max_concurrency: 1, from_numbers: [], max_attempts: 3, retry_delay_seconds: 1, retry_max_delay_seconds: 1, window_start: null, window_end: null, created_at: "2026-01-01", eta: null };
const rows = [
  { ...base, campaign_id: "1", name: "Alpha", status: "running", purpose: "service", counts: { pending: 4, answered: 2 } },
  { ...base, campaign_id: "2", name: "Beta", status: "completed", purpose: "promotional", counts: { answered: 5, failed: 1, exhausted: 1 } },
  { ...base, campaign_id: "3", name: "Gamma", status: "stopped", purpose: "service", counts: {} },
];

jest.mock("@/lib/rbac", () => ({ useCan: () => true, minRoleFor: () => "member" }));
jest.mock("@/components/campaigns/campaign-create-dialog", () => ({ CampaignCreateDialog: () => null }));
jest.mock("@/services/platform/campaigns", () => ({
  useCampaigns: () => ({ data: rows, isLoading: false, error: null, refetch: jest.fn() }),
}));

describe("CampaignsPage summary and filters", () => {
  it("summarises the loaded campaigns", () => {
    render(<CampaignsPage />);
    const summary = screen.getByRole("region", { name: "Campaign summary" });
    expect(summary).toHaveTextContent("13 recipients total");
    expect(summary).toHaveTextContent("7 calls answered");
    expect(summary).toHaveTextContent("4 queued");
  });

  it("filters by status chip and by search", () => {
    render(<CampaignsPage />);
    fireEvent.click(screen.getByRole("button", { name: "completed" }));
    expect(screen.getByText("Beta")).toBeInTheDocument();
    expect(screen.queryByText("Alpha")).not.toBeInTheDocument();
    expect(screen.getByText("1 of 3 shown")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "all" }));
    fireEvent.change(screen.getByPlaceholderText("Search campaigns..."), { target: { value: "gam" } });
    expect(screen.getByText("Gamma")).toBeInTheDocument();
    expect(screen.queryByText("Beta")).not.toBeInTheDocument();
  });
});
