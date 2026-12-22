"use client";

import { useMemo, useState } from "react";
import { CheckCircle2, Circle, Loader2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { Modal } from "@/components/common/modal";
import { fieldStyles } from "@/lib/field-styles";
import { notify } from "@/lib/notify";
import {
  CAMPAIGN_PURPOSES,
  createCampaignSchema,
  type CampaignPurpose,
} from "@/lib/schemas/campaigns";
import { didDigits } from "@/lib/did";
import {
  attemptSequence,
  attemptSummary,
  audienceReach,
  effectiveDialing,
  launchReadiness,
} from "@/lib/campaign-plan";
import { useAgents } from "@/services/api";
import { usePhoneNumbers } from "@/services/platform/phone-numbers";
import { useTalkoPartners } from "@/services/platform/talko-partners";
import { useCreateCampaign, useImportLeadLists } from "@/services/platform/campaigns";
import { useLeadLists } from "@/services/platform/lead-lists";

interface Props {
  open: boolean;
  onClose: () => void;
}

type Step = "basics" | "strategy" | "limits";
const STEPS: { key: Step; label: string }[] = [
  { key: "basics", label: "1 · Basics & audience" },
  { key: "strategy", label: "2 · Strategy & schedule" },
  { key: "limits", label: "3 · Limits & review" },
];
const PACING_CHOICES = [1, 2, 3, 5];
const BACKOFF_CHOICES = [15, 30, 60, 120];

const PURPOSE_HELP: Record<CampaignPurpose, string> = {
  promotional: "Marketing calls. Every recipient needs consent_source and consent_at in the CSV, or they are skipped.",
  transactional: "Calls about something the person asked for (orders, bookings).",
  service: "Reminders and account service calls.",
};

export function CampaignCreateDialog({ open, onClose }: Props) {
  const router = useRouter();
  const { data: agents } = useAgents();
  const create = useCreateCampaign();
  const importLeads = useImportLeadLists();
  const { data: leadLists } = useLeadLists();
  const [pickedLists, setPickedLists] = useState<string[]>([]);
  const [consentSource, setConsentSource] = useState("");
  const [consentDate, setConsentDate] = useState("");
  const [name, setName] = useState("");
  const [agentId, setAgentId] = useState("");
  const [purpose, setPurpose] = useState<CampaignPurpose>("service");
  const [maxConcurrency, setMaxConcurrency] = useState("20");
  const [maxAttempts, setMaxAttempts] = useState("3");
  const [retryMinutes, setRetryMinutes] = useState("30");
  const [pacingRatio, setPacingRatio] = useState(1);
  const [maxCallMinutes, setMaxCallMinutes] = useState("");
  const [dailyCap, setDailyCap] = useState("");
  const [startAt, setStartAt] = useState("");
  const [step, setStep] = useState<Step>("basics");
  const { data: partners } = useTalkoPartners();
  const { data: inventory } = usePhoneNumbers();
  const [pickedNumbers, setPickedNumbers] = useState<string[]>([]);
  const [fromNumbers, setFromNumbers] = useState("");

  // The caller's own numbers: Talko DIDs first, then inventory, one entry per real number.
  const knownNumbers = useMemo(() => {
    const seen = new Map<string, string>();
    for (const did of (partners ?? []).flatMap((p) => p.dids)) seen.set(didDigits(did), did);
    for (const row of inventory ?? []) if (!seen.has(didDigits(row.number))) seen.set(didDigits(row.number), row.number);
    return [...seen.values()];
  }, [partners, inventory]);
  const togglePicked = (number: string) =>
    setPickedNumbers((current) => (current.includes(number) ? current.filter((n) => n !== number) : [...current, number]));
  const [windowOn, setWindowOn] = useState(false);
  const [windowStart, setWindowStart] = useState("10:00");
  const [windowEnd, setWindowEnd] = useState("18:00");
  const [errors, setErrors] = useState<string[]>([]);

  const submit = async () => {
    const parsed = createCampaignSchema.safeParse({
      name,
      agent_id: agentId || agents?.[0]?.agent_id || "",
      purpose,
      max_concurrency: Number(maxConcurrency),
      max_attempts: Number(maxAttempts),
      retry_delay_seconds: Math.round(Number(retryMinutes) * 60),
      pacing_ratio: pacingRatio,
      max_call_seconds: maxCallMinutes.trim() ? Math.round(Number(maxCallMinutes) * 60) : null,
      daily_call_cap: dailyCap.trim() ? Number(dailyCap) : null,
      scheduled_at: startAt ? new Date(startAt).toISOString() : null,
      from_numbers: [
        ...new Set([
          ...pickedNumbers,
          ...fromNumbers
            .split(/[\s,]+/)
            .map((n) => n.trim())
            .filter(Boolean),
        ]),
      ],
      window_start: windowOn ? windowStart : null,
      window_end: windowOn ? windowEnd : null,
    });
    if (!parsed.success) {
      setErrors(parsed.error.issues.map((issue) => issue.message));
      return;
    }
    if (startAt && !(new Date(startAt).getTime() > Date.now())) {
      setErrors(["Choose a start time in the future."]);
      return;
    }
    if (Boolean(consentSource.trim()) !== Boolean(consentDate)) {
      setErrors(["Give both the consent source and the consent date, or neither."]);
      return;
    }
    setErrors([]);
    try {
      const campaign = await create.mutateAsync(parsed.data);
      if (pickedLists.length === 0) {
        notify.success("Campaign created", { description: "Upload recipients, then start it." });
      } else {
        try {
          const consent =
            consentSource.trim() && consentDate
              ? { consent_source: consentSource.trim(), consent_at: new Date(`${consentDate}T00:00:00Z`).toISOString() }
              : {};
          const done = await importLeads.mutateAsync({
            id: campaign.campaign_id,
            input: { lead_list_ids: pickedLists, ...consent },
          });
          notify.success("Campaign created", {
            description: `${done.accepted.toLocaleString()} recipients added from your lead lists (${done.duplicates.toLocaleString()} duplicates, ${done.invalid.toLocaleString()} invalid).`,
          });
        } catch (error) {
          // The campaign exists; only the import failed, so keep going to it.
          notify.error("Campaign created, but the lead lists could not be added", error);
        }
      }
      onClose();
      router.push(`/campaigns/${campaign.campaign_id}`);
    } catch (error) {
      notify.error("Could not create the campaign", error);
    }
  };

  const reach = audienceReach(leadLists ?? [], pickedLists);
  const selectedAgentId = agentId || agents?.[0]?.agent_id || "";
  const selectedAgent = (agents ?? []).find((a) => a.agent_id === selectedAgentId);
  const readiness = launchReadiness({
    name,
    agentId: selectedAgentId,
    audienceContacts: reach.contacts,
    hasListsPicked: pickedLists.length > 0,
  });
  const sequence = attemptSequence(Number(maxAttempts) || 1, Number(retryMinutes) || 0);
  const callSeats = effectiveDialing(Number(maxConcurrency) || 0, pacingRatio);
  const show = (key: Step) => (step === key ? "space-y-4" : "hidden");

  return (
    <Modal open={open} onClose={onClose} label="Create campaign" title="New campaign" className="max-w-4xl">
      <div className="p-1">
        <div role="tablist" className="mb-4 flex gap-2 border-b border-border">
          {STEPS.map((item) => (
            <button
              key={item.key}
              type="button"
              role="tab"
              aria-selected={step === item.key}
              onClick={() => setStep(item.key)}
              className={`-mb-px border-b-2 px-3 py-2 text-sm ${
                step === item.key ? "border-primary font-medium" : "border-transparent text-muted-foreground"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
        <div className="grid gap-6 md:grid-cols-[1fr_16rem]">
          <div>
            <div className={show("basics")}>
        <label className="block text-sm font-medium">
          Name
          <input className={fieldStyles.field} value={name} onChange={(e) => setName(e.target.value)} maxLength={120} />
        </label>
        <label className="block text-sm font-medium">
          Agent
          <select
            className={fieldStyles.field}
            value={agentId || agents?.[0]?.agent_id || ""}
            onChange={(e) => setAgentId(e.target.value)}
          >
            {(agents ?? []).map((agent) => (
              <option key={agent.agent_id} value={agent.agent_id}>
                {agent.agent_name}
              </option>
            ))}
          </select>
        </label>
        <label className="block text-sm font-medium">
          Purpose
          <select
            className={fieldStyles.field}
            value={purpose}
            onChange={(e) => setPurpose(e.target.value as CampaignPurpose)}
          >
            {CAMPAIGN_PURPOSES.map((p) => (
              <option key={p} value={p}>
                {p[0].toUpperCase() + p.slice(1)}
              </option>
            ))}
          </select>
          <span className="mt-1 block text-xs font-normal text-muted-foreground">{PURPOSE_HELP[purpose]}</span>
        </label>
        <fieldset className="space-y-2">
          <legend className="text-sm font-medium">Recipients from lead lists (optional)</legend>
          {(leadLists ?? []).length > 0 ? (
            <div className="space-y-1">
              {(leadLists ?? []).map((list) => (
                <label key={list.list_id} className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={pickedLists.includes(list.list_id)}
                    onChange={() =>
                      setPickedLists((current) =>
                        current.includes(list.list_id) ? current.filter((id) => id !== list.list_id) : [...current, list.list_id]
                      )
                    }
                  />
                  {list.name}
                  <span className="text-xs text-muted-foreground">{list.lead_count.toLocaleString()} leads</span>
                </label>
              ))}
            </div>
          ) : (
            <p className="text-xs text-muted-foreground">
              No lead lists yet. Upload one under Lead Lists, or upload a CSV on the campaign page.
            </p>
          )}
          {pickedLists.length > 0 && (
            <div className="grid grid-cols-2 gap-3">
              <input
                className={fieldStyles.field}
                aria-label="Consent source"
                value={consentSource}
                onChange={(e) => setConsentSource(e.target.value)}
                placeholder="Consent source (optional)"
              />
              <input
                className={fieldStyles.field}
                aria-label="Consent date"
                type="date"
                value={consentDate}
                onChange={(e) => setConsentDate(e.target.value)}
              />
            </div>
          )}
          {pickedLists.length > 0 && purpose === "promotional" && (
            <p className="text-xs text-muted-foreground">
              Promotional calls skip anyone without a recorded consent. Fill both fields only if your lists carry consent you can stand behind.
            </p>
          )}
        </fieldset>
        <fieldset className="space-y-2">
          <legend className="text-sm font-medium">Caller numbers (optional)</legend>
          {knownNumbers.length > 0 ? (
            <div className="space-y-1">
              {knownNumbers.map((number) => (
                <label key={number} className="flex items-center gap-2 text-sm font-mono">
                  <input type="checkbox" checked={pickedNumbers.includes(number)} onChange={() => togglePicked(number)} />
                  {number}
                </label>
              ))}
            </div>
          ) : (
            <p className="text-xs text-muted-foreground">No numbers yet — connect Talko or add one under Phone Numbers.</p>
          )}
          <input
            className={fieldStyles.field}
            aria-label="Other caller numbers"
            value={fromNumbers}
            onChange={(e) => setFromNumbers(e.target.value)}
            placeholder="Other numbers, comma separated"
          />
        </fieldset>
            </div>
            <div className={show("strategy")}>
        <div className="grid grid-cols-2 gap-3">
          <label className="block text-sm font-medium">
            Max attempts
            <input className={fieldStyles.field} inputMode="numeric" value={maxAttempts} onChange={(e) => setMaxAttempts(e.target.value)} />
          </label>
          <label className="block text-sm font-medium">
            Retry after (min)
            <input className={fieldStyles.field} inputMode="numeric" value={retryMinutes} onChange={(e) => setRetryMinutes(e.target.value)} />
          </label>
        </div>
        <div className="flex flex-wrap gap-2" aria-label="Retry backoff presets">
          {BACKOFF_CHOICES.map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setRetryMinutes(String(m))}
              className={`h-8 rounded-full border px-3 text-xs ${Number(retryMinutes) === m ? "border-primary bg-primary/10" : "border-border"}`}
            >
              {m >= 60 ? `${m / 60} h` : `${m} min`}
            </button>
          ))}
        </div>
        <div className="rounded-xl border border-border p-3 text-sm" aria-label="Attempt sequence">
          <p className="mb-1 text-xs font-medium text-muted-foreground">Attempt sequence for an unanswered contact</p>
          <p>
            {sequence.map((a, i) => (
              <span key={a.label}>
                {i > 0 && <span className="text-muted-foreground"> → {a.gap} → </span>}
                {a.label}
              </span>
            ))}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">{attemptSummary(Number(maxAttempts) || 1, Number(retryMinutes) || 0)}</p>
        </div>
        <div>
          <p className="text-sm font-medium">Pacing ratio</p>
          <div className="mt-1 flex gap-2" role="group" aria-label="Pacing ratio">
            {PACING_CHOICES.map((r) => (
              <button
                key={r}
                type="button"
                aria-pressed={pacingRatio === r}
                onClick={() => setPacingRatio(r)}
                className={`h-8 rounded-full border px-3 text-xs ${pacingRatio === r ? "border-primary bg-primary/10" : "border-border"}`}
              >
                {r}x
              </button>
            ))}
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            Dials up to {callSeats.toLocaleString()} calls at once ({maxConcurrency || 0} × {pacingRatio}) to cover calls that ring out. At
            higher ratios more people can answer at the same moment than your concurrency.
          </p>
        </div>
        <div className="space-y-2 text-sm">
          <label className="flex items-center gap-2 font-medium">
            <input type="checkbox" checked={windowOn} onChange={(e) => setWindowOn(e.target.checked)} />
            Narrow the calling hours
          </label>
          <p className="text-xs text-muted-foreground">
            Calls always stay within 09:00–21:00 in each recipient&apos;s own timezone. You can only make this shorter.
          </p>
          {windowOn && (
            <div className="grid grid-cols-2 gap-3">
              <input className={fieldStyles.field} aria-label="Window start" value={windowStart} onChange={(e) => setWindowStart(e.target.value)} />
              <input className={fieldStyles.field} aria-label="Window end" value={windowEnd} onChange={(e) => setWindowEnd(e.target.value)} />
            </div>
          )}
        </div>
            </div>
            <div className={show("limits")}>
        <label className="block text-sm font-medium">
          Calls at once
          <input className={fieldStyles.field} inputMode="numeric" value={maxConcurrency} onChange={(e) => setMaxConcurrency(e.target.value)} />
        </label>
        <label className="block text-sm font-medium">
          Max call duration (minutes, optional)
          <input
            className={fieldStyles.field}
            inputMode="decimal"
            value={maxCallMinutes}
            onChange={(e) => setMaxCallMinutes(e.target.value)}
            placeholder="Use the agent's own limit"
          />
          <span className="mt-1 block text-xs font-normal text-muted-foreground">
            Hangs up any call in this campaign after this long (10 seconds to 60 minutes).
          </span>
        </label>
        <label className="block text-sm font-medium">
          Start at (optional)
          <input type="datetime-local" className={fieldStyles.field} value={startAt} onChange={(e) => setStartAt(e.target.value)} />
          <span className="mt-1 block text-xs font-normal text-muted-foreground">
            In your local time. After you add recipients, press Schedule on the campaign page and it starts by itself.
          </span>
        </label>
        <label className="block text-sm font-medium">
          Daily call limit (optional)
          <input
            className={fieldStyles.field}
            inputMode="numeric"
            value={dailyCap}
            onChange={(e) => setDailyCap(e.target.value)}
            placeholder="No limit"
          />
          <span className="mt-1 block text-xs font-normal text-muted-foreground">
            Most calls placed per day, counting retries. The day starts at midnight India time. When it is reached the
            campaign waits and carries on by itself the next day.
          </span>
        </label>
            </div>
          </div>
          <aside className="space-y-4 rounded-2xl border border-border p-4 text-sm" aria-label="Campaign summary">
            <div>
              <p className="mb-2 text-xs font-medium uppercase text-muted-foreground">Launch readiness</p>
              <ul className="space-y-1">
                {readiness.map((item) => (
                  <li key={item.key} className="flex items-start gap-2" title={item.ok ? undefined : item.hint}>
                    {item.ok ? <CheckCircle2 className="mt-0.5 h-4 w-4 text-green-600" /> : <Circle className="mt-0.5 h-4 w-4 text-muted-foreground" />}
                    <span className={item.ok ? "" : "text-muted-foreground"}>{item.label}</span>
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <p className="mb-1 text-xs font-medium uppercase text-muted-foreground">Audience reach</p>
              <p>
                {reach.contacts.toLocaleString()} contacts across {reach.lists} {reach.lists === 1 ? "list" : "lists"}
              </p>
            </div>
            <dl className="space-y-1 text-xs">
              <div className="flex justify-between gap-2"><dt className="text-muted-foreground">Agent</dt><dd>{selectedAgent?.agent_name ?? "—"}</dd></div>
              <div className="flex justify-between gap-2"><dt className="text-muted-foreground">Caller IDs</dt><dd>{pickedNumbers.length + (fromNumbers.trim() ? 1 : 0) || "Any"}</dd></div>
              <div className="flex justify-between gap-2"><dt className="text-muted-foreground">Pacing</dt><dd>{pacingRatio}x</dd></div>
              <div className="flex justify-between gap-2"><dt className="text-muted-foreground">Retries</dt><dd>{Math.max(0, (Number(maxAttempts) || 1) - 1)}</dd></div>
              <div className="flex justify-between gap-2"><dt className="text-muted-foreground">Start</dt><dd>{startAt ? new Date(startAt).toLocaleString() : "Manual"}</dd></div>
              <div className="flex justify-between gap-2"><dt className="text-muted-foreground">Daily limit</dt><dd>{dailyCap.trim() ? `${Number(dailyCap).toLocaleString()} calls` : "No limit"}</dd></div>
              <div className="flex justify-between gap-2"><dt className="text-muted-foreground">Max call</dt><dd>{maxCallMinutes.trim() ? `${maxCallMinutes} min` : "Agent default"}</dd></div>
              <div className="flex justify-between gap-2"><dt className="text-muted-foreground">Calling hours</dt><dd>{windowOn ? `${windowStart}–${windowEnd}` : "09:00–21:00"}</dd></div>
            </dl>
          </aside>
        </div>
        {errors.length > 0 && (
          <ul role="alert" className="list-disc pl-5 text-sm text-red-600 dark:text-red-400">
            {errors.map((message) => (
              <li key={message}>{message}</li>
            ))}
          </ul>
        )}
        <div className="flex justify-between gap-3 pt-2">
          <button type="button" onClick={onClose} className="h-11 px-5 rounded-2xl border border-border text-sm">
            Cancel
          </button>
          <div className="flex gap-3">
            {step !== "basics" && (
              <button type="button" onClick={() => setStep(step === "limits" ? "strategy" : "basics")} className="h-11 px-5 rounded-2xl border border-border text-sm">
                Back
              </button>
            )}
            {step !== "limits" && (
              <button type="button" onClick={() => setStep(step === "basics" ? "strategy" : "limits")} className="h-11 px-5 rounded-2xl border border-border text-sm">
                {step === "basics" ? "Continue to strategy" : "Continue to review"}
              </button>
            )}
            <button
              type="button"
              onClick={submit}
              disabled={create.isPending}
              className="h-11 px-5 rounded-2xl bg-primary text-primary-foreground text-sm font-medium disabled:opacity-50 flex items-center gap-2"
            >
              {create.isPending && <Loader2 className="w-4 h-4 animate-spin" />}
              Create campaign
            </button>
          </div>
        </div>
      </div>
    </Modal>
  );
}
