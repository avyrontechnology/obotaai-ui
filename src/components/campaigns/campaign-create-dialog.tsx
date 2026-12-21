"use client";

import { useMemo, useState } from "react";
import { Loader2 } from "lucide-react";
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
import { useAgents } from "@/services/api";
import { usePhoneNumbers } from "@/services/platform/phone-numbers";
import { useTalkoPartners } from "@/services/platform/talko-partners";
import { useCreateCampaign } from "@/services/platform/campaigns";

interface Props {
  open: boolean;
  onClose: () => void;
}

const PURPOSE_HELP: Record<CampaignPurpose, string> = {
  promotional: "Marketing calls. Every recipient needs consent_source and consent_at in the CSV, or they are skipped.",
  transactional: "Calls about something the person asked for (orders, bookings).",
  service: "Reminders and account service calls.",
};

export function CampaignCreateDialog({ open, onClose }: Props) {
  const router = useRouter();
  const { data: agents } = useAgents();
  const create = useCreateCampaign();
  const [name, setName] = useState("");
  const [agentId, setAgentId] = useState("");
  const [purpose, setPurpose] = useState<CampaignPurpose>("service");
  const [maxConcurrency, setMaxConcurrency] = useState("20");
  const [maxAttempts, setMaxAttempts] = useState("3");
  const [retryMinutes, setRetryMinutes] = useState("30");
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
    setErrors([]);
    try {
      const campaign = await create.mutateAsync(parsed.data);
      notify.success("Campaign created", { description: "Upload recipients, then start it." });
      onClose();
      router.push(`/campaigns/${campaign.campaign_id}`);
    } catch (error) {
      notify.error("Could not create the campaign", error);
    }
  };

  return (
    <Modal open={open} onClose={onClose} label="Create campaign" title="New campaign" className="max-w-xl">
      <div className="space-y-4 p-1">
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
        <div className="grid grid-cols-3 gap-3">
          <label className="block text-sm font-medium">
            Calls at once
            <input className={fieldStyles.field} inputMode="numeric" value={maxConcurrency} onChange={(e) => setMaxConcurrency(e.target.value)} />
          </label>
          <label className="block text-sm font-medium">
            Max attempts
            <input className={fieldStyles.field} inputMode="numeric" value={maxAttempts} onChange={(e) => setMaxAttempts(e.target.value)} />
          </label>
          <label className="block text-sm font-medium">
            Retry after (min)
            <input className={fieldStyles.field} inputMode="numeric" value={retryMinutes} onChange={(e) => setRetryMinutes(e.target.value)} />
          </label>
        </div>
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
        {errors.length > 0 && (
          <ul role="alert" className="list-disc pl-5 text-sm text-red-600 dark:text-red-400">
            {errors.map((message) => (
              <li key={message}>{message}</li>
            ))}
          </ul>
        )}
        <div className="flex justify-end gap-3 pt-2">
          <button type="button" onClick={onClose} className="h-11 px-5 rounded-2xl border border-border text-sm">
            Cancel
          </button>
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
    </Modal>
  );
}
