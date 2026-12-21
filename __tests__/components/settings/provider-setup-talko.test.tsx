import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { ProviderSetup } from "@/components/settings/provider-setup";
import { KIND_FIELDS } from "@/lib/integrations/catalog";

const partners = jest.fn();
const linkMutate = jest.fn();
jest.mock("@/services/platform/integrations", () => ({
  useIntegrations: () => ({ data: [], isLoading: false }),
  useCreateIntegration: () => ({ mutateAsync: jest.fn(), isPending: false }),
  useUpdateIntegration: () => ({ mutateAsync: jest.fn(), isPending: false }),
}));
jest.mock("@/services/platform/phone-numbers", () => ({ usePhoneNumbers: () => ({ data: [] }) }));
jest.mock("@/services/platform/talko-partners", () => ({
  useTalkoPartners: () => partners(),
  usePreviewTalkoPartner: () => ({ mutateAsync: jest.fn(), isPending: false }),
  useConnectTalkoPartner: () => ({ mutateAsync: jest.fn(), isPending: false }),
  useLinkTalkoPartner: () => ({ mutateAsync: linkMutate, isPending: false }),
}));

describe("Talko on the Numbers page", () => {
  it("is named plainly, with no trunk jargon", () => {
    expect(KIND_FIELDS.talko.label).toBe("Talko");
    expect(KIND_FIELDS.talko.label).not.toMatch(/tata|trunk/i);
  });

  it("opens an API-key-only connect flow, not the generic trunk form", () => {
    partners.mockReturnValue({ data: [] });
    render(<ProviderSetup />);
    fireEvent.click(screen.getByRole("button", { name: "Connect Talko" }));
    expect(screen.getByLabelText("Talko API key")).toBeInTheDocument();
    expect(screen.queryByText(/Trunk URL/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Default caller DID/i)).not.toBeInTheDocument();
  });

  it("shows the linked numbers and offers to add another account once connected", () => {
    partners.mockReturnValue({
      data: [{ partner_id: "p1", display_name: "Furious Bear", dids: ["917948568679", "917965263087"], key_configured: true }],
    });
    render(<ProviderSetup />);
    expect(screen.getByText("2 numbers")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Add another account" })).toBeInTheDocument();
  });

  it("autofill is blocked on the key field so a saved login can't land in it", () => {
    partners.mockReturnValue({ data: [] });
    render(<ProviderSetup />);
    fireEvent.click(screen.getByRole("button", { name: "Connect Talko" }));
    expect(screen.getByLabelText("Talko API key")).toHaveAttribute("autocomplete", "new-password");
  });

  it("links with one click and no key typed, closing on success", async () => {
    partners.mockReturnValue({ data: [] });
    linkMutate.mockResolvedValue({ partner_id: "p1" });
    render(<ProviderSetup />);
    fireEvent.click(screen.getByRole("button", { name: "Connect Talko" }));
    fireEvent.click(screen.getByRole("button", { name: "Link my Talko account" }));
    await waitFor(() => expect(linkMutate).toHaveBeenCalledWith({ display_name: "" }));
    await waitFor(() => expect(screen.queryByLabelText("Talko API key")).not.toBeInTheDocument());
  });

  it("falls back to the manual key when automatic linking fails", async () => {
    partners.mockReturnValue({ data: [] });
    linkMutate.mockRejectedValue(new Error("not enabled"));
    render(<ProviderSetup />);
    fireEvent.click(screen.getByRole("button", { name: "Connect Talko" }));
    fireEvent.click(screen.getByRole("button", { name: "Link my Talko account" }));
    expect(await screen.findByText(/paste a Talko API key below/)).toBeInTheDocument();
    expect(screen.getByLabelText("Talko API key")).toBeInTheDocument();
  });
});
