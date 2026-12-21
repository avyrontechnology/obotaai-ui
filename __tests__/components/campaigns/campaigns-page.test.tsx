import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import CampaignsPage from "@/app/campaigns/page";

const base = { agent_id: "a", shards: 1, max_concurrency: 1, from_numbers: [], max_attempts: 3, retry_delay_seconds: 1, retry_max_delay_seconds: 1, window_start: null, window_end: null, created_at: "2026-01-01", eta: null };
const rows = [
  { ...base, campaign_id: "1", name: "Alpha", status: "running", purpose: "service", counts: { pending: 4, answered: 2 } },
  { ...base, campaign_id: "2", name: "Beta", status: "completed", purpose: "promotional", counts: { answered: 5, failed: 1, exhausted: 1 } },
  { ...base, campaign_id: "3", name: "Gamma", status: "stopped", purpose: "service", counts: {} },
  { ...base, campaign_id: "4", name: "Hidden", status: "completed", purpose: "service", counts: { answered: 9 }, archived: true },
];
const archiveAsync = jest.fn().mockResolvedValue({});

jest.mock("@/lib/rbac", () => ({ useCan: () => true, minRoleFor: () => "member" }));
jest.mock("@/components/campaigns/campaign-create-dialog", () => ({ CampaignCreateDialog: () => null }));
jest.mock("@/lib/notify", () => ({ notify: { success: jest.fn(), error: jest.fn() } }));
jest.mock("@/services/platform/campaigns", () => ({
  useCampaigns: () => ({ data: rows, isLoading: false, error: null, refetch: jest.fn() }),
  useArchiveCampaign: () => ({ mutateAsync: archiveAsync, isPending: false }),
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

  it("keeps archived campaigns out of the list and totals, and restores them from the Archived view", async () => {
    render(<CampaignsPage />);
    expect(screen.queryByText("Hidden")).not.toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Campaign summary" })).not.toHaveTextContent("22 recipients");
    fireEvent.click(screen.getByRole("button", { name: "archived" }));
    expect(screen.getByText("Hidden")).toBeInTheDocument();
    expect(screen.queryByText("Alpha")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Restore Hidden" }));
    await waitFor(() => expect(archiveAsync).toHaveBeenCalledWith({ id: "4", archived: false }));
  });

  it("offers Archive only on draft, completed or stopped campaigns", async () => {
    render(<CampaignsPage />);
    expect(screen.queryByRole("button", { name: "Archive Alpha" })).not.toBeInTheDocument(); // running
    fireEvent.click(screen.getByRole("button", { name: "Archive Beta" }));
    await waitFor(() => expect(archiveAsync).toHaveBeenCalledWith({ id: "2", archived: true }));
  });
});
