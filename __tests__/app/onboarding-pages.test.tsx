import { render, screen, fireEvent, act } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import VerifyEmailPage from "@/app/onboarding/verify-email/page";
import OnboardingFocusPage from "@/app/onboarding/focus/page";
import OnboardingReferralPage from "@/app/onboarding/referral/page";
import OnboardingSettingUpPage from "@/app/onboarding/setting-up/page";
import OnboardingReadyPage from "@/app/onboarding/ready/page";
import { setAccessToken } from "@/lib/auth-token";
import { savePendingVerification } from "@/lib/onboarding-session";
import type { OnboardingStateResponse } from "@/lib/schemas/onboarding";

const push = jest.fn();
const replace = jest.fn();
jest.mock("next/navigation", () => ({
  useRouter: () => ({ push, replace, refresh: jest.fn() }),
  usePathname: () => "/onboarding",
  useSearchParams: () => new URLSearchParams(""),
}));

const mockVerifyMutate = jest.fn();
const mockResendMutate = jest.fn();
const mockSaveFocusMutate = jest.fn();
const mockSaveReferralMutate = jest.fn();
const mockRetryMutate = jest.fn();
const mockCompleteMutate = jest.fn();
const mockUseOnboardingState = jest.fn();
const mockUseOnboardingStatus = jest.fn();

jest.mock("@/services/onboarding", () => ({
  useVerifyOnboardingEmail: () => ({ mutateAsync: mockVerifyMutate, isPending: false }),
  useResendOnboardingOtp: () => ({ mutateAsync: mockResendMutate, isPending: false }),
  useSaveOnboardingFocus: () => ({ mutateAsync: mockSaveFocusMutate, isPending: false }),
  useSaveOnboardingReferral: () => ({ mutateAsync: mockSaveReferralMutate, isPending: false }),
  useRetryProvisioning: () => ({ mutateAsync: mockRetryMutate, isPending: false }),
  useCompleteOnboarding: () => ({ mutateAsync: mockCompleteMutate, isPending: false }),
  useOnboardingState: (...args: unknown[]) => mockUseOnboardingState(...args),
  useOnboardingStatus: (...args: unknown[]) => mockUseOnboardingStatus(...args),
}));

function baseState(
  overrides: Partial<NonNullable<OnboardingStateResponse["onboarding"]>> = {}
): OnboardingStateResponse {
  return {
    user: { id: "u1", first_name: "Sam", email: "sam@acme.com" },
    partner: { id: "p1", name: "Acme", slug: "acme" },
    onboarding: {
      current_step: "focus",
      status: "in_progress",
      agent_focus: null,
      agent_focus_custom: null,
      referral_source: null,
      referral_source_other: null,
      provisioning_steps: [],
      draft_agent_id: null,
      starter_kb_id: null,
      entry_action: null,
      ...overrides,
    },
  };
}

function renderWithQuery(ui: React.ReactElement) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
}

describe("Onboarding screens 04–08", () => {
  beforeEach(() => {
    push.mockClear();
    replace.mockClear();
    mockVerifyMutate.mockReset();
    mockResendMutate.mockReset();
    mockSaveFocusMutate.mockReset();
    mockSaveReferralMutate.mockReset();
    mockRetryMutate.mockReset();
    mockCompleteMutate.mockReset();
    mockUseOnboardingState.mockReset();
    mockUseOnboardingStatus.mockReset();
    window.sessionStorage.clear();
    setAccessToken("valid-jwt");
  });

  afterEach(() => {
    setAccessToken(null);
    jest.useRealTimers();
  });

  it("Screen 04: verifies pasted 6-digit OTP and navigates to focus", async () => {
    savePendingVerification({
      email: "sam@acme.com",
      otpExpiresInSeconds: 300,
      resendCooldownSeconds: 0,
      sentAtMs: Date.now() - 40_000,
    });
    mockVerifyMutate.mockResolvedValue({ access_token: "jwt-2" });

    renderWithQuery(<VerifyEmailPage />);
    expect(screen.getByText("sam@acme.com")).toBeInTheDocument();

    const first = screen.getByLabelText("Digit 1 of 6");
    await act(async () => {
      fireEvent.paste(first, { clipboardData: { getData: () => "481920" } });
    });

    expect(mockVerifyMutate).toHaveBeenCalledWith({ work_email: "sam@acme.com", otp: "481920" });
    expect(push).toHaveBeenCalledWith("/onboarding/focus");
  });

  it("Screen 04: shows fallback link when pending email is missing", () => {
    renderWithQuery(<VerifyEmailPage />);
    expect(screen.getByRole("heading", { name: /start with your email/i })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /back to sign up/i })).toHaveAttribute("href", "/signup");
  });

  it("Screen 05: selects focus card, reveals custom input for something_else, and saves", async () => {
    mockUseOnboardingState.mockReturnValue({ data: baseState({ current_step: "focus" }), isLoading: false, error: null });
    mockSaveFocusMutate.mockResolvedValue({ current_step: "referral" });

    renderWithQuery(<OnboardingFocusPage />);
    expect(screen.getByText("Step 1 of 2")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("radio", { name: /something else/i }));
    const customInput = screen.getByLabelText(/describe what you'd like/i);
    fireEvent.change(customInput, { target: { value: "Coordinate field service dispatch" } });

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: /continue/i }));
    });

    expect(mockSaveFocusMutate).toHaveBeenCalledWith({
      agent_focus: "something_else",
      agent_focus_custom: "Coordinate field service dispatch",
    });
    expect(push).toHaveBeenCalledWith("/onboarding/referral");
  });

  it("Screen 06: allows skipping or submitting a referral pill", async () => {
    mockUseOnboardingState.mockReturnValue({
      data: baseState({ current_step: "referral", agent_focus: "customer_support" }),
      isLoading: false,
      error: null,
    });
    mockSaveReferralMutate.mockResolvedValue({ current_step: "provisioning" });

    renderWithQuery(<OnboardingReferralPage />);
    expect(screen.getByText("Step 2 of 2")).toBeInTheDocument();

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Skip" }));
    });
    expect(mockSaveReferralMutate).toHaveBeenCalledWith({ skip: true });
    expect(push).toHaveBeenCalledWith("/onboarding/setting-up");
  });

  it("Screen 07: renders provisioning steps and auto-transitions on ready", () => {
    jest.useFakeTimers();
    mockUseOnboardingState.mockReturnValue({
      data: baseState({ current_step: "provisioning", status: "provisioning", agent_focus: "customer_support" }),
      isLoading: false,
      error: null,
    });
    mockUseOnboardingStatus.mockReturnValue({
      data: {
        current_step: "ready",
        status: "ready",
        first_name: "Sam",
        workspace_name: "Acme",
        agent_focus: "customer_support",
        provisioning_steps: [
          { key: "workspace", label: "Created your Acme workspace", status: "completed" },
          { key: "focus_tuning", label: "Tuned it for customer support", status: "completed" },
          { key: "draft_agent", label: "Drafting your first agent", status: "completed" },
          { key: "starter_kb", label: "Adding a starter knowledge base", status: "completed" },
        ],
        draft_agent_id: "agt_1",
        starter_kb_id: "kb_1",
        error: null,
      },
      refetch: jest.fn(),
    });

    renderWithQuery(<OnboardingSettingUpPage />);
    expect(screen.getByText("Getting things ready, Sam")).toBeInTheDocument();
    expect(screen.getByText("Created your Acme workspace")).toBeInTheDocument();

    act(() => {
      jest.advanceTimersByTime(950);
    });
    expect(replace).toHaveBeenCalledWith("/onboarding/ready");
  });

  it("Screen 08: completes onboarding and navigates to sanitized redirect_to", async () => {
    mockUseOnboardingState.mockReturnValue({
      data: baseState({
        current_step: "ready",
        status: "ready",
        agent_focus: "customer_support",
        draft_agent_id: "agt_01J",
      }),
      isLoading: false,
      error: null,
    });
    mockCompleteMutate.mockResolvedValue({
      current_step: "completed",
      status: "completed",
      entry_action: "open_draft",
      draft_agent_id: "agt_01J",
      redirect_to: "/agents/agt_01J/setup",
    });

    renderWithQuery(<OnboardingReadyPage />);
    expect(screen.getByText("Recommended")).toBeInTheDocument();

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: /set up your first agent/i }));
    });
    expect(mockCompleteMutate).toHaveBeenCalledWith({ entry_action: "open_draft" });
    expect(push).toHaveBeenCalledWith("/agents/agt_01J/setup");
  });

  it("OnboardingGuard redirects when current_step does not match the route", () => {
    mockUseOnboardingState.mockReturnValue({
      data: baseState({ current_step: "referral" }),
      isLoading: false,
      error: null,
    });

    renderWithQuery(<OnboardingFocusPage />);
    expect(replace).toHaveBeenCalledWith("/onboarding/referral");
  });

  it("OnboardingGuard redirects to / when onboarding is null", () => {
    mockUseOnboardingState.mockReturnValue({
      data: {
        user: { id: "u1", first_name: "Sam", email: "sam@acme.com" },
        partner: { id: "p1", name: "Acme", slug: "acme" },
        onboarding: null,
      },
      isLoading: false,
      error: null,
    });

    renderWithQuery(<OnboardingFocusPage />);
    expect(replace).toHaveBeenCalledWith("/");
  });

  it("OnboardingGuard waits for in-flight refetch before bouncing on stale step mismatch", () => {
    mockUseOnboardingState.mockReturnValue({
      data: baseState({ current_step: "provisioning", status: "provisioning" }),
      isLoading: false,
      isFetching: true,
      error: null,
    });

    renderWithQuery(<OnboardingReadyPage />);
    expect(replace).not.toHaveBeenCalled();
  });

  it("OnboardingGuard probes /onboarding/state with HttpOnly cookie when no in-memory token is held", () => {
    setAccessToken(null);
    mockUseOnboardingState.mockReturnValue({
      data: baseState({ current_step: "focus", status: "in_progress" }),
      isLoading: false,
      error: null,
    });

    renderWithQuery(<OnboardingFocusPage />);
    expect(mockUseOnboardingState).toHaveBeenCalledWith(true);
    expect(screen.getByText("Step 1 of 2")).toBeInTheDocument();
  });
});
