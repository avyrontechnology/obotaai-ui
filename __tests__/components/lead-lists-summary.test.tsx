import { fireEvent, render, screen } from "@testing-library/react";
import LeadListsPage from "@/app/lead-lists/page";

const refetch = jest.fn();
const lists = [
  { list_id: "l1", name: "Diwali", source_type: "csv_upload", field_mapping: {}, duplicate_option: "skip", lead_count: 120, sync_mode: "snapshot", last_synced_at: null, created_at: "2026-03-01T10:00:00Z" },
  { list_id: "l2", name: "Pune", source_type: "csv_upload", field_mapping: {}, duplicate_option: "skip", lead_count: 40, sync_mode: "snapshot", last_synced_at: null, created_at: "2026-05-09T10:00:00Z" },
];

jest.mock("@/lib/rbac", () => ({ useCan: () => true, minRoleFor: () => "member" }));
jest.mock("@/components/lead-lists/csv-upload-dialog", () => ({ CsvUploadDialog: () => null }));
jest.mock("@/components/lead-lists/lead-list-row", () => ({ LeadListRow: ({ leadList }: { leadList: { name: string } }) => <div>{leadList.name}</div> }));
jest.mock("@/services/platform/lead-lists", () => ({
  useLeadLists: () => ({ data: lists, isLoading: false, error: null, refetch, isFetching: false }),
}));

it("summarises the lead lists and refreshes on demand", () => {
  render(<LeadListsPage />);
  const summary = screen.getByRole("region", { name: "Lead list summary" });
  expect(summary).toHaveTextContent("2");
  expect(summary).toHaveTextContent("160");
  expect(summary).toHaveTextContent("120 leads in the largest");
  expect(screen.getByText("2 of 2 shown")).toBeInTheDocument();
  fireEvent.change(screen.getByPlaceholderText("Search lead lists..."), { target: { value: "pun" } });
  expect(screen.getByText("1 of 2 shown")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Refresh lead lists" }));
  expect(refetch).toHaveBeenCalled();
});
