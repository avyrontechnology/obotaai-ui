import { render, screen } from "@testing-library/react";
import CampaignsPage from "@/app/campaigns/page";
import { ApiError } from "@/lib/api-client";
import { RecipientStatusBadge } from "@/components/campaigns/campaign-status-badge";
import { CampaignReportPanel } from "@/components/campaigns/campaign-report-panel";

const useCampaigns = jest.fn();
jest.mock("@/services/platform/campaigns", () => ({
  useCampaigns: () => useCampaigns(),
  useCreateCampaign: () => ({ mutateAsync: jest.fn(), isPending: false }),
  useImportLeadLists: () => ({ mutateAsync: jest.fn(), isPending: false }),
  useArchiveCampaign: () => ({ mutateAsync: jest.fn(), isPending: false }),
}));
jest.mock("@/services/api", () => ({ useAgents: () => ({ data: [] }) }));
jest.mock("@/services/platform/lead-lists", () => ({ useLeadLists: () => ({ data: [] }) }));
jest.mock("@/services/platform/talko-partners", () => ({ useTalkoPartners: () => ({ data: [] }) }));
jest.mock("@/services/platform/phone-numbers", () => ({ usePhoneNumbers: () => ({ data: [] }) }));
jest.mock("@/lib/rbac", () => ({ useCan: () => true }));
jest.mock("next/navigation", () => ({ useRouter: () => ({ push: jest.fn() }) }));

const campaign = {
  campaign_id: "c1", name: "Diwali", agent_id: "a", status: "running", purpose: "service",
  counts: { pending: 5, answered: 3, failed: 1, exhausted: 1 },
};

describe("CampaignsPage", () => {
  it("lists campaigns with progress", () => {
    useCampaigns.mockReturnValue({ data: [campaign], isLoading: false, error: null, refetch: jest.fn() });
    render(<CampaignsPage />);
    expect(screen.getByText("Diwali")).toBeInTheDocument();
    expect(screen.getByText(/10 recipients · 5 finished/)).toBeInTheDocument();
  });

  it("explains a flag-off workspace (404) instead of showing an error", () => {
    useCampaigns.mockReturnValue({ data: undefined, isLoading: false, error: new ApiError("nf", 404), refetch: jest.fn() });
    render(<CampaignsPage />);
    expect(screen.getByText(/not enabled for your workspace/)).toBeInTheDocument();
  });

  it("shows an empty state", () => {
    useCampaigns.mockReturnValue({ data: [], isLoading: false, error: null, refetch: jest.fn() });
    render(<CampaignsPage />);
    expect(screen.getByText("No campaigns yet")).toBeInTheDocument();
  });
});

describe("badges and report", () => {
  it("shows a pending recipient with attempts as Retrying", () => {
    render(<RecipientStatusBadge status="pending" attempts={1} />);
    expect(screen.getByText("Retrying")).toBeInTheDocument();
  });

  it("flags inconsistent totals and renders an empty rate as a dash", () => {
    const empty = { numerator: 0, denominator: 0, value: null };
    render(
      <CampaignReportPanel
        report={{
          campaign_id: "c", generated_at: "x", disposition_version: 1,
          recipients: { total: 0, by_status: {} },
          attempts: { total: 0, by_state: {}, by_disposition: {}, by_billing: {}, settled: 0, unresolved: 0 },
          talk_seconds: 0, rates: { answer_rate: empty, answered_short_rate: empty, recipient_reach_rate: empty },
          notes: [], checks: { x: false }, consistent: false,
        }}
      />
    );
    expect(screen.getByRole("status")).toHaveTextContent("do not add up");
    expect(screen.getAllByText("—").length).toBeGreaterThan(0);
  });
});
