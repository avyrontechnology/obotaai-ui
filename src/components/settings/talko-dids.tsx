"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { AlertCircle, Loader2, PhoneForwarded, PhoneOff, PlugZap, RefreshCw } from "lucide-react";
import { useAgents } from "@/services/api";
import {
  useAssignPhoneNumber,
  useCreatePhoneNumber,
  usePhoneNumbers,
  useUnassignPhoneNumber,
} from "@/services/platform/phone-numbers";
import { useRefreshTalkoPartnerDids, useTalkoPartners } from "@/services/platform/talko-partners";
import { didDigits } from "@/lib/did";
import { SectionHeader } from "@/components/common/section-header";
import type { TalkoPartner } from "@/lib/schemas/platform";

const SELECT_CLASS =
  "h-9 px-2 w-full max-w-[240px] bg-muted/50 border border-border rounded-xl text-xs text-foreground truncate focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ember-400/50";

/** Every DID Talko allocated to the connected partners, with map / unmap to an agent. */
export function TalkoDids() {
  const { data: partners, isLoading } = useTalkoPartners();
  const { data: numbers } = usePhoneNumbers();
  const { data: agents } = useAgents();
  const createNumber = useCreatePhoneNumber();
  const assignNumber = useAssignPhoneNumber();
  const unassignNumber = useUnassignPhoneNumber();
  const refresh = useRefreshTalkoPartnerDids();

  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const agentNames = useMemo(() => new Map((agents ?? []).map((a) => [a.agent_id, a.agent_name])), [agents]);
  const inventory = useMemo(() => new Map((numbers ?? []).map((n) => [didDigits(n.number), n])), [numbers]);

  const map = async (partner: TalkoPartner, did: string, agentId: string) => {
    setError(null);
    setBusy(did);
    try {
      const existing = inventory.get(didDigits(did));
      if (!agentId) {
        if (existing) await unassignNumber.mutateAsync(existing.number_id);
        return;
      }
      // A Talko DID only becomes routable once it is in the inventory; add it on first map.
      const row = existing ?? (await createNumber.mutateAsync({ number: did, provider: "talko", country: "IN" }));
      await assignNumber.mutateAsync({
        id: row.number_id,
        agent_id: agentId,
        talko_partner_id: partner.partner_id,
        talko_vendor_config_id: partner.vendor_config_id ?? undefined,
      });
    } catch {
      setError(`Could not update ${did}. Try again.`);
    } finally {
      setBusy(null);
    }
  };

  if (isLoading) {
    return (
      <div className="flex items-center gap-2 text-sm text-muted-foreground" role="status">
        <Loader2 className="w-4 h-4 animate-spin motion-reduce:animate-none" aria-hidden="true" /> Loading Talko numbers…
      </div>
    );
  }

  if (!partners || partners.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-border p-10 text-center text-sm text-muted-foreground">
        No Talko account is connected yet.{" "}
        <Link href="/numbers" className="underline underline-offset-2">
          Connect Talko on the Phone Numbers tab
        </Link>
        , then your allocated numbers show here.
      </div>
    );
  }

  return (
    <div className="space-y-6 min-w-0">
      {error && (
        <div role="alert" className="flex items-center gap-2 text-sm text-red-600 dark:text-red-400">
          <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" /> {error}
        </div>
      )}
      {partners.map((partner) => (
        <section key={partner.partner_id} className="rounded-2xl border border-border bg-card p-5 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <SectionHeader
              title={partner.display_name || "Talko account"}
              description="Numbers Talko has allocated to this account. Map one to an agent to route its inbound calls."
            />
            <button
              onClick={() => void refresh.mutateAsync(partner.partner_id)}
              aria-label={`Refresh numbers for ${partner.display_name || "Talko account"}`}
              className="p-2 rounded-xl text-muted-foreground hover:text-foreground hover:bg-accent transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ember-400/50"
            >
              <RefreshCw className={refresh.isPending ? "w-4 h-4 animate-spin" : "w-4 h-4"} aria-hidden="true" />
            </button>
          </div>

          {partner.dids.length === 0 ? (
            <p className="text-sm text-muted-foreground">Talko has not allocated any numbers to this account yet.</p>
          ) : (
            <ul className="divide-y divide-border">
              {partner.dids.map((did) => {
                const row = inventory.get(didDigits(did));
                const agentId = row?.assigned_agent_id ?? "";
                const mapped = !!agentId;
                const agentName = agentNames.get(agentId) ?? (agentId ? `${agentId.slice(0, 8)}…` : "");
                return (
                  <li key={did} className="grid grid-cols-1 sm:grid-cols-12 items-center gap-3 py-3">
                    <div className="sm:col-span-4 flex items-center gap-3 min-w-0">
                      {mapped ? (
                        <PhoneForwarded className="w-4 h-4 text-emerald-600 shrink-0" aria-hidden="true" />
                      ) : (
                        <PhoneOff className="w-4 h-4 text-muted-foreground shrink-0" aria-hidden="true" />
                      )}
                      <span className="font-mono text-sm truncate" title={did}>
                        {did}
                      </span>
                    </div>
                    <div className="sm:col-span-5 min-w-0">
                      <select
                        value={agentId}
                        disabled={busy === did}
                        onChange={(event) => void map(partner, did, event.target.value)}
                        aria-label={`Agent for ${did}`}
                        className={SELECT_CLASS}
                      >
                        <option value="">Not mapped</option>
                        {(agents ?? []).map((agent) => (
                          <option key={agent.agent_id} value={agent.agent_id}>
                            {agent.agent_name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="sm:col-span-3 flex items-center gap-2 sm:justify-end min-w-0">
                      {busy === did && <Loader2 className="w-4 h-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />}
                      {mapped ? (
                        <>
                          <span className="flex items-center gap-1 text-[11px] text-emerald-700 dark:text-emerald-400 min-w-0">
                            <PlugZap className="w-3 h-3 shrink-0" aria-hidden="true" />
                            <Link href={`/agents/${agentId}`} className="truncate hover:underline" title={agentName}>
                              {agentName}
                            </Link>
                          </span>
                          <button
                            onClick={() => void map(partner, did, "")}
                            disabled={busy === did}
                            aria-label={`Unmap ${did}`}
                            className="px-3 h-8 rounded-xl border border-border text-xs hover:bg-accent transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ember-400/50"
                          >
                            Unmap
                          </button>
                        </>
                      ) : (
                        <span className="text-[11px] text-muted-foreground">Not mapped</span>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      ))}
    </div>
  );
}
