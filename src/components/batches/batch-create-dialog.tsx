"use client";

import { useMemo, useRef, useState } from "react";
import { AlertCircle, FileUp, Loader2, Upload, Users, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { parseCsv, type ParsedCsv } from "@/lib/csv";
import { Modal } from "@/components/common/modal";
import { Toggle } from "@/components/common/toggle";
import { fieldStyles } from "@/lib/field-styles";
import { useAgents } from "@/services/api";
import { useCreateBatch } from "@/services/platform/batches";
import { useLeadLists } from "@/services/platform/lead-lists";
import { useTalkoPartners } from "@/services/platform/talko-partners";
import { minRoleFor, useCan } from "@/lib/rbac";
import { cn } from "@/lib/utils";

const MAX_ENTRIES = 500;

type RecipientsMode = "csv" | "lead-lists";

interface BatchCreateDialogProps {
  open: boolean;
  onClose: () => void;
  /** Deep-linked agent (from ?agent=). Manual selection overrides it. */
  initialAgentId?: string;
  /** Deep-linked lead list(s) (from ?lead_list_id=) — opens straight into
   *  the "existing lead lists" mode with these pre-checked. */
  initialLeadListIds?: string[];
}

function guessPhoneColumn(headers: string[]): string {
  const match = headers.find((header) => /phone|number|mobile|tel/i.test(header));
  return match ?? headers[0] ?? "";
}

export function BatchCreateDialog({
  open,
  onClose,
  initialAgentId = "",
  initialLeadListIds,
}: BatchCreateDialogProps) {
  const router = useRouter();
  const { data: agents } = useAgents();
  const { data: partners } = useTalkoPartners();
  const { data: leadLists } = useLeadLists();
  const createBatch = useCreateBatch();
  const fileRef = useRef<HTMLInputElement>(null);

  const [mode, setMode] = useState<RecipientsMode>(
    initialLeadListIds && initialLeadListIds.length > 0 ? "lead-lists" : "csv"
  );
  const [selectedLeadListIds, setSelectedLeadListIds] = useState<string[]>(initialLeadListIds ?? []);
  const toggleLeadList = (id: string) =>
    setSelectedLeadListIds((prev) => (prev.includes(id) ? prev.filter((existing) => existing !== id) : [...prev, id]));

  const [name, setName] = useState("");
  const [agentOverride, setAgentOverride] = useState<string | null>(null);
  // Manual selection wins; otherwise the deep link, otherwise the first agent.
  const agentId = agentOverride ?? initialAgentId;
  const setAgentId = (value: string) => setAgentOverride(value);
  const [csv, setCsv] = useState<ParsedCsv | null>(null);
  const [fileName, setFileName] = useState("");
  const [parseError, setParseError] = useState<string | null>(null);
  const [phoneColumn, setPhoneColumn] = useState("");
  const [mappedColumns, setMappedColumns] = useState<Record<string, string>>({});
  const [scheduleAt, setScheduleAt] = useState("");
  const [provider, setProvider] = useState<"simulated" | "talko">("simulated");
  const [fromNumber, setFromNumber] = useState("");
  const [talkoApiKey, setTalkoApiKey] = useState("");
  const [partnerId, setPartnerId] = useState("");
  const [hoursEnabled, setHoursEnabled] = useState(false);
  const [hoursStart, setHoursStart] = useState("09:00");
  const [hoursEnd, setHoursEnd] = useState("18:00");

  const effectiveAgentId = agentId || agents?.[0]?.agent_id || "";

  const preview = useMemo(() => {
    if (!csv || !phoneColumn) return { entries: [], skipped: 0 };
    const entries: { to_number: string; variables: Record<string, string> }[] = [];
    let skipped = 0;
    for (const row of csv.rows) {
      const to_number = (row[phoneColumn] ?? "").trim();
      if (!to_number) {
        skipped++;
        continue;
      }
      const variables: Record<string, string> = {};
      for (const [column, variable] of Object.entries(mappedColumns)) {
        if (column !== phoneColumn && variable.trim() && row[column] !== undefined) {
          variables[variable.trim()] = row[column];
        }
      }
      entries.push({ to_number, variables });
    }
    return { entries, skipped };
  }, [csv, phoneColumn, mappedColumns]);

  const overLimit = preview.entries.length > MAX_ENTRIES;
  const canWrite = useCan("batches.write");

  const selectedLeadListsEstimate = useMemo(
    () => (leadLists ?? []).filter((list) => selectedLeadListIds.includes(list.list_id)).reduce((sum, list) => sum + list.lead_count, 0),
    [leadLists, selectedLeadListIds]
  );

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    setParseError(null);
    try {
      const parsed = parseCsv(await file.text());
      setCsv(parsed);
      setFileName(file.name);
      const phone = guessPhoneColumn(parsed.headers);
      setPhoneColumn(phone);
      const mapping: Record<string, string> = {};
      parsed.headers.forEach((header) => {
        if (header !== phone) mapping[header] = header;
      });
      setMappedColumns(mapping);
    } catch (error) {
      setCsv(null);
      setFileName("");
      setParseError(error instanceof Error ? error.message : "Could not parse CSV");
    }
  };

  const recipientsReady =
    mode === "csv" ? preview.entries.length > 0 && !overLimit : selectedLeadListIds.length > 0;

  const canSubmit = canWrite && name.trim().length > 0 && effectiveAgentId && recipientsReady && !createBatch.isPending;

  const handleSubmit = async () => {
    if (!canSubmit) return;
    try {
      const batch = await createBatch.mutateAsync({
        agent_id: effectiveAgentId,
        name: name.trim(),
        entries: mode === "csv" ? preview.entries : [],
        lead_list_ids: mode === "lead-lists" ? selectedLeadListIds : undefined,
        schedule_at: scheduleAt ? new Date(scheduleAt).toISOString() : undefined,
        calling_hours: hoursEnabled ? { start: hoursStart, end: hoursEnd } : undefined,
        provider,
        from_number: fromNumber.trim() || undefined,
        talko_api_key: talkoApiKey.trim() || undefined,
        partner_id: partnerId || undefined,
      });
      onClose();
      router.push(`/batches/${batch.batch_id}`);
    } catch {
      // Surfaced via createBatch.error below.
    }
  };


  return (
    <Modal
      open={open}
      onClose={onClose}
      label="New batch campaign"
      className="max-w-2xl p-0"
      header={
        <div className="flex items-center justify-between p-6 pb-4 border-b border-border sticky top-0 bg-card z-10">
          <div>
            <p className="text-xs font-mono uppercase tracking-widest text-muted-foreground mb-1">
              New campaign
            </p>
            <h3 className="text-xl font-semibold tracking-tight text-foreground">Batch calling</h3>
          </div>
          <button
            onClick={onClose}
            aria-label="Close batch creator"
            className="p-2 rounded-xl text-muted-foreground hover:text-foreground hover:bg-muted transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ember-400/50"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      }
    >
      <div className="p-6 space-y-6">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="flex flex-col gap-1.5">
                    <span className="text-xs font-mono uppercase tracking-widest text-muted-foreground">
                      Campaign name
                    </span>
                    <input
                      value={name}
                      onChange={(event) => setName(event.target.value)}
                      placeholder="COD confirmations"
                      className={fieldStyles.field}
                    />
                  </label>
                  <label className="flex flex-col gap-1.5">
                    <span className="text-xs font-mono uppercase tracking-widest text-muted-foreground">Agent</span>
                    <select
                      value={effectiveAgentId}
                      onChange={(event) => setAgentId(event.target.value)}
                      aria-label="Batch agent"
                      className={fieldStyles.field}
                    >
                      {(agents ?? []).map((agent) => (
                        <option key={agent.agent_id} value={agent.agent_id}>
                          {agent.agent_name}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="flex flex-col gap-1.5">
                    <span className="text-xs font-mono uppercase tracking-widest text-muted-foreground">
                      Dialing
                    </span>
                    <select
                      value={provider}
                      onChange={(event) => setProvider(event.target.value as "simulated" | "talko")}
                      aria-label="Batch dialing provider"
                      className={fieldStyles.field}
                    >
                      <option value="simulated">Simulated (no real calls)</option>
                      <option value="talko">Talko trunk — real Tata Tele calls</option>
                    </select>
                  </label>
                  {provider === "talko" && (
                    <label className="flex flex-col gap-1.5">
                      <span className="text-xs font-mono uppercase tracking-widest text-muted-foreground">
                        Talko partner (credentials from DB)
                      </span>
                      <select
                        value={partnerId}
                        onChange={(event) => {
                          const value = event.target.value;
                          setPartnerId(value);
                          const partner = (partners ?? []).find((p) => p.partner_id === value);
                          if (partner) {
                            setFromNumber(partner.default_did ?? partner.dids?.[0] ?? "");
                            setTalkoApiKey("");
                          } else {
                            setFromNumber("");
                          }
                        }}
                        aria-label="Talko partner"
                        className={fieldStyles.field}
                      >
                        <option value="">Manual — per-batch key/DID below</option>
                        {(partners ?? []).map((partner) => (
                          <option key={partner.partner_id} value={partner.partner_id}>
                            {partner.display_name || `Partner ${partner.partner_id}`} ({partner.partner_id})
                            {partner.key_configured ? "" : " — no key"}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                  {provider === "talko" && (() => {
                    const selected = (partners ?? []).find((p) => p.partner_id === partnerId) ?? null;
                    const dids = selected?.dids ?? [];
                    return (
                      <label className="flex flex-col gap-1.5">
                        <span className="text-xs font-mono uppercase tracking-widest text-muted-foreground">
                          Caller DID {selected && dids.length > 0 ? "(from partner)" : "(optional)"}
                        </span>
                        {selected && dids.length > 0 ? (
                          <select
                            value={fromNumber}
                            onChange={(event) => setFromNumber(event.target.value)}
                            aria-label="Caller DID"
                            className={fieldStyles.field}
                          >
                            {dids.map((did) => (
                              <option key={did} value={did}>
                                {did}
                                {did === selected.default_did ? " — default" : ""}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <input
                            value={fromNumber}
                            onChange={(event) => setFromNumber(event.target.value)}
                            placeholder={selected ? "Partner default" : "Default from trunk"}
                            className={fieldStyles.field}
                          />
                        )}
                      </label>
                    );
                  })()}
                  {provider === "talko" && !partnerId && (
                    <label className="flex flex-col gap-1.5 sm:col-span-2">
                      <span className="text-xs font-mono uppercase tracking-widest text-muted-foreground">
                        Talko API key (optional — defaults to trunk key)
                      </span>
                      <input
                        type="password"
                        value={talkoApiKey}
                        onChange={(event) => setTalkoApiKey(event.target.value)}
                        placeholder="tkp_live_…"
                        autoComplete="off"
                        className={fieldStyles.field}
                      />
                    </label>
                  )}
                </div>

                <div>
                  <span className="text-xs font-mono uppercase tracking-widest text-muted-foreground">
                    Recipients
                  </span>
                  <div className="mt-2 flex items-center gap-2">
                    {(["csv", "lead-lists"] as const).map((option) => (
                      <button
                        key={option}
                        type="button"
                        onClick={() => setMode(option)}
                        aria-pressed={mode === option}
                        className={cn(
                          "px-4 h-9 rounded-full text-xs font-mono border transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ember-400/50 motion-reduce:transition-none",
                          mode === option
                            ? "border-primary/40 bg-primary/10 text-foreground"
                            : "border-border text-muted-foreground hover:text-foreground hover:bg-muted/50"
                        )}
                      >
                        {option === "csv" ? "Upload CSV" : "Existing lead lists"}
                      </button>
                    ))}
                  </div>
                </div>

                {mode === "csv" ? (
                  <div>
                    <button
                      onClick={() => fileRef.current?.click()}
                      className="w-full flex items-center justify-center gap-2 min-h-24 px-4 py-3 rounded-2xl border border-dashed border-border bg-muted/40 hover:bg-muted/70 transition-colors text-sm text-muted-foreground text-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ember-400/50 motion-reduce:transition-none"
                    >
                      <FileUp className="w-5 h-5 shrink-0" />
                      <span className="truncate" title={fileName || undefined}>{fileName || "Upload CSV — phone,name,…"}</span>
                    </button>
                    <input
                      ref={fileRef}
                      type="file"
                      accept=".csv,text/csv"
                      className="hidden"
                      aria-label="Upload recipients CSV"
                      onChange={(event) => {
                        void handleFile(event.target.files?.[0]);
                        event.target.value = "";
                      }}
                    />
                    {parseError && (
                      <p role="alert" className="mt-2 flex items-center gap-2 text-sm text-red-700 dark:text-red-400">
                        <AlertCircle className="w-4 h-4 shrink-0" /> {parseError}
                      </p>
                    )}
                  </div>
                ) : (
                  <div className="rounded-2xl border border-border bg-muted/40 p-4">
                    {(leadLists ?? []).length === 0 ? (
                      <p className="text-sm text-muted-foreground">
                        No lead lists yet. <Link href="/lead-lists" className="underline underline-offset-4">Upload one</Link> first.
                      </p>
                    ) : (
                      <div className="space-y-2 max-h-48 overflow-y-auto custom-scrollbar">
                        {(leadLists ?? []).map((list) => (
                          <label key={list.list_id} className="flex items-center gap-3 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={selectedLeadListIds.includes(list.list_id)}
                              onChange={() => toggleLeadList(list.list_id)}
                              className="w-4 h-4 rounded border-border accent-primary"
                            />
                            <Users className="w-4 h-4 text-muted-foreground shrink-0" />
                            <span className="flex-1 min-w-0 truncate text-sm">{list.name}</span>
                            <span className="text-xs font-mono text-muted-foreground tabular-nums shrink-0">
                              {list.lead_count.toLocaleString()}
                            </span>
                          </label>
                        ))}
                      </div>
                    )}
                    <p className="mt-3 text-xs text-muted-foreground">
                      {selectedLeadListIds.length > 0
                        ? `${selectedLeadListsEstimate.toLocaleString()} leads across ${selectedLeadListIds.length} list${selectedLeadListIds.length === 1 ? "" : "s"} (duplicates merged at creation)`
                        : "Select at least one lead list."}
                    </p>
                  </div>
                )}

                {mode === "csv" && csv && (
                  <div className="space-y-4 rounded-2xl border border-border bg-muted/40 p-4">
                    <label className="flex flex-col gap-1.5">
                      <span className="text-xs font-mono uppercase tracking-widest text-muted-foreground">
                        Phone column
                      </span>
                      <select
                        value={phoneColumn}
                        onChange={(event) => setPhoneColumn(event.target.value)}
                        aria-label="Phone number column"
                        className={fieldStyles.field}
                      >
                        {csv.headers.map((header) => (
                          <option key={header} value={header}>
                            {header}
                          </option>
                        ))}
                      </select>
                    </label>
                    <div>
                      <span className="text-xs font-mono uppercase tracking-widest text-muted-foreground">
                        Variable mapping
                      </span>
                      <div className="mt-2 space-y-2">
                        {csv.headers
                          .filter((header) => header !== phoneColumn)
                          .map((header) => (
                            <div key={header} className="flex items-center gap-2">
                              <span className="flex-1 min-w-0 font-mono text-xs text-muted-foreground truncate" title={header}>{header}</span>
                              <span className="text-xs text-muted-foreground shrink-0">→</span>
                              <input
                                value={mappedColumns[header] ?? ""}
                                onChange={(event) =>
                                  setMappedColumns((prev) => ({ ...prev, [header]: event.target.value }))
                                }
                                placeholder="variable (blank to skip)"
                                aria-label={`Variable for ${header}`}
                                className={cn(fieldStyles.field, "h-9 font-mono text-xs flex-1 min-w-0")}
                              />
                            </div>
                          ))}
                      </div>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {preview.entries.length} recipients ready
                      {preview.skipped > 0 && ` · ${preview.skipped} rows skipped (no number)`}
                      {overLimit && ` · over the ${MAX_ENTRIES} limit`}
                    </p>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="flex flex-col gap-1.5">
                    <span className="text-xs font-mono uppercase tracking-widest text-muted-foreground">
                      Schedule (optional)
                    </span>
                    <input
                      type="datetime-local"
                      value={scheduleAt}
                      onChange={(event) => setScheduleAt(event.target.value)}
                      aria-label="Schedule batch for"
                      className={fieldStyles.field}
                    />
                  </label>
                  <div className="flex flex-col gap-1.5">
                    <span className="text-xs font-mono uppercase tracking-widest text-muted-foreground">
                      Calling hours
                    </span>
                    <div className="flex flex-wrap items-center gap-2 min-h-11">
                      <Toggle
                        checked={hoursEnabled}
                        onChange={setHoursEnabled}
                        label="Restrict calling hours"
                      />
                      <input
                        type="time"
                        value={hoursStart}
                        onChange={(event) => setHoursStart(event.target.value)}
                        disabled={!hoursEnabled}
                        aria-label="Calling window start"
                        className={cn(fieldStyles.field, "h-9 min-w-0 flex-1 disabled:opacity-40")}
                      />
                      <input
                        type="time"
                        value={hoursEnd}
                        onChange={(event) => setHoursEnd(event.target.value)}
                        disabled={!hoursEnabled}
                        aria-label="Calling window end"
                        className={cn(fieldStyles.field, "h-9 min-w-0 flex-1 disabled:opacity-40")}
                      />
                    </div>
                  </div>
                </div>

                {createBatch.isError && (
                  <p role="alert" className="flex items-center gap-2 text-sm text-red-700 dark:text-red-400">
                    <AlertCircle className="w-4 h-4 shrink-0" />{" "}
                    {createBatch.error instanceof Error && createBatch.error.message
                      ? createBatch.error.message
                      : "Failed to create the batch. Check the backend and retry."}
                  </p>
                )}

                <button
                  onClick={handleSubmit}
                  disabled={!canSubmit}
                  title={canWrite ? undefined : `Requires ${minRoleFor("batches.write")} role`}
                  className="w-full h-12 rounded-2xl bg-primary text-primary-foreground font-semibold text-sm transition-all hover:bg-primary/90 disabled:opacity-50 flex items-center justify-center gap-2 shadow-lg shadow-primary/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ember-400/50 motion-reduce:transition-none"
                >
                  {createBatch.isPending ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Upload className="w-4 h-4" />
                  )}
                  Create batch
                  {mode === "csv" && preview.entries.length > 0 && ` · ${preview.entries.length} calls`}
                  {mode === "lead-lists" && selectedLeadListIds.length > 0 && ` · ~${selectedLeadListsEstimate} calls`}
                </button>
      </div>
    </Modal>
  );
}
