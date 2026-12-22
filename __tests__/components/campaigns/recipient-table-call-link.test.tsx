import { fireEvent, render, screen } from "@testing-library/react";
import { RecipientTable } from "@/components/campaigns/recipient-table";

const attempt = (id: string, talk: number) => ({
  attempt_id: id, state: "answered", disposition: "answered", talk_seconds: talk, billing_state: "charged",
  started_at: "2026-01-01T00:00:00Z", hangup_cause: null, recording_url: null,
});
const asked: Array<string[] | undefined> = [];

jest.mock("@/services/platform/campaigns", () => ({
  useCampaignRecipients: () => ({
    data: [{ recipient_id: "r1", phone_e164: "+911", status: "answered", attempt_count: 3 }], isLoading: false, error: null,
  }),
  useRecipientTimeline: () => ({
    data: {
      recipient: { phone_e164: "+911" },
      attempts: [attempt("att-1", 30), attempt("att-2", 0), attempt("att-3", 12)],
    },
    isLoading: false,
    error: null,
  }),
}));
jest.mock("@/services/platform/executions", () => ({
  useExecutions: (filters: { external_refs?: string[] }) => {
    asked.push(filters.external_refs);
    // att-1 has a saved call; att-3 connected but has none yet; att-2 never connected.
    return { data: [{ execution_id: "ex 1", external_ref: "att-1" }, { execution_id: "stray", external_ref: null }] };
  },
}));

describe("recipient timeline call link", () => {
  beforeEach(() => { asked.length = 0; });

  it("asks once for the connected attempts and links only those that have a saved call", () => {
    render(<RecipientTable campaignId="c1" />);
    fireEvent.click(screen.getByText("+911"));
    const links = screen.getAllByRole("link", { name: /view transcript and recording/i });
    expect(links).toHaveLength(1);
    expect(links[0]).toHaveAttribute("href", "/calls?execution_id=ex%201");
    const timelineAsk = asked.filter((refs) => refs && refs.length > 0);
    expect(new Set(timelineAsk.map((refs) => (refs ?? []).join(",")))).toEqual(new Set(["att-1,att-3"]));
  });
});
