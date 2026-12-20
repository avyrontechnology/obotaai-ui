"use client";

import { useState } from "react";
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
import { useAgents } from "@/services/api";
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
  const [fromNumbers, setFromNumbers] = useState("");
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
      from_numbers: fromNumbers
        .split(/[\s,]+/)
        .map((n) => n.trim())
        .filter(Boolean),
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
        <label className="block text-sm font-medium">
          Caller numbers (optional, comma separated)
          <input className={fieldStyles.field} value={fromNumbers} onChange={(e) => setFromNumbers(e.target.value)} placeholder="+9179…" />
        </label>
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
