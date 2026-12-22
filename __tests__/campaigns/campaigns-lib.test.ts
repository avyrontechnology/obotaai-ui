import { uploadCsvInChunks, type UploadTransport } from "@/lib/campaign-upload";
import {
  campaignReportSchema,
  campaignSchema,
  createCampaignSchema,
  legalActions,
  timelineSchema,
  uploadCompleteSchema,
} from "@/lib/schemas/campaigns";

const base = { name: "Diwali", agent_id: "a1" };

describe("createCampaignSchema", () => {
  it("applies the same defaults and bounds as the backend", () => {
    const ok = createCampaignSchema.parse(base);
    expect(ok).toMatchObject({ max_concurrency: 20, max_attempts: 3, retry_delay_seconds: 1800, purpose: "service" });
    expect(createCampaignSchema.safeParse({ ...base, max_attempts: 11 }).success).toBe(false);
    expect(createCampaignSchema.safeParse({ ...base, retry_delay_seconds: 59 }).success).toBe(false);
    expect(createCampaignSchema.safeParse({ ...base, max_concurrency: 10_001 }).success).toBe(false);
    expect(createCampaignSchema.safeParse({ ...base, purpose: "spam" }).success).toBe(false);
    expect(createCampaignSchema.safeParse({ name: "  ", agent_id: "a" }).success).toBe(false);
    expect(createCampaignSchema.safeParse({ name: "x", agent_id: "" }).success).toBe(false);
  });

  it("requires a forward, paired calling window", () => {
    expect(createCampaignSchema.safeParse({ ...base, window_start: "10:00", window_end: "18:00" }).success).toBe(true);
    expect(createCampaignSchema.safeParse({ ...base, window_start: "10:00" }).success).toBe(false);
    expect(createCampaignSchema.safeParse({ ...base, window_start: "18:00", window_end: "10:00" }).success).toBe(false);
    expect(createCampaignSchema.safeParse({ ...base, window_start: "25:00", window_end: "26:00" }).success).toBe(false);
  });
});

describe("response schemas", () => {
  it("parses a campaign with optional pieces missing", () => {
    const c = campaignSchema.parse({
      campaign_id: "c1", name: "n", agent_id: "a", status: "running", shards: 64, max_concurrency: 20,
      max_attempts: 3, retry_delay_seconds: 1800, retry_max_delay_seconds: 86400, pacing_ratio: 1, max_call_seconds: null, purpose: "service", created_at: "2026-01-01T00:00:00Z",
    });
    expect(c.counts).toEqual({}); expect(c.eta).toBeNull(); expect(c.from_numbers).toEqual([]);
  });

  it("rejects an unknown campaign status instead of rendering garbage", () => {
    expect(() => campaignSchema.parse({ campaign_id: "c", status: "weird" })).toThrow();
  });

  it("keeps rates nullable so an empty denominator is never shown as 0%", () => {
    const r = campaignReportSchema.parse({
      campaign_id: "c", generated_at: "x", disposition_version: 1,
      recipients: { total: 0, by_status: {} },
      attempts: { total: 0, by_state: {}, by_disposition: {}, by_billing: {}, settled: 0, unresolved: 0 },
      talk_seconds: 0,
      rates: {
        answer_rate: { numerator: 0, denominator: 0, value: null },
        answered_short_rate: { numerator: 0, denominator: 0, value: null },
        recipient_reach_rate: { numerator: 0, denominator: 0, value: null },
      },
      checks: { a: true }, consistent: true,
    });
    expect(r.rates.answer_rate.value).toBeNull();
  });

  it("parses timelines and upload completion tuples", () => {
    const t = timelineSchema.parse({
      recipient: { recipient_id: "r", phone_e164: "+91", status: "pending", attempt_count: 0 },
      attempts: [{ attempt_id: "a", state: "answered" }],
    });
    expect(t.attempts[0].talk_seconds).toBe(0);
    const u = uploadCompleteSchema.parse({ upload_id: "u", offset: 9, accepted: 1, duplicates: 0, invalid: 1, errors: [[3, "invalid phone"]] });
    expect(u.errors[0]).toEqual([3, "invalid phone"]);
  });
});

describe("legalActions mirrors the backend transitions", () => {
  it.each([
    ["draft", ["start", "stop", "schedule"]],
    ["scheduled", ["start", "pause", "stop", "unschedule"]],
    ["running", ["pause", "stop"]],
    ["paused", ["resume", "stop"]],
    ["blocked_no_funds", ["resume", "stop"]],
    ["completed", []],
    ["stopped", []],
  ] as const)("%s", (status, expected) => {
    expect(legalActions(status)).toEqual(expected);
  });
});

function readBlob(b: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(r.error);
    r.readAsText(b);
  });
}

function transport(opts: { failFirst?: number; ackOffset?: (o: number, n: number) => number } = {}) {
  const received: { offset: number; text: string }[] = [];
  let failures = opts.failFirst ?? 0;
  const t: UploadTransport<string> = {
    start: async () => ({ upload_id: "u1", offset: 0 }),
    putChunk: async (_id, offset, bytes) => {
      if (failures > 0) { failures -= 1; throw new Error("network"); }
      received.push({ offset, text: await readBlob(bytes) });
      return { offset: opts.ackOffset ? opts.ackOffset(offset, bytes.size) : offset + bytes.size };
    },
    complete: async () => "done",
  };
  return { t, received };
}

describe("uploadCsvInChunks", () => {
  it("sends every byte exactly once, in order, with offsets", async () => {
    const { t, received } = transport();
    const progress: number[] = [];
    await expect(uploadCsvInChunks(new Blob(["phone\n1\n2\n3\n"]), t, { chunkBytes: 5, onProgress: (p) => progress.push(p.sent) })).resolves.toBe("done");
    expect(received.map((r) => r.offset)).toEqual([0, 5, 10]);
    expect(received.map((r) => r.text).join("")).toBe("phone\n1\n2\n3\n");
    expect(progress.at(-1)).toBe(12);
  });

  it("retries a failed chunk at the same offset, then gives up after the limit", async () => {
    const ok = transport({ failFirst: 2 });
    await uploadCsvInChunks(new Blob(["abcdef"]), ok.t, { chunkBytes: 6, retries: 3 });
    expect(ok.received).toEqual([{ offset: 0, text: "abcdef" }]);
    const bad = transport({ failFirst: 9 });
    await expect(uploadCsvInChunks(new Blob(["abcdef"]), bad.t, { chunkBytes: 6, retries: 2 })).rejects.toThrow("network");
  });

  it("trusts a server offset that is ahead (a lost response must not resend data)", async () => {
    const { t, received } = transport({ ackOffset: (_o, _n) => 10 });
    await uploadCsvInChunks(new Blob(["0123456789"]), t, { chunkBytes: 4 });
    expect(received).toHaveLength(1);
  });

  it("rejects empty files and honours cancellation", async () => {
    const { t } = transport();
    await expect(uploadCsvInChunks(new Blob([]), t)).rejects.toThrow("empty");
    const controller = new AbortController();
    controller.abort();
    await expect(uploadCsvInChunks(new Blob(["abc"]), t, { signal: controller.signal })).rejects.toThrow("cancelled");
  });
});

import { parsePhones } from "@/lib/campaign-phones";

describe("parsePhones", () => {
  it("keeps a spaced number whole and splits on newline, comma and semicolon", () => {
    expect(parsePhones("98765 43210, +1 415 555 0123;\n 080-1234 5678\r\n\n")).toEqual([
      "98765 43210",
      "+1 415 555 0123",
      "080-1234 5678",
    ]);
    expect(parsePhones("  \n ")).toEqual([]);
  });
});
