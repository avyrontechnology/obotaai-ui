import { attemptSequence, attemptSummary, audienceReach, effectiveDialing, launchReadiness } from "@/lib/campaign-plan";

describe("campaign plan helpers", () => {
  it("flags what is missing before launch", () => {
    const items = launchReadiness({ name: " ", agentId: "a", audienceContacts: 0, hasListsPicked: false });
    expect(items.filter((i) => !i.ok).map((i) => i.key)).toEqual(["name", "audience"]);
    expect(launchReadiness({ name: "x", agentId: "a", audienceContacts: 5, hasListsPicked: true }).every((i) => i.ok)).toBe(true);
  });

  it("describes the retry sequence and its minimum span", () => {
    expect(attemptSequence(3, 30).map((s) => `${s.label}${s.gap ?? ""}`)).toEqual(["First call", "Retry 1+30 min", "Retry 2+30 min"]);
    expect(attemptSummary(3, 30)).toBe("Up to 3 attempts over at least 1 h");
    expect(attemptSummary(1, 30)).toBe("1 attempt, no retries");
    expect(attemptSequence(2, 120)[1].gap).toBe("+2 h");
  });

  it("sums the audience of the picked lists only", () => {
    const lists = [
      { list_id: "a", lead_count: 10 },
      { list_id: "b", lead_count: 5 },
    ];
    expect(audienceReach(lists, ["b"])).toEqual({ contacts: 5, lists: 1 });
    expect(audienceReach(lists, [])).toEqual({ contacts: 0, lists: 0 });
  });

  it("multiplies concurrency by pacing and never goes below 1x", () => {
    expect(effectiveDialing(20, 3)).toBe(60);
    expect(effectiveDialing(20, 0)).toBe(20);
  });
});
