import { didDigits } from "@/lib/did";

describe("didDigits", () => {
  it.each(["+91 79485-68679", "917948568679", "07948568679", "7948568679"])("normalizes %s", (raw) => {
    expect(didDigits(raw)).toBe("917948568679");
  });

  it("leaves non-Indian numbers as bare digits", () => {
    expect(didDigits("+1 (415) 555-0100")).toBe("14155550100");
  });
});
