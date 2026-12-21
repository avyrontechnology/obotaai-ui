import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { Suspense } from "react";
import CampaignDetailPage from "@/app/campaigns/[id]/page";

const push = jest.fn();
const retryAsync = jest.fn().mockResolvedValue({ campaign_id: "new1" });
const deleteAsync = jest.fn().mockResolvedValue("c1");
let current: Record<string, unknown>;

jest.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));
jest.mock("@/lib/rbac", () => ({ useCan: () => true }));
jest.mock("@/lib/notify", () => ({ notify: { success: jest.fn(), error: jest.fn() } }));
jest.mock("@/components/campaigns/campaign-report-panel", () => ({ CampaignReportPanel: () => null }));
jest.mock("@/components/campaigns/campaign-upload-card", () => ({ CampaignUploadCard: () => null }));
jest.mock("@/components/campaigns/recipient-table", () => ({ RecipientTable: () => null }));
jest.mock("@/services/platform/campaigns", () => ({
  useCampaign: () => ({ data: current, isLoading: false, error: null, refetch: jest.fn() }),
  useCampaignReport: () => ({ data: undefined }),
  useCampaignAction: () => ({ mutateAsync: jest.fn(), isPending: false }),
  useRetryFailedCampaign: () => ({ mutateAsync: retryAsync, isPending: false }),
  useDeleteCampaign: () => ({ mutateAsync: deleteAsync, isPending: false }),
}));

const base = { campaign_id: "c1", name: "Diwali", max_attempts: 3, max_concurrency: 2, eta: null };
// A stable, already-resolved promise: `use(params)` suspends forever on a new promise per render.
const params = Object.assign(Promise.resolve({ id: "c1" }), { status: "fulfilled", value: { id: "c1" } });
const open = async () => {
  render(
    <Suspense fallback={null}>
      <CampaignDetailPage params={params} />
    </Suspense>
  );
  await screen.findByText("Diwali");
};

beforeEach(() => jest.clearAllMocks());

it("offers Retry failed and Delete on a completed campaign with failures", async () => {
  current = { ...base, status: "completed", counts: { answered: 3, failed: 1, exhausted: 1 } };
  await open();
  fireEvent.click(screen.getByRole("button", { name: /Retry failed \(2\)/ }));
  await waitFor(() => expect(push).toHaveBeenCalledWith("/campaigns/new1"));
  expect(retryAsync).toHaveBeenCalledWith("c1");
  jest.spyOn(window, "confirm").mockReturnValue(true);
  fireEvent.click(screen.getByRole("button", { name: "Delete" }));
  await waitFor(() => expect(push).toHaveBeenCalledWith("/campaigns"));
  expect(deleteAsync).toHaveBeenCalledWith("c1");
});

it("hides both on a running campaign and hides retry when nothing failed", async () => {
  current = { ...base, status: "running", counts: { failed: 2 } };
  await open();
  expect(screen.queryByRole("button", { name: /Retry failed/ })).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Delete" })).not.toBeInTheDocument();
});

it("does not delete when the confirmation is declined", async () => {
  current = { ...base, status: "stopped", counts: { answered: 1 } };
  await open();
  expect(screen.queryByRole("button", { name: /Retry failed/ })).not.toBeInTheDocument();
  jest.spyOn(window, "confirm").mockReturnValue(false);
  fireEvent.click(screen.getByRole("button", { name: "Delete" }));
  expect(deleteAsync).not.toHaveBeenCalled();
});
