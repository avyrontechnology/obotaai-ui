import { render, screen, fireEvent } from "@testing-library/react";
import { OrchestrationConfigForm } from "@/components/settings/orchestration-config";

jest.mock("@/services/platform/orchestration", () => ({
  useAgentRoutes: jest.fn(),
  useCreateAgentRoute: jest.fn(),
  useDeleteAgentRoute: jest.fn(),
}));
jest.mock("@/services/api", () => ({
  useAgents: jest.fn(),
}));

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { useAgentRoutes, useCreateAgentRoute, useDeleteAgentRoute } = require("@/services/platform/orchestration") as {
  useAgentRoutes: jest.Mock;
  useCreateAgentRoute: jest.Mock;
  useDeleteAgentRoute: jest.Mock;
};
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { useAgents } = require("@/services/api") as { useAgents: jest.Mock };

const PARENT_ID = "agt-parent";
const CHILD = { agent_id: "agt-child", agent_name: "Billing Bot" };
const OTHER = { agent_id: "agt-other", agent_name: "Sales Bot" };

function baseRoute(overrides: Record<string, unknown> = {}) {
  return {
    route_id: "route_1",
    parent_agent_id: PARENT_ID,
    child_agent_id: CHILD.agent_id,
    routing_description_override: "Handles billing",
    is_active: true,
    priority: 0,
    created_at: "2026-01-01T00:00:00Z",
    ...overrides,
  };
}

describe("OrchestrationConfigForm", () => {
  const createMutateAsync = jest.fn();
  const deleteMutateAsync = jest.fn();

  beforeEach(() => {
    jest.clearAllMocks();
    useAgents.mockReturnValue({ data: [{ agent_id: PARENT_ID, agent_name: "Parent" }, CHILD, OTHER] });
    useCreateAgentRoute.mockReturnValue({ mutateAsync: createMutateAsync, isPending: false });
    useDeleteAgentRoute.mockReturnValue({ mutateAsync: deleteMutateAsync, isPending: false });
  });

  it("shows an empty state with no routes", () => {
    useAgentRoutes.mockReturnValue({ data: [], isLoading: false });
    render(<OrchestrationConfigForm agentId={PARENT_ID} />);
    expect(screen.getByText("No delegation routes yet.")).toBeInTheDocument();
  });

  it("lists a declared route by the child agent's name and description", () => {
    useAgentRoutes.mockReturnValue({ data: [baseRoute()], isLoading: false });
    render(<OrchestrationConfigForm agentId={PARENT_ID} />);
    expect(screen.getByText("Billing Bot")).toBeInTheDocument();
    expect(screen.getByText("Handles billing")).toBeInTheDocument();
  });

  it("excludes the parent agent and already-routed children from the picker", () => {
    useAgentRoutes.mockReturnValue({ data: [baseRoute()], isLoading: false });
    render(<OrchestrationConfigForm agentId={PARENT_ID} />);
    const picker = screen.getByLabelText("Agent to delegate to") as HTMLSelectElement;
    const optionValues = Array.from(picker.options).map((option) => option.value);
    expect(optionValues).not.toContain(PARENT_ID);
    expect(optionValues).not.toContain(CHILD.agent_id);
    expect(optionValues).toContain(OTHER.agent_id);
  });

  it("creates a route for the selected child with the typed description", async () => {
    useAgentRoutes.mockReturnValue({ data: [], isLoading: false });
    createMutateAsync.mockResolvedValue(baseRoute({ child_agent_id: OTHER.agent_id }));
    render(<OrchestrationConfigForm agentId={PARENT_ID} />);

    fireEvent.change(screen.getByLabelText("Agent to delegate to"), { target: { value: OTHER.agent_id } });
    fireEvent.change(screen.getByLabelText("Routing description"), { target: { value: "Handles sales" } });
    fireEvent.click(screen.getByText("Add Route"));

    await screen.findByText("Add Route");
    expect(createMutateAsync).toHaveBeenCalledWith({ childAgentId: OTHER.agent_id, routingDescription: "Handles sales" });
  });

  it("deletes a route when its remove button is clicked", async () => {
    const route = baseRoute();
    useAgentRoutes.mockReturnValue({ data: [route], isLoading: false });
    deleteMutateAsync.mockResolvedValue(route.route_id);
    render(<OrchestrationConfigForm agentId={PARENT_ID} />);

    fireEvent.click(screen.getByLabelText(`Remove route to ${CHILD.agent_name}`));

    expect(deleteMutateAsync).toHaveBeenCalledWith(route.route_id);
    await screen.findByLabelText(`Remove route to ${CHILD.agent_name}`);
  });

  it("renders a loading placeholder while routes are fetching", () => {
    useAgentRoutes.mockReturnValue({ data: undefined, isLoading: true });
    const { container } = render(<OrchestrationConfigForm agentId={PARENT_ID} />);
    expect(container.querySelector(".animate-pulse")).toBeInTheDocument();
  });
});
