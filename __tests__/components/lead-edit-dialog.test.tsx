import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { LeadEditDialog } from "@/components/lead-lists/lead-edit-dialog";

const addAsync = jest.fn().mockResolvedValue({});
const updateAsync = jest.fn().mockResolvedValue({});

jest.mock("@/lib/notify", () => ({ notify: { success: jest.fn(), error: jest.fn() } }));
jest.mock("@/services/platform/lead-lists", () => ({
  useAddLead: () => ({ mutateAsync: addAsync, isPending: false }),
  useUpdateLead: () => ({ mutateAsync: updateAsync, isPending: false }),
}));

const lead = { lead_id: "lead1", lead_list_id: "l1", phone: "+918889560593", name: "Lead 1", custom_fields: { city: "Delhi", plan: "Premium" } };

beforeEach(() => jest.clearAllMocks());

it("edits a lead: changes a value, adds a new field and removes one", async () => {
  const onClose = jest.fn();
  render(<LeadEditDialog open listId="l1" lead={lead} onClose={onClose} />);
  fireEvent.change(screen.getByLabelText("Field value 1"), { target: { value: "Mumbai" } });
  fireEvent.click(screen.getByRole("button", { name: "Remove field 2" }));
  fireEvent.click(screen.getByRole("button", { name: /Add field/ }));
  fireEvent.change(screen.getByLabelText("Field name 2"), { target: { value: "budget" } });
  fireEvent.change(screen.getByLabelText("Field value 2"), { target: { value: "5000" } });
  fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
  await waitFor(() =>
    expect(updateAsync).toHaveBeenCalledWith({
      leadId: "lead1",
      input: { phone: "+918889560593", name: "Lead 1", custom_fields: { city: "Mumbai", budget: "5000" } },
    })
  );
  expect(onClose).toHaveBeenCalled();
});

it("adds a new lead with a field, and needs a phone", async () => {
  render(<LeadEditDialog open listId="l1" onClose={jest.fn()} />);
  const save = screen.getByRole("button", { name: "Add lead" });
  expect(save).toBeDisabled();
  fireEvent.change(screen.getByPlaceholderText("+91 98765 43210"), { target: { value: " +919876543210 " } });
  fireEvent.click(screen.getByRole("button", { name: /Add field/ }));
  fireEvent.change(screen.getByLabelText("Field name 1"), { target: { value: "city" } });
  fireEvent.change(screen.getByLabelText("Field value 1"), { target: { value: "Pune" } });
  fireEvent.click(screen.getByRole("button", { name: "Add lead" }));
  await waitFor(() =>
    expect(addAsync).toHaveBeenCalledWith({ phone: "+919876543210", name: null, custom_fields: { city: "Pune" } })
  );
});

it("blocks saving when two fields share a name", () => {
  render(<LeadEditDialog open listId="l1" lead={lead} onClose={jest.fn()} />);
  fireEvent.change(screen.getByLabelText("Field name 2"), { target: { value: "city" } });
  expect(screen.getByText(/“city” is used twice/)).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Save changes" })).toBeDisabled();
});
