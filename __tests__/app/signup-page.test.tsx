import { render, screen, fireEvent, act } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import SignupPage from "@/app/signup/page";
import { ApiError } from "@/lib/api-client";

const push = jest.fn();
let currentSearch = "";
jest.mock("next/navigation", () => ({
  useRouter: () => ({ push, refresh: jest.fn() }),
  usePathname: () => "/signup",
  useSearchParams: () => new URLSearchParams(currentSearch),
}));

const legacyMutateAsync = jest.fn();
jest.mock("@/services/auth", () => ({
  useSignup: () => ({ mutateAsync: legacyMutateAsync, isPending: false }),
}));

const onboardingMutateAsync = jest.fn();
jest.mock("@/services/onboarding", () => ({
  useOnboardingSignup: () => ({ mutateAsync: onboardingMutateAsync, isPending: false }),
}));

function renderPage() {
  const queryClient = new QueryClient();
  return render(
    <QueryClientProvider client={queryClient}>
      <SignupPage />
    </QueryClientProvider>
  );
}

describe("Signup page — default passwordless onboarding (Screen 03)", () => {
  beforeEach(() => {
    currentSearch = "";
    push.mockClear();
    onboardingMutateAsync.mockReset();
  });

  it("renders the Figma sign-up screen with static Google button and navigates to verify-email", async () => {
    onboardingMutateAsync.mockResolvedValue({
      email: "sam@acme.com",
      otp_expires_in_seconds: 300,
      resend_cooldown_seconds: 30,
      current_step: "verify_email",
    });

    renderPage();
    expect(screen.getByRole("heading", { name: "Create your account" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /continue with google/i })).toBeInTheDocument();

    await act(async () => {
      fireEvent.change(screen.getByLabelText("First name"), { target: { value: "Sam" } });
      fireEvent.change(screen.getByLabelText("Work email"), { target: { value: "sam@acme.com" } });
      fireEvent.click(screen.getByRole("button", { name: "Continue" }));
    });

    expect(onboardingMutateAsync).toHaveBeenCalledWith({
      first_name: "Sam",
      work_email: "sam@acme.com",
    });
    expect(push).toHaveBeenCalledWith("/onboarding/verify-email");
  });

  it("shows coming-soon notice when clicking the static Google button", async () => {
    renderPage();
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: /continue with google/i }));
    });
    expect(screen.getByText(/google sign-in is coming soon/i)).toBeInTheDocument();
  });

  it("offers login link on 409 existing account error", async () => {
    onboardingMutateAsync.mockRejectedValue(
      new ApiError("Account already exists. Please log in.", 409)
    );
    renderPage();

    await act(async () => {
      fireEvent.change(screen.getByLabelText("First name"), { target: { value: "Sam" } });
      fireEvent.change(screen.getByLabelText("Work email"), { target: { value: "sam@acme.com" } });
      fireEvent.click(screen.getByRole("button", { name: "Continue" }));
    });

    expect(await screen.findByText(/account already exists/i)).toBeInTheDocument();
    const loginLinks = screen.getAllByRole("link", { name: "Log in" });
    expect(loginLinks.length).toBeGreaterThanOrEqual(2);
    for (const link of loginLinks) {
      expect(link).toHaveAttribute("href", "/login");
    }
  });
});

describe("Signup page — legacy owner setup (?type=password)", () => {
  beforeEach(() => {
    currentSearch = "type=password";
    push.mockClear();
    legacyMutateAsync.mockReset();
    (globalThis as unknown as { fetch: unknown }).fetch = jest.fn().mockRejectedValue(new Error("no backend"));
  });

  afterEach(() => {
    delete (globalThis as unknown as { fetch?: unknown }).fetch;
  });

  async function fillValidLegacy() {
    await act(async () => {
      fireEvent.change(screen.getByLabelText("WORK EMAIL"), { target: { value: "owner@company.com" } });
      fireEvent.change(screen.getByLabelText("PASSWORD"), { target: { value: "s3cure-pass" } });
      fireEvent.change(screen.getByLabelText("CONFIRM PASSWORD"), { target: { value: "s3cure-pass" } });
    });
  }

  it("submits email/name/password without the confirm field and redirects", async () => {
    legacyMutateAsync.mockResolvedValue({ user_id: "usr_1" });
    renderPage();
    await fillValidLegacy();
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: /create owner account/i }));
    });
    expect(legacyMutateAsync).toHaveBeenCalledWith(
      expect.objectContaining({ email: "owner@company.com", password: "s3cure-pass" })
    );
    expect(push).toHaveBeenCalledWith("/");
  });

  it("points to sign-in when the workspace is already set up", async () => {
    legacyMutateAsync.mockRejectedValue(new ApiError("Signup is closed — ask an admin for an invite", 403));
    renderPage();
    await fillValidLegacy();
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: /create owner account/i }));
    });
    expect(await screen.findByText("This workspace already has an owner.")).toBeInTheDocument();
    const signInLinks = screen.getAllByRole("link", { name: "Sign in" });
    expect(signInLinks.length).toBeGreaterThanOrEqual(1);
    for (const link of signInLinks) {
      expect(link).toHaveAttribute("href", "/login");
    }
  });
});
