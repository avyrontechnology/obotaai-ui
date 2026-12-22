import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { CampaignCreateDialog } from "@/components/campaigns/campaign-create-dialog";

const mutateAsync = jest.fn().mockResolvedValue({ campaign_id: "c1" });
const importAsync = jest.fn().mockResolvedValue({ accepted: 3, duplicates: 1, invalid: 0, errors: [] });

jest.mock("next/navigation", () => ({ useRouter: () => ({ push: jest.fn() }) }));
jest.mock("@/services/api", () => ({
  useAgents: () => ({ data: [{ agent_id: "agt_1", agent_name: "TEST" }] }),
}));
jest.mock("@/services/platform/campaigns", () => ({
  useCreateCampaign: () => ({ mutateAsync, isPending: false }),
  useImportLeadLists: () => ({ mutateAsync: importAsync, isPending: false }),
}));
jest.mock("@/services/platform/lead-lists", () => ({
  useLeadLists: () => ({
    data: [
      { list_id: "l1", name: "Diwali leads", lead_count: 120 },
      { list_id: "l2", name: "Pune customers", lead_count: 40 },
    ],
  }),
}));
jest.mock("@/services/platform/talko-partners", () => ({
  useTalkoPartners: () => ({ data: [{ partner_id: "p", dids: ["917948568679"] }] }),
}));
jest.mock("@/services/platform/phone-numbers", () => ({
  usePhoneNumbers: () => ({
    data: [
      { number_id: "n1", number: "+91 79485 68679" }, // same number as the Talko DID, formatted differently
      { number_id: "n2", number: "914066000000" },
    ],
  }),
}));

function open() {
  render(<CampaignCreateDialog open onClose={jest.fn()} />);
  fireEvent.change(screen.getByLabelText("Name"), { target: { value: "Spring" } });
}

describe("CampaignCreateDialog caller numbers", () => {
  beforeEach(() => {
    mutateAsync.mockClear();
    importAsync.mockClear();
  });

  it("lists each real number once, Talko DIDs and inventory together", () => {
    open();
    expect(screen.getByLabelText("917948568679")).toBeInTheDocument();
    expect(screen.getByLabelText("914066000000")).toBeInTheDocument();
    expect(screen.queryByLabelText("+91 79485 68679")).not.toBeInTheDocument();
  });

  it("sends the ticked numbers plus any typed ones, without duplicates", async () => {
    open();
    fireEvent.click(screen.getByLabelText("917948568679"));
    fireEvent.change(screen.getByLabelText("Other caller numbers"), { target: { value: "917948568679, 919900000000" } });
    fireEvent.click(screen.getByRole("button", { name: "Create campaign" }));
    await waitFor(() => expect(mutateAsync).toHaveBeenCalled());
    expect(mutateAsync.mock.calls[0][0].from_numbers).toEqual(["917948568679", "919900000000"]);
  });

  it("offers saved lead lists and imports the ticked ones after the campaign is created", async () => {
    open();
    expect(screen.getByLabelText(/Diwali leads/)).toBeInTheDocument();
    fireEvent.click(screen.getByLabelText(/Diwali leads/));
    fireEvent.click(screen.getByLabelText(/Pune customers/));
    fireEvent.click(screen.getByRole("button", { name: "Create campaign" }));
    await waitFor(() => expect(importAsync).toHaveBeenCalled());
    expect(importAsync).toHaveBeenCalledWith({ id: "c1", input: { lead_list_ids: ["l1", "l2"] } });
  });

  it("sends an explicit consent attestation only when both fields are filled", async () => {
    open();
    fireEvent.click(screen.getByLabelText(/Diwali leads/));
    fireEvent.change(screen.getByLabelText("Consent source"), { target: { value: "web-form" } });
    fireEvent.click(screen.getByRole("button", { name: "Create campaign" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("both the consent source and the consent date");
    expect(mutateAsync).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText("Consent date"), { target: { value: "2026-05-06" } });
    fireEvent.click(screen.getByRole("button", { name: "Create campaign" }));
    await waitFor(() => expect(importAsync).toHaveBeenCalled());
    expect(importAsync.mock.calls[0][0].input).toMatchObject({
      consent_source: "web-form",
      consent_at: "2026-05-06T00:00:00.000Z",
    });
  });

  it("does not call the import when no list is ticked", async () => {
    open();
    fireEvent.click(screen.getByRole("button", { name: "Create campaign" }));
    await waitFor(() => expect(mutateAsync).toHaveBeenCalled());
    expect(importAsync).not.toHaveBeenCalled();
  });

  it("sends the pacing ratio and the max call duration in seconds", async () => {
    open();
    fireEvent.click(screen.getByRole("button", { name: "3x" }));
    fireEvent.change(screen.getByLabelText(/Max call duration/), { target: { value: "5" } });
    fireEvent.click(screen.getByRole("button", { name: "Create campaign" }));
    await waitFor(() => expect(mutateAsync).toHaveBeenCalled());
    expect(mutateAsync.mock.calls[0][0]).toMatchObject({ pacing_ratio: 3, max_call_seconds: 300 });
  });

  it("defaults to 1x pacing and no call cap, and shows readiness and audience reach", async () => {
    open();
    expect(screen.getByText("0 contacts across 0 lists")).toBeInTheDocument();
    fireEvent.click(screen.getByLabelText(/Diwali leads/));
    expect(screen.getByText("120 contacts across 1 list")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Create campaign" }));
    await waitFor(() => expect(mutateAsync).toHaveBeenCalled());
    expect(mutateAsync.mock.calls[0][0]).toMatchObject({ pacing_ratio: 1, max_call_seconds: null, daily_call_cap: null });
  });

  it("sends the daily call limit when one is typed", async () => {
    open();
    fireEvent.change(screen.getByLabelText(/Daily call limit/), { target: { value: "250" } });
    fireEvent.click(screen.getByRole("button", { name: "Create campaign" }));
    await waitFor(() => expect(mutateAsync).toHaveBeenCalled());
    expect(mutateAsync.mock.calls[0][0]).toMatchObject({ daily_call_cap: 250 });
  });

  it("sends the start time as an ISO instant and refuses one in the past", async () => {
    open();
    fireEvent.change(screen.getByLabelText(/Start at/), { target: { value: "2020-01-01T09:00" } });
    fireEvent.click(screen.getByRole("button", { name: "Create campaign" }));
    expect(await screen.findByText("Choose a start time in the future.")).toBeInTheDocument();
    expect(mutateAsync).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText(/Start at/), { target: { value: "2099-01-01T09:00" } });
    fireEvent.click(screen.getByRole("button", { name: "Create campaign" }));
    await waitFor(() => expect(mutateAsync).toHaveBeenCalled());
    expect(mutateAsync.mock.calls[0][0].scheduled_at).toBe(new Date("2099-01-01T09:00").toISOString());
  });
});
