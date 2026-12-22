import { z } from "zod";

/**
 * Campaigns v2 (backend module `voiceai/modules/campaigns`, spec 0084+). These model the payload INSIDE the
 * `{ok, data}` envelope; `apiClient` unwraps it centrally. Unknown backend fields are tolerated (zod strips).
 */

export const CAMPAIGN_STATUSES = [
  "draft",
  "scheduled",
  "running",
  "paused",
  "blocked_no_funds",
  "completed",
  "stopped",
] as const;
export const campaignStatusSchema = z.enum(CAMPAIGN_STATUSES);
export type CampaignStatus = z.infer<typeof campaignStatusSchema>;

export const RECIPIENT_STATUSES = [
  "pending",
  "leased",
  "dialing",
  "awaiting_outcome",
  "answered",
  "retry_wait",
  "failed",
  "dnc",
  "exhausted",
  "skipped",
] as const;
export const recipientStatusSchema = z.enum(RECIPIENT_STATUSES);
export type RecipientStatus = z.infer<typeof recipientStatusSchema>;

export const CAMPAIGN_PURPOSES = ["promotional", "transactional", "service"] as const;
export type CampaignPurpose = (typeof CAMPAIGN_PURPOSES)[number];

export const campaignSchema = z.object({
  campaign_id: z.string(),
  name: z.string(),
  agent_id: z.string(),
  status: campaignStatusSchema,
  shards: z.number(),
  max_concurrency: z.number(),
  from_numbers: z.array(z.string()).default([]),
  max_attempts: z.number(),
  retry_delay_seconds: z.number(),
  retry_max_delay_seconds: z.number(),
  pacing_ratio: z.number().default(1),
  max_call_seconds: z.number().nullable().default(null),
  daily_call_cap: z.number().nullable().default(null),
  cap_timezone: z.string().default("Asia/Kolkata"),
  daily_calls_today: z.number().nullable().default(null),
  scheduled_at: z.string().nullable().default(null),
  purpose: z.string(),
  window_start: z.string().nullable().default(null),
  window_end: z.string().nullable().default(null),
  created_at: z.string(),
  archived: z.boolean().default(false),
  counts: z.record(z.string(), z.number()).default({}),
  eta: z.object({ dial_hours: z.number(), calendar_days: z.number() }).nullable().default(null),
});
export type Campaign = z.infer<typeof campaignSchema>;
export const campaignListSchema = z.array(campaignSchema);

const hhmm = /^([01]\d|2[0-3]):[0-5]\d$/;

/** Form input. Mirrors the backend `CampaignCreate` bounds so the form rejects what the API would. */
export const createCampaignSchema = z
  .object({
    name: z.string().trim().min(1, "Name is required").max(120),
    agent_id: z.string().min(1, "Choose an agent"),
    from_numbers: z.array(z.string()).max(100).default([]),
    max_concurrency: z.number().int().min(1).max(10_000).default(20),
    max_attempts: z.number().int().min(1).max(10).default(3),
    retry_delay_seconds: z.number().int().min(60).max(86_400).default(1800),
    pacing_ratio: z.number().int().min(1).max(5).default(1),
    max_call_seconds: z.number().int().min(10).max(3600).nullable().default(null),
    daily_call_cap: z.number().int().min(1).max(100_000).nullable().default(null),
    scheduled_at: z.string().nullable().default(null),
    purpose: z.enum(CAMPAIGN_PURPOSES).default("service"),
    window_start: z.string().regex(hhmm, "Use HH:MM").nullable().default(null),
    window_end: z.string().regex(hhmm, "Use HH:MM").nullable().default(null),
  })
  .refine((v) => (v.window_start === null) === (v.window_end === null), {
    message: "Set both window times or neither",
    path: ["window_end"],
  })
  .refine((v) => v.window_start === null || v.window_end === null || v.window_start < v.window_end, {
    message: "Window start must be before its end",
    path: ["window_end"],
  });
export type CreateCampaignInput = z.input<typeof createCampaignSchema>;

export const recipientSchema = z.object({
  recipient_id: z.string(),
  phone_e164: z.string(),
  status: recipientStatusSchema,
  attempt_count: z.number(),
  timezone: z.string().nullable().default(null),
  timezone_source: z.string().default("unknown"),
  skip_reason: z.string().nullable().default(null),
});
export type CampaignRecipient = z.infer<typeof recipientSchema>;
export const recipientListSchema = z.array(recipientSchema);

export const rateSchema = z.object({
  numerator: z.number(),
  denominator: z.number(),
  value: z.number().nullable(),
});
export type Rate = z.infer<typeof rateSchema>;

export const campaignReportSchema = z.object({
  campaign_id: z.string(),
  generated_at: z.string(),
  disposition_version: z.number(),
  recipients: z.object({ total: z.number(), by_status: z.record(z.string(), z.number()) }),
  attempts: z.object({
    total: z.number(),
    by_state: z.record(z.string(), z.number()),
    by_disposition: z.record(z.string(), z.number()),
    by_billing: z.record(z.string(), z.number()),
    settled: z.number(),
    unresolved: z.number(),
  }),
  talk_seconds: z.number(),
  rates: z.object({
    answer_rate: rateSchema,
    answered_short_rate: rateSchema,
    recipient_reach_rate: rateSchema,
  }),
  notes: z.array(z.string()).default([]),
  checks: z.record(z.string(), z.boolean()),
  consistent: z.boolean(),
});
export type CampaignReport = z.infer<typeof campaignReportSchema>;

export const attemptSchema = z.object({
  attempt_id: z.string(),
  state: z.string(),
  disposition: z.string().nullable().default(null),
  started_at: z.string().nullable().default(null),
  outcome_at: z.string().nullable().default(null),
  talk_seconds: z.number().default(0),
  total_seconds: z.number().default(0),
  billing_state: z.string().default("not_applicable"),
  reason: z.string().nullable().default(null),
  hangup_cause: z.string().nullable().default(null),
  recording_url: z.string().nullable().default(null),
});
export type CampaignAttempt = z.infer<typeof attemptSchema>;

export const timelineSchema = z.object({
  recipient: recipientSchema,
  attempts: z.array(attemptSchema),
});
export type RecipientTimeline = z.infer<typeof timelineSchema>;

export const uploadViewSchema = z.object({ upload_id: z.string(), offset: z.number().default(0) });
export const chunkResultSchema = z.object({
  upload_id: z.string(),
  offset: z.number(),
  accepted: z.number(),
  duplicates: z.number(),
  invalid: z.number(),
});
export const uploadCompleteSchema = chunkResultSchema.extend({
  errors: z.array(z.tuple([z.number(), z.string()])).default([]),
});
export type UploadComplete = z.infer<typeof uploadCompleteSchema>;

/** Result of copying saved lead lists into a campaign (engine spec 0091). */
export const leadListImportResultSchema = z.object({
  accepted: z.number(),
  duplicates: z.number(),
  invalid: z.number(),
  errors: z.array(z.tuple([z.number(), z.string()])).default([]),
});
export type LeadListImportResult = z.infer<typeof leadListImportResultSchema>;

export interface LeadListImportInput {
  lead_list_ids: string[];
  /** Explicit consent attestation for leads that carry none; both or neither. */
  consent_source?: string;
  consent_at?: string;
}

export const dncAddResultSchema = z.object({ added: z.number(), already_listed: z.number(), invalid: z.number() });
export const dncRemoveResultSchema = z.object({ removed: z.number() });
export const dncListSchema = z.array(z.string());

/** Lifecycle actions the backend accepts, and which statuses each is legal from (mirrors `action_target`). */
export const CAMPAIGN_ACTIONS = ["start", "pause", "resume", "stop", "schedule", "unschedule"] as const;
export type CampaignAction = (typeof CAMPAIGN_ACTIONS)[number];

const LEGAL_FROM: Record<CampaignAction, readonly CampaignStatus[]> = {
  start: ["draft", "scheduled"],
  pause: ["running", "scheduled"],
  resume: ["paused", "blocked_no_funds"],
  stop: ["draft", "scheduled", "running", "paused", "blocked_no_funds"],
  schedule: ["draft"],
  unschedule: ["scheduled"],
};

export function legalActions(status: CampaignStatus): CampaignAction[] {
  return CAMPAIGN_ACTIONS.filter((action) => LEGAL_FROM[action].includes(status));
}
