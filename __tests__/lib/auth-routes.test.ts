import {
  isOnboardingPath,
  isPublicAuthPath,
  isPublicWidgetPath,
  sanitizeReturnTo,
} from "@/lib/auth-routes";

describe("auth routes", () => {
  it("treats only the auth pages as public", () => {
    expect(isPublicAuthPath("/login")).toBe(true);
    expect(isPublicAuthPath("/signup")).toBe(true);
    expect(isPublicAuthPath("/accept-invite")).toBe(true);
    expect(isPublicAuthPath("/loginx")).toBe(false);
    expect(isPublicAuthPath("/agents")).toBe(false);
    expect(isPublicAuthPath("/")).toBe(false);
  });

  it("accepts only same-origin, non-auth return paths", () => {
    expect(sanitizeReturnTo("/agents/abc")).toBe("/agents/abc");
    expect(sanitizeReturnTo("/calls?agent=1")).toBe("/calls?agent=1");
    expect(sanitizeReturnTo("//evil.com")).toBeNull();
    expect(sanitizeReturnTo("/\\evil.com")).toBeNull();
    expect(sanitizeReturnTo("https://evil.com")).toBeNull();
    expect(sanitizeReturnTo("/signup")).toBeNull();
    expect(sanitizeReturnTo("/login")).toBeNull();
    expect(sanitizeReturnTo(null)).toBeNull();
  });

  it("treats only the embeddable widget page as the public widget path", () => {
    expect(isPublicWidgetPath("/widget/chat")).toBe(true);
    expect(isPublicWidgetPath("/widget/chat/")).toBe(true);
    expect(isPublicWidgetPath("/widget/chatx")).toBe(false);
    expect(isPublicWidgetPath("/widget")).toBe(false);
    expect(isPublicWidgetPath("/agents")).toBe(false);
  });

  it("matches only onboarding routes for the onboarding shell/proxy check", () => {
    expect(isOnboardingPath("/onboarding")).toBe(true);
    expect(isOnboardingPath("/onboarding/verify-email")).toBe(true);
    expect(isOnboardingPath("/onboarding/focus")).toBe(true);
    expect(isOnboardingPath("/onboardingx")).toBe(false);
    expect(isOnboardingPath("/signup")).toBe(false);
    expect(isOnboardingPath("/")).toBe(false);
  });
});
