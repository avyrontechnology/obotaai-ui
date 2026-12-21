import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { TalkoDids } from "@/components/settings/talko-dids";

const assign = jest.fn().mockResolvedValue({});
const unassign = jest.fn().mockResolvedValue({});
const create = jest.fn().mockResolvedValue({ number_id: "num_new" });

let partners: unknown[] = [];
let numbers: unknown[] = [];

jest.mock("@/services/api", () => ({
  useAgents: () => ({ data: [{ agent_id: "agt_1", agent_name: "Support bot" }] }),
}));
jest.mock("@/services/platform/phone-numbers", () => ({
  usePhoneNumbers: () => ({ data: numbers }),
  useCreatePhoneNumber: () => ({ mutateAsync: create }),
  useAssignPhoneNumber: () => ({ mutateAsync: assign }),
  useUnassignPhoneNumber: () => ({ mutateAsync: unassign }),
}));
jest.mock("@/services/platform/talko-partners", () => ({
  useTalkoPartners: () => ({ data: partners, isLoading: false }),
  useRefreshTalkoPartnerDids: () => ({ mutateAsync: jest.fn(), isPending: false }),
}));

const partner = {
  partner_id: "p-1",
  display_name: "Furious Bear",
  vendor_config_id: "vc-1",
  dids: ["917948568679"],
  key_configured: true,
};

beforeEach(() => {
  jest.clearAllMocks();
  partners = [partner];
  numbers = [];
});

describe("TalkoDids", () => {
  it("shows a connect hint when no Talko account is linked", () => {
    partners = [];
    render(<TalkoDids />);
    expect(screen.getByText(/No Talko account is connected yet/)).toBeInTheDocument();
  });

  it("lists the allocated DID as not mapped", () => {
    render(<TalkoDids />);
    expect(screen.getByText("917948568679")).toBeInTheDocument();
    expect(screen.getByLabelText("Agent for 917948568679")).toHaveValue("");
  });

  it("maps a DID that is not in the inventory yet: creates it, then assigns with the Talko owner", async () => {
    render(<TalkoDids />);
    fireEvent.change(screen.getByLabelText("Agent for 917948568679"), { target: { value: "agt_1" } });
    await waitFor(() => expect(assign).toHaveBeenCalled());
    expect(create).toHaveBeenCalledWith({ number: "917948568679", provider: "talko", country: "IN" });
    expect(assign).toHaveBeenCalledWith({
      id: "num_new",
      agent_id: "agt_1",
      talko_partner_id: "p-1",
      talko_vendor_config_id: "vc-1",
    });
  });

  it("reuses an existing inventory row, matching despite formatting", async () => {
    numbers = [{ number_id: "num_1", number: "+91 79485 68679", assigned_agent_id: null }];
    render(<TalkoDids />);
    fireEvent.change(screen.getByLabelText("Agent for 917948568679"), { target: { value: "agt_1" } });
    await waitFor(() => expect(assign).toHaveBeenCalled());
    expect(create).not.toHaveBeenCalled();
    expect(assign.mock.calls[0][0]).toMatchObject({ id: "num_1", agent_id: "agt_1" });
  });

  it("unmaps a mapped DID", async () => {
    numbers = [{ number_id: "num_1", number: "917948568679", assigned_agent_id: "agt_1" }];
    render(<TalkoDids />);
    expect(screen.getAllByText("Support bot").length).toBeGreaterThan(0);
    fireEvent.click(screen.getByLabelText("Unmap 917948568679"));
    await waitFor(() => expect(unassign).toHaveBeenCalledWith("num_1"));
  });

  it("reports a failed update", async () => {
    assign.mockRejectedValueOnce(new Error("boom"));
    render(<TalkoDids />);
    fireEvent.change(screen.getByLabelText("Agent for 917948568679"), { target: { value: "agt_1" } });
    expect(await screen.findByRole("alert")).toHaveTextContent("Could not update 917948568679");
  });
});
