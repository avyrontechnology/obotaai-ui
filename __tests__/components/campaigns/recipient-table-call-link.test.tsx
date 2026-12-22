import { fireEvent, render, screen } from "@testing-library/react";
import { RecipientTable } from "@/components/campaigns/recipient-table";

const attempt = (id: string, talk: number) => ({
  attempt_id: id, state: "answered", disposition: "answered", talk_seconds: talk, billing_state: "charged",
  started_at: "2026-01-01T00:00:00Z", hangup_cause: null, recording_url: null,
});
const calls: string[] = [];

jest.mock("@/services/platform/campaigns", () => ({
  useCampaignRecipients: () => ({
    data: [{ recipient_id: "r1", phone_e164: "+911", status: "answered", attempt_count: 2 }], isLoading: false, error: null,
  }),
  useRecipientTimeline: () => ({
    data: { recipient: { phone_e164: "+911" }, attempts: [attempt("att-1", 30), attempt("att-2", 0)] }, isLoading: false, error: null,
  }),
}));
jest.mock("@/services/platform/executions", () => ({
  useExecutions: (filters: { external_ref: string }) => {
    calls.push(filters.external_ref);
    return { data: filters.external_ref === "att-1" ? [{ execution_id: "ex 1" }] : [] };
  },
}));

describe("recipient timeline call link", () => {
  it("links only connected attempts that have a saved call, and asks only for those", () => {
    render(<RecipientTable campaignId="c1" />);
    fireEvent.click(screen.getByText("+911"));
    const link = screen.getByRole("link", { name: /view transcript and recording/i });
    expect(link).toHaveAttribute("href", "/calls?execution_id=ex%201");
    expect(screen.getAllByRole("link", { name: /view transcript/i })).toHaveLength(1);
    expect(calls).toEqual(expect.arrayContaining(["att-1"]));
    expect(calls).not.toContain("att-2");
  });
});
