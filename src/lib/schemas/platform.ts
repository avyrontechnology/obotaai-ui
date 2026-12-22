import { z } from "zod";

/** Zod mirror of voiceai/voiceai/platform/models.py. Keep in sync. */

export const executionStatusSchema = z.enum([
  "queued",
  "ringing",
  "in_progress",
  "completed",
  "failed",
  "no-answer",
  "busy",
  "canceled",
]);

export const batchStatusSchema = z.enum([
  "draft",
  "scheduled",
  "running",
  "paused",
  "completed",
  "stopped",
]);

export const phoneNumberProviderSchema = z.enum(["twilio", "plivo", "exotel", "vobiz", "talko", "simulated"]);

/** Recording state mirror (voiceai/modules/voice/models.py::RecordingStatus).
 *  Teardown always reports recording_url + recording_status + recording_reason;
 *  pre-recording records predate the fields so all three stay optional+nullable. */
export const recordingStatusSchema = z.enum(["recorded", "disabled", "failed", "pending_upload"]);

/** Inbound screening verdict mirror (backend spec 0047, Decision 5):
 *  `inbound_screening {decision, reason}` lands on the call record when the
 *  screening pipeline runs; pre-0047 records predate the field so it stays
 *  optional+nullable. PROVISIONAL: the backend slice has not landed — the
 *  shape below follows the spec contract, and mismatches fall back to
 *  undefined (via .catch) so the record still parses and the drawer hides
 *  the screening section instead of failing the whole call view. */
export const inboundScreeningDecisionSchema = z.enum(["blocked", "spam", "passed"]);

export const inboundScreeningSchema = z.object({
  decision: inboundScreeningDecisionSchema,
  reason: z.string().nullable().optional(),
});

/** Registry kinds (spec 0029): function + webhook are tenant-authorable;
 *  internal rows are system-curated and read-only. */
export const toolKindSchema = z.enum(["function", "webhook", "internal"]);

export const transcriptTurnSchema = z.object({
  role: z.enum(["agent", "user"]),
  text: z.string(),
  ts: z.number(),
  latency_ms: z.number().nullable(),
});

export const latencyBreakdownSchema = z.object({
  transcriber_ms: z.number(),
  llm_ms: z.number(),
  synthesizer_ms: z.number(),
  e2e_ms: z.number(),
});

export const executionSchema = z.object({
  execution_id: z.string(),
  agent_id: z.string(),
  batch_id: z.string().nullable(),
  direction: z.enum(["outbound", "inbound"]),
  to_number: z.string().nullable(),
  from_number: z.string().nullable(),
  status: executionStatusSchema,
  variables: z.record(z.string(), z.unknown()),
  transcript: z.array(transcriptTurnSchema),
  summary: z.string().nullable(),
  extracted_data: z.record(z.string(), z.unknown()),
  latency: latencyBreakdownSchema.nullable(),
  hangup_code: z.string().nullable(),
  /** The campaign attempt id this call was placed for, when it was. */
  external_ref: z.string().nullable().optional(),
  started_at: z.string(),
  ended_at: z.string().nullable(),
  duration_s: z.number(),
  recording_status: recordingStatusSchema.nullable().optional(),
  recording_reason: z.string().nullable().optional(),
  recording_url: z.string().nullable().optional(),
  inbound_screening: inboundScreeningSchema.nullable().optional().catch(undefined),
});

export const executionListSchema = z.object({ executions: z.array(executionSchema) });

export const executionStatsSchema = z.object({
  total: z.number(),
  by_status: z.record(z.string(), z.number()),
  avg_e2e_ms: z.number().nullable(),
  total_duration_s: z.number(),
  completed_rate: z.number(),
});

export const simulateCallSchema = z.object({
  agent_id: z.string().min(1),
  to_number: z.string().min(1),
  from_number: z.string().optional(),
  variables: z.record(z.string(), z.unknown()).default({}),
  batch_id: z.string().optional(),
  delay_scale: z.number().min(0).default(0.5),
});

export const placeCallSchema = z.object({
  agent_id: z.string().min(1),
  to_number: z.string().min(1),
  from_number: z.string().optional(),
  variables: z.record(z.string(), z.unknown()).default({}),
  provider: z.enum(["simulated", "talko"]).default("simulated"),
  talko_api_key: z.string().optional(),
  partner_id: z.string().optional(),
  delay_scale: z.number().min(0).default(0.5),
});

export const batchEntrySchema = z.object({
  to_number: z.string().min(1),
  variables: z.record(z.string(), z.unknown()).default({}),
});

/** Response of `POST /calls/place`: a PlacedCall row, NOT a full Execution
 *  (no transcript/summary/latency/timings — outcome lives in the CDR/run).
 *  Parsing it as `executionSchema` turns every placed call into a 10-field
 *  Zod error; the dialog only needs `execution_id` to route to the call page. */
export const placedCallSchema = z.object({
  execution_id: z.string(),
  agent_id: z.string(),
  to_number: z.string(),
  from_number: z.string().nullable().optional(),
  status: z.string(),
  provider: z.string().optional(),
  variables: z.record(z.string(), z.unknown()).default({}),
});
export type PlacedCall = z.infer<typeof placedCallSchema>;

export const batchStatsSchema = z.object({
  total: z.number(),
  queued: z.number(),
  completed: z.number(),
  failed: z.number(),
});

export const batchSchema = z.object({
  batch_id: z.string(),
  agent_id: z.string(),
  name: z.string(),
  status: batchStatusSchema,
  entries: z.array(batchEntrySchema),
  lead_list_ids: z.array(z.string()).nullable().optional(),
  stats: batchStatsSchema,
  schedule_at: z.string().nullable(),
  calling_hours: z.object({ start: z.string(), end: z.string() }).nullable().optional(),
  created_at: z.string(),
  started_at: z.string().nullable(),
  ended_at: z.string().nullable(),
});

export const batchListSchema = z.object({ batches: z.array(batchSchema) });

export const createBatchSchema = z
  .object({
    agent_id: z.string().min(1),
    name: z.string().min(1),
    // Manual entries, lead_list_ids, or both — backend rejects the request
    // only if the two together still resolve to zero entries (same rule
    // enforced below, mirroring CreateBatchRequest's model_validator).
    entries: z.array(batchEntrySchema).default([]),
    lead_list_ids: z.array(z.string()).optional(),
    schedule_at: z.string().optional(),
    calling_hours: z
      .object({ start: z.string().regex(/^\d{2}:\d{2}$/), end: z.string().regex(/^\d{2}:\d{2}$/) })
      .optional(),
    delay_scale: z.number().min(0).default(0.5),
    provider: z.enum(["simulated", "talko"]).default("simulated"),
    from_number: z.string().optional(),
    talko_api_key: z.string().optional(),
    partner_id: z.string().optional(),
  })
  .refine((input) => input.entries.length > 0 || (input.lead_list_ids?.length ?? 0) > 0, {
    message: "entries or lead_list_ids is required",
    path: ["entries"],
  });

/** Zod mirror of voiceai/voiceai/modules/lead_lists/schemas.py (LeadListView/CampaignLeadView). */
export const leadListSchema = z.object({
  list_id: z.string(),
  name: z.string(),
  source_type: z.string(),
  field_mapping: z.record(z.string(), z.string()).default({}),
  duplicate_option: z.enum(["skip", "overwrite", "clone"]),
  lead_count: z.number(),
  sync_mode: z.string(),
  last_synced_at: z.string().nullable(),
  created_at: z.string(),
});

export const leadListListSchema = z.array(leadListSchema);

export const campaignLeadSchema = z.object({
  lead_id: z.string(),
  lead_list_id: z.string(),
  phone: z.string(),
  name: z.string().nullable(),
  custom_fields: z.record(z.string(), z.unknown()).default({}),
});

export const campaignLeadListSchema = z.array(campaignLeadSchema);

export const talkoPartnerViewSchema = z.object({
  partner_id: z.string(),
  display_name: z.string(),
  talko_api_base_url: z.string().nullable().optional(),
  default_did: z.string().nullable().optional(),
  dids: z.array(z.string()).default([]),
  vendor_config_id: z.string().nullable().optional(),
  key_configured: z.boolean(),
  key_hint: z.string().nullable().optional(),
  // Row timestamps (ISO strings). Defaulted — not required — so the UI keeps
  // working against a backend that predates them (deploy skew); the backend
  // owns real values. Never displayed, display falls back to empty.
  created_at: z.string().default(""),
  updated_at: z.string().default(""),
});

export const talkoPartnerListSchema = z.object({ partners: z.array(talkoPartnerViewSchema) });

/** Live console-core data for the caller's own partner (GET /auth/partner-status). */
export const partnerDetailsSchema = z.object({
  partner_id: z.string(),
  name: z.string(),
  is_active: z.boolean(),
  partner_status: z.string(),
  active_license: z.number(),
});

export const partnerMetaSchema = z.object({
  is_talko_enabled: z.boolean(),
  is_obotaai_enabled: z.boolean(),
  type_of_business: z.string(),
  subscription_mode: z.string(),
});

export const partnerStatusSchema = z.object({
  partner_id: z.string().nullable(),
  details: partnerDetailsSchema.nullable(),
  meta: partnerMetaSchema.nullable(),
});

export type PartnerStatus = z.infer<typeof partnerStatusSchema>;

export const talkoPartnerPreviewSchema = z.object({
  partner_id: z.string().nullable(),
  dids: z.array(z.string()).default([]),
  display_name: z.string().default(""),
});

export const connectTalkoPartnerSchema = z.object({
  talko_api_key: z.string().min(1),
  display_name: z.string().default(""),
  partner_id: z.string().optional(),
  talko_api_base_url: z.string().optional(),
});

export const createTalkoPartnerSchema = z.object({
  partner_id: z.string().min(1),
  display_name: z.string().default(""),
  talko_api_base_url: z.string().optional(),
  talko_api_key: z.string().min(1),
  default_did: z.string().optional(),
  dids: z.array(z.string()).default([]),
  vendor_config_id: z.string().optional(),
});

export const updateTalkoPartnerSchema = z.object({
  display_name: z.string().optional(),
  talko_api_base_url: z.string().optional(),
  talko_api_key: z.string().optional(),
  default_did: z.string().optional(),
  dids: z.array(z.string()).optional(),
  vendor_config_id: z.string().optional(),
});

export const phoneNumberSchema = z.object({
  number_id: z.string(),
  number: z.string(),
  provider: phoneNumberProviderSchema,
  country: z.string(),
  assigned_agent_id: z.string().nullable().optional(),
  status: z.string(),
  created_at: z.string(),
});

export const phoneNumberListSchema = z.object({ numbers: z.array(phoneNumberSchema) });

export const kbSourceSchema = z.object({
  type: z.enum(["pdf", "url", "text"]),
  ref: z.string().min(1),
});

export const knowledgeBaseSchema = z.object({
  kb_id: z.string(),
  name: z.string(),
  sources: z.array(kbSourceSchema),
  status: z.string(),
  agent_ids: z.array(z.string()),
  created_at: z.string(),
});

export const kbListSchema = z.object({ knowledgebases: z.array(knowledgeBaseSchema) });

export const createKBSchema = z.object({
  name: z.string().min(1),
  sources: z.array(kbSourceSchema).default([]),
});

/** Registry row mirror (voiceai/modules/tools/models.py::ToolDefinition).
 *  Unknown keys (tenant_id, id, tools_version…) are stripped — never read. */
export const toolSchema = z.object({
  tool_id: z.string(),
  kind: toolKindSchema,
  name: z.string(),
  description: z.string().default(""),
  parameters: z.record(z.string(), z.unknown()).default({}),
  url: z.string().nullable().optional(),
  method: z.string().default("POST"),
  auth_ref: z.string().nullable().optional(),
  timeout_s: z.number().default(10),
  deprecated: z.boolean().default(false),
  /** Owning tenant ("system" for curated rows) — drives read-only badges. */
  tenant_id: z.string().nullable().optional(),
  created_at: z.string(),
});

export const toolListSchema = z.object({ tools: z.array(toolSchema) });

/** Tenant create/update body mirror (CreateToolPayload/UpdateToolPayload):
 *  exact keys — the backend forbids extras. No agent_id/config/enabled
 *  (legacy fields); kind restricted to authorable kinds in the form. */
export const createToolSchema = z
  .object({
    kind: z.enum(["function", "webhook"]).default("function"),
    name: z.string().min(1),
    description: z.string().default(""),
    parameters: z.record(z.string(), z.unknown()).default({}),
    url: z.string().nullable().optional(),
    method: z.string().default("POST"),
    auth_ref: z.string().nullable().optional(),
    /** A `PartnerCredential` id to attach, resolved server-side into
     *  `auth_ref`; wins over a raw `auth_ref` when both are sent. */
    credential_id: z.string().nullable().optional(),
    timeout_s: z.number().int().min(1).max(120).default(10),
    deprecated: z.boolean().default(false),
  })
  // The backend forbids unknown keys (422) — reject here instead of
  // silently stripping legacy fields like agent_id/config/enabled.
  .strict();

export const updateToolSchema = createToolSchema.partial();
export type UpdateToolInput = z.input<typeof updateToolSchema>;

export const webhookSchema = z.object({
  webhook_id: z.string(),
  agent_id: z.string().nullable().optional(),
  url: z.string(),
  events: z.array(z.string()),
  enabled: z.boolean(),
  created_at: z.string(),
});

export const webhookListSchema = z.object({ webhooks: z.array(webhookSchema) });

export const createWebhookSchema = z.object({
  agent_id: z.string().optional(),
  url: z.string().min(1),
  events: z.array(z.string()).default([]),
  enabled: z.boolean().default(true),
});

export const walletSchema = z.object({
  balance_credits: z.number(),
  currency: z.string(),
  updated_at: z.string(),
});

export const topUpSchema = z.object({
  amount_credits: z.number().gt(0),
  reason: z.string().optional(),
});

export const ledgerEntrySchema = z.object({
  entry_id: z.string(),
  type: z.enum(["topup", "debit"]),
  amount_credits: z.number(),
  reason: z.string().nullable().optional(),
  created_at: z.string(),
});

export const ledgerListSchema = z.object({ entries: z.array(ledgerEntrySchema) });

export const templateSummarySchema = z.object({
  template_id: z.string(),
  name: z.string(),
  industry: z.string(),
  description: z.string(),
  languages: z.array(z.string()),
});

export const templateListSchema = z.object({ templates: z.array(templateSummarySchema) });

export const templateDetailSchema = templateSummarySchema.extend({
  agent_payload: z.record(z.string(), z.unknown()),
});

export const inboundConfigSchema = z.object({
  agent_id: z.string(),
  assigned_number_id: z.string().nullable().optional(),
  greeting: z.string().nullable().optional(),
  spam_protection: z.boolean(),
  caller_match_source: z.enum(["none", "csv", "sheets", "api"]),
  caller_match_ref: z.string().nullable().optional(),
  blocklist: z.array(z.string()),
  updated_at: z.string(),
});

export const updateInboundSchema = z.object({
  assigned_number_id: z.string().nullable().optional(),
  greeting: z.string().nullable().optional(),
  spam_protection: z.boolean().default(true),
  caller_match_source: z.enum(["none", "csv", "sheets", "api"]).default("none"),
  caller_match_ref: z.string().nullable().optional(),
  blocklist: z.array(z.string()).default([]),
});

export const voiceEntrySchema = z.object({
  voice_id: z.string(),
  agent_id: z.string().nullable().optional(),
  name: z.string(),
  provider: z.string(),
  provider_voice_id: z.string(),
  source: z.enum(["provider", "cloned", "imported"]),
  language: z.string().nullable().optional(),
  created_at: z.string(),
});

export const voiceListSchema = z.object({ voices: z.array(voiceEntrySchema) });
export const createVoiceSchema = z.object({
  agent_id: z.string().optional(),
  name: z.string().min(1),
  provider: z.string().min(1),
  provider_voice_id: z.string().min(1),
  source: z.enum(["provider", "cloned", "imported"]).default("provider"),
  language: z.string().optional(),
});

export const vectorStoreConfigSchema = z.object({
  provider: z.enum(["mongodb", "lancedb"]),
  connection_string: z.string().nullable().optional(),
  db_name: z.string().nullable().optional(),
  collection_name: z.string().nullable().optional(),
  index_name: z.string().nullable().optional(),
  embedding_model: z.string().nullable().optional(),
  embedding_dimensions: z.number().nullable().optional(),
  vector_id: z.string().nullable().optional(),
  similarity_top_k: z.number(),
  score_threshold: z.number(),
  reranker_enabled: z.boolean(),
  reranker_model_type: z.string(),
  candidate_count: z.number(),
  final_count: z.number(),
  // Retrieval-cache TTL (seconds) for the knowledge brain (backend spec 0012):
  // 0/absent keeps retrieval uncached. Optional so older backends and seeds
  // without the field keep parsing, and PUT round-trips it instead of wiping it.
  cache_ttl_s: z.number().min(0).nullable().optional(),
  updated_at: z.string(),
});

export const updateVectorConfigSchema = vectorStoreConfigSchema.omit({ updated_at: true });

export const memberSchema = z.object({
  email: z.string().email(),
  name: z.string().nullable().optional(),
  role: z.enum(["owner", "admin", "member", "viewer"]),
  added_at: z.string(),
});

export const subAccountSchema = z.object({
  sub_id: z.string(),
  name: z.string(),
  concurrency_cap: z.number().nullable().optional(),
  members: z.array(memberSchema),
  created_at: z.string(),
});

export const subAccountListSchema = z.object({ sub_accounts: z.array(subAccountSchema) });

export const createSubAccountSchema = z.object({
  name: z.string().min(1),
  concurrency_cap: z.number().int().min(0).optional(),
});

export const addMemberSchema = z.object({
  email: z.string().email(),
  name: z.string().optional(),
  role: z.enum(["owner", "admin", "member", "viewer"]).default("member"),
});

export const integrationKindSchema = z.enum([
  "twilio",
  "plivo",
  "exotel",
  "vobiz",
  "talko",
  "calcom",
  "n8n",
  "zapier",
  "sheets",
  "sip",
  "truecaller",
]);

export const integrationSchema = z.object({
  integration_id: z.string(),
  kind: integrationKindSchema,
  name: z.string(),
  config: z.record(z.string(), z.unknown()),
  enabled: z.boolean(),
  created_at: z.string(),
  updated_at: z.string(),
});

export const integrationListSchema = z.object({ integrations: z.array(integrationSchema) });

export const createIntegrationSchema = z.object({
  kind: integrationKindSchema,
  name: z.string().min(1),
  config: z.record(z.string(), z.unknown()).default({}),
  enabled: z.boolean().default(true),
});

export const updateIntegrationSchema = z.object({
  name: z.string().min(1).optional(),
  config: z.record(z.string(), z.unknown()).optional(),
  enabled: z.boolean().optional(),
});

/** MCP credential shapes (backend spec 0059): all six auth types —
 *  writes with any other type are rejected before they touch the vault. */
export const mcpCredentialTypeSchema = z.enum(["none", "api_key", "bearer", "basic", "oauth2", "custom"]);

/** Curated provider row mirror (wire_template): curated config, no secrets
 *  by contract. Unknown keys are stripped — never read. */
export const mcpTemplateSchema = z.object({
  provider: z.string(),
  credential_type: mcpCredentialTypeSchema,
  transport: z.enum(["http", "mcp"]).default("http"),
  tools_template: z.array(z.record(z.string(), z.unknown())).default([]),
  oauth_config: z.record(z.string(), z.unknown()).default({}),
  client_config: z.record(z.string(), z.unknown()).default({}),
  /** Owning tenant ("system" for curated rows) — drives read-only badges. */
  tenant_id: z.string().nullable().optional(),
});

/** Body mirror (TemplatePayload): tenant override keyed by provider —
 *  exact keys, the backend forbids extras (422). */
export const saveTemplateSchema = z
  .object({
    provider: z.string().min(1),
    credential_type: mcpCredentialTypeSchema.default("api_key"),
    transport: z.enum(["http", "mcp"]).default("http"),
    tools_template: z.array(z.record(z.string(), z.unknown())).default([]),
    oauth_config: z.record(z.string(), z.unknown()).default({}),
    client_config: z.record(z.string(), z.unknown()).default({}),
  })
  .strict();

export const mcpTemplateListSchema = z.object({ templates: z.array(mcpTemplateSchema) });

/** `POST /integration-templates` 201 (flat): row + whether one existed. */
export const saveTemplateResponseSchema = mcpTemplateSchema.extend({
  replaced: z.boolean(),
});

/** Credential metadata projection mirror (wire_credential_meta): identifiers
 *  + expiry only. The projection is field-explicit server-side so a future
 *  field (notably `encrypted_data`) has no path here; zod strips any unknown
 *  keys that do arrive — ciphertext never reaches state. */
export const credentialMetaSchema = z.object({
  id: z.string(),
  provider: z.string(),
  credential_type: mcpCredentialTypeSchema,
  key_version: z.number().int(),
  expires_at: z.string().nullable().optional(),
});

export const credentialMetaListSchema = z.object({ credentials: z.array(credentialMetaSchema) });

/** Body mirror (ConnectCredentialPayload): exact keys — the backend forbids
 *  extras (422). `expires_at` rides as an ISO string when set. */
export const connectCredentialSchema = z
  .object({
    provider: z.string().min(1),
    credential_type: mcpCredentialTypeSchema.default("api_key"),
    secret: z.string().min(1),
    auth_config: z.record(z.string(), z.string()).default({}),
    expires_at: z.string().optional(),
  })
  .strict();

/** `POST /partner-credentials` 201 (flat): metadata + one-time plaintext +
 *  whether a row already existed for the provider (idempotent by provider). */
export const connectCredentialResponseSchema = credentialMetaSchema.extend({
  secret_once: z.string(),
  replaced: z.boolean(),
});

/** Agent link row mirror (wire_integration): config is non-secret by
 *  contract. `status`/`negotiated_protocol_version` default for deploy skew. */
export const partnerIntegrationSchema = z.object({
  id: z.string(),
  provider: z.string(),
  agent_id: z.string(),
  config: z.record(z.string(), z.unknown()).default({}),
  status: z.string().default("active"),
  negotiated_protocol_version: z.string().default(""),
});

export const partnerIntegrationListSchema = z.object({ integrations: z.array(partnerIntegrationSchema) });

/** Body mirror (LinkIntegrationPayload): exact keys — the backend forbids
 *  extras (422). Linking without a live credential fails with 400. */
export const linkIntegrationSchema = z
  .object({
    provider: z.string().min(1),
    agent_id: z.string().min(1),
    config: z.record(z.string(), z.unknown()).default({}),
  })
  .strict();

/** Body mirror (DcrRegisterPayload): exact keys — the backend forbids extras
 *  (422). Undiscoverable/MANUAL issuers fail with 400. */
export const dcrRegisterSchema = z
  .object({
    issuer_url: z.string().min(1),
    provider: z.string().min(1),
  })
  .strict();

/** `POST /integration-templates/{provider}/sync-tools` 201: counts +
 *  materialized ids + per-entry problems (identifiers only). */
export const syncToolsResponseSchema = z.object({
  created: z.number().int(),
  updated: z.number().int(),
  skipped: z.array(z.string()).default([]),
  tool_ids: z.array(z.string()).default([]),
  problems: z.array(z.string()).default([]),
});
/** Body mirror (AuthorizeUrlPayload): exact keys — the backend forbids
 *  extras (422). Endpoints are SSRF-checked server-side. */
export const authorizeUrlSchema = z
  .object({
    provider: z.string().min(1),
    authorization_endpoint: z.string().optional(),
    token_endpoint: z.string().optional(),
    client_id: z.string().optional(),
    client_secret: z.string().optional(),
    scope: z.string().default(""),
  })
  .strict();

/** `POST /oauth/authorize-url` 200: the login URL + handshake lifetime. */
export const authorizeUrlResponseSchema = z.object({
  authorization_url: z.string(),
  expires_in: z.number().int(),
});
/** `POST /integrations/dcr-register` 201 (flat): credential metadata +
 *  issued client id/issuer + one-time client secret (`null` when the issuer
 *  returns none — the credential row is still created). */
export const dcrRegisterResponseSchema = credentialMetaSchema.extend({
  client_id: z.string(),
  issuer_url: z.string(),
});

export const notificationPrefsSchema = z.object({
  low_balance_enabled: z.boolean(),
  low_balance_threshold: z.number(),
  call_failed_enabled: z.boolean(),
  batch_completed_enabled: z.boolean(),
  channel_email: z.boolean(),
  channel_webhook: z.boolean(),
});

export const organizationSchema = z.object({
  org_id: z.string(),
  name: z.string(),
  support_email: z.string(),
  data_residency: z.enum(["in", "us", "eu"]),
  session_timeout_mins: z.number(),
  ip_allowlist: z.array(z.string()),
  notifications: notificationPrefsSchema,
  updated_at: z.string(),
});

export const updateOrganizationSchema = z.object({
  name: z.string().min(1).optional(),
  support_email: z.string().email().optional(),
  data_residency: z.enum(["in", "us", "eu"]).optional(),
  session_timeout_mins: z.number().int().min(5).max(480).optional(),
  ip_allowlist: z.array(z.string()).optional(),
  notifications: notificationPrefsSchema.partial().optional(),
});

export const apiKeySchema = z.object({
  key_id: z.string(),
  name: z.string(),
  prefix: z.string(),
  scopes: z.array(z.string()).default([]),
  expires_at: z.string().nullable().optional(),
  created_by: z.string().nullable().optional(),
  created_at: z.string(),
  last_used_at: z.string().nullable().optional(),
});

export const createApiKeyInputSchema = z.object({
  name: z.string().min(1),
  scopes: z.array(z.string()).default([]),
  expires_in_days: z.number().int().positive().optional(),
});

export const apiKeyListSchema = z.object({ api_keys: z.array(apiKeySchema) });

export const createApiKeyResponseSchema = z.object({
  key_id: z.string(),
  name: z.string(),
  prefix: z.string(),
  key: z.string(),
  created_at: z.string(),
});

export const resetResponseSchema = z.object({
  state: z.string(),
  cleared: z.record(z.string(), z.number()),
});

/** Zod mirror of voiceai/voiceai/modules/widget/schemas.py (spec 0038 Phase E). */
export const widgetSecretIssuedSchema = z.object({
  agent_id: z.string(),
  secret: z.string(),
  iframe_snippet: z.string(),
  react_snippet: z.string(),
});

export const widgetStatusSchema = z.object({
  agent_id: z.string(),
  enabled: z.boolean(),
  rotated_at: z.string().nullable(),
  created_at: z.string().nullable(),
});

/** Zod mirror of voiceai/voiceai/modules/orchestration/schemas.py's `AgentRouteView` (Feature 5). */
export const agentRouteSchema = z.object({
  route_id: z.string(),
  parent_agent_id: z.string(),
  child_agent_id: z.string(),
  routing_description_override: z.string().nullable(),
  is_active: z.boolean(),
  priority: z.number(),
  created_at: z.string(),
});

export const agentRouteListSchema = z.array(agentRouteSchema);

export type Execution = z.infer<typeof executionSchema>;
export type RecordingStatus = z.infer<typeof recordingStatusSchema>;
export type InboundScreening = z.infer<typeof inboundScreeningSchema>;
export type ExecutionStats = z.infer<typeof executionStatsSchema>;
export type TranscriptTurn = z.infer<typeof transcriptTurnSchema>;
export type LatencyBreakdown = z.infer<typeof latencyBreakdownSchema>;
export type SimulateCallInput = z.input<typeof simulateCallSchema>;
export type PlaceCallInput = z.input<typeof placeCallSchema>;
export type TalkoPartner = z.infer<typeof talkoPartnerViewSchema>;
export type TalkoPartnerPreview = z.infer<typeof talkoPartnerPreviewSchema>;
export type ConnectTalkoPartnerInput = z.input<typeof connectTalkoPartnerSchema>;
export type CreateTalkoPartnerInput = z.input<typeof createTalkoPartnerSchema>;
export type UpdateTalkoPartnerInput = z.input<typeof updateTalkoPartnerSchema>;
export type Batch = z.infer<typeof batchSchema>;
export type BatchEntry = z.infer<typeof batchEntrySchema>;
export type CreateBatchInput = z.input<typeof createBatchSchema>;
export type LeadList = z.infer<typeof leadListSchema>;
export type CampaignLead = z.infer<typeof campaignLeadSchema>;
export type PhoneNumber = z.infer<typeof phoneNumberSchema>;
export type KnowledgeBase = z.infer<typeof knowledgeBaseSchema>;
export type CreateKBInput = z.input<typeof createKBSchema>;
export type AgentTool = z.infer<typeof toolSchema>;
export type CreateToolInput = z.input<typeof createToolSchema>;
export type Webhook = z.infer<typeof webhookSchema>;
export type CreateWebhookInput = z.input<typeof createWebhookSchema>;
export type WidgetSecretIssued = z.infer<typeof widgetSecretIssuedSchema>;
export type WidgetStatus = z.infer<typeof widgetStatusSchema>;
export type AgentRoute = z.infer<typeof agentRouteSchema>;
export type Wallet = z.infer<typeof walletSchema>;
export type TopUpInput = z.infer<typeof topUpSchema>;
export type LedgerEntry = z.infer<typeof ledgerEntrySchema>;
export type TemplateSummary = z.infer<typeof templateSummarySchema>;
export type TemplateDetail = z.infer<typeof templateDetailSchema>;
export type InboundConfig = z.infer<typeof inboundConfigSchema>;
export type UpdateInboundInput = z.input<typeof updateInboundSchema>;
export type VoiceEntry = z.infer<typeof voiceEntrySchema>;
export type CreateVoiceInput = z.input<typeof createVoiceSchema>;
export type VectorStoreConfig = z.infer<typeof vectorStoreConfigSchema>;
export type UpdateVectorConfigInput = z.input<typeof updateVectorConfigSchema>;
export type Member = z.infer<typeof memberSchema>;
export type SubAccount = z.infer<typeof subAccountSchema>;
export type CreateSubAccountInput = z.input<typeof createSubAccountSchema>;
export type AddMemberInput = z.input<typeof addMemberSchema>;
export type Integration = z.infer<typeof integrationSchema>;
export type IntegrationKind = z.infer<typeof integrationKindSchema>;
export type CreateIntegrationInput = z.input<typeof createIntegrationSchema>;
export type UpdateIntegrationInput = z.input<typeof updateIntegrationSchema>;
export type McpTemplate = z.infer<typeof mcpTemplateSchema>;
export type McpCredentialType = z.infer<typeof mcpCredentialTypeSchema>;
export type CredentialMeta = z.infer<typeof credentialMetaSchema>;
export type ConnectCredentialInput = z.input<typeof connectCredentialSchema>;
export type ConnectCredentialResponse = z.infer<typeof connectCredentialResponseSchema>;
export type PartnerIntegration = z.infer<typeof partnerIntegrationSchema>;
export type LinkIntegrationInput = z.input<typeof linkIntegrationSchema>;
export type SaveTemplateInput = z.input<typeof saveTemplateSchema>;
export type SaveTemplateResponse = z.infer<typeof saveTemplateResponseSchema>;
export type SyncToolsResponse = z.infer<typeof syncToolsResponseSchema>;
export type DcrRegisterInput = z.input<typeof dcrRegisterSchema>;
export type DcrRegisterResponse = z.infer<typeof dcrRegisterResponseSchema>;
export type AuthorizeUrlInput = z.input<typeof authorizeUrlSchema>;
export type AuthorizeUrlResponse = z.infer<typeof authorizeUrlResponseSchema>;
export type Organization = z.infer<typeof organizationSchema>;
export type UpdateOrganizationInput = z.input<typeof updateOrganizationSchema>;
export type NotificationPrefs = z.infer<typeof notificationPrefsSchema>;
export type ApiKey = z.infer<typeof apiKeySchema>;
export type CreateApiKeyInput = z.infer<typeof createApiKeyInputSchema>;
export type CreateApiKeyResponse = z.infer<typeof createApiKeyResponseSchema>;

export const API_SCOPES = [
  "agents:read",
  "agents:write",
  "calls:read",
  "calls:write",
  "batches:read",
  "batches:write",
  "platform:read",
  "platform:write",
  "users:read",
  "users:write",
  "keys:read",
  "keys:write",
  "admin",
] as const;
