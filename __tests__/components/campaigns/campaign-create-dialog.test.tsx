import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { CampaignCreateDialog } from "@/components/campaigns/campaign-create-dialog";

const mutateAsync = jest.fn().mockResolvedValue({ campaign_id: "c1" });

jest.mock("next/navigation", () => ({ useRouter: () => ({ push: jest.fn() }) }));
jest.mock("@/services/api", () => ({
  useAgents: () => ({ data: [{ agent_id: "agt_1", agent_name: "TEST" }] }),
}));
jest.mock("@/services/platform/campaigns", () => ({
  useCreateCampaign: () => ({ mutateAsync, isPending: false }),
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
  beforeEach(() => mutateAsync.mockClear());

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
});
