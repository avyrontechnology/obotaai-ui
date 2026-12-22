"use client";

import { useState } from "react";
import { Loader2, Plus, Trash2, X } from "lucide-react";
import { Modal } from "@/components/common/modal";
import { fieldStyles } from "@/lib/field-styles";
import { notify } from "@/lib/notify";
import type { CampaignLead } from "@/lib/schemas/platform";
import { useAddLead, useUpdateLead } from "@/services/platform/lead-lists";

interface LeadEditDialogProps {
  open: boolean;
  onClose: () => void;
  listId: string;
  /** The lead being edited; omit to add a new one. */
  lead?: CampaignLead;
}

type FieldRow = { key: string; value: string };

function rowsFrom(lead?: CampaignLead): FieldRow[] {
  return Object.entries(lead?.custom_fields ?? {}).map(([key, value]) => ({ key, value: String(value ?? "") }));
}

/** Add a lead or edit one: phone, name and any number of custom fields (add new ones, rename, remove). */
export function LeadEditDialog({ open, onClose, listId, lead }: LeadEditDialogProps) {
  // The parent remounts this dialog (key) per lead, so initial state is read once from props.
  const [phone, setPhone] = useState(lead?.phone ?? "");
  const [name, setName] = useState(lead?.name ?? "");
  const [rows, setRows] = useState<FieldRow[]>(() => rowsFrom(lead));
  const add = useAddLead(listId);
  const update = useUpdateLead(listId);
  const pending = add.isPending || update.isPending;
  const editing = !!lead;

  const keys = rows.map((row) => row.key.trim()).filter(Boolean);
  const duplicateKey = keys.find((key, index) => keys.indexOf(key) !== index);
  const canSave = phone.trim().length > 0 && !duplicateKey && !pending;

  const setRow = (index: number, patch: Partial<FieldRow>) =>
    setRows((current) => current.map((row, i) => (i === index ? { ...row, ...patch } : row)));

  const save = async () => {
    const custom_fields: Record<string, string> = {};
    for (const row of rows) if (row.key.trim()) custom_fields[row.key.trim()] = row.value;
    try {
      if (lead) {
        await update.mutateAsync({ leadId: lead.lead_id, input: { phone: phone.trim(), name: name.trim() || null, custom_fields } });
        notify.success("Lead updated");
      } else {
        await add.mutateAsync({ phone: phone.trim(), name: name.trim() || null, custom_fields });
        notify.success("Lead added");
      }
      onClose();
    } catch (e) {
      notify.error(editing ? "Could not update the lead" : "Could not add the lead", e);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      label={editing ? "Edit lead" : "Add lead"}
      className="max-w-xl p-0"
      header={
        <div className="flex items-center justify-between p-6 pb-4 border-b border-border sticky top-0 bg-card z-10">
          <h3 className="text-xl font-semibold tracking-tight text-foreground">{editing ? "Edit lead" : "Add lead"}</h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close lead editor"
            className="p-2 rounded-xl text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      }
    >
      <div className="p-6 space-y-5">
        <label className="flex flex-col gap-1.5">
          <span className="text-xs font-mono uppercase tracking-widest text-muted-foreground">Phone</span>
          <input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+91 98765 43210" className={fieldStyles.field} />
        </label>
        <label className="flex flex-col gap-1.5">
          <span className="text-xs font-mono uppercase tracking-widest text-muted-foreground">Name</span>
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Optional" className={fieldStyles.field} />
        </label>

        <div className="space-y-2">
          <span className="text-xs font-mono uppercase tracking-widest text-muted-foreground">Custom fields</span>
          {rows.map((row, index) => (
            <div key={index} className="flex items-center gap-2">
              <input
                value={row.key}
                onChange={(e) => setRow(index, { key: e.target.value })}
                placeholder="Field name, e.g. city"
                aria-label={`Field name ${index + 1}`}
                className={fieldStyles.field}
              />
              <input
                value={row.value}
                onChange={(e) => setRow(index, { value: e.target.value })}
                placeholder="Value"
                aria-label={`Field value ${index + 1}`}
                className={fieldStyles.field}
              />
              <button
                type="button"
                onClick={() => setRows((current) => current.filter((_, i) => i !== index))}
                aria-label={`Remove field ${index + 1}`}
                className="p-2 rounded-xl text-muted-foreground hover:text-destructive hover:bg-muted shrink-0"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))}
          <button
            type="button"
            onClick={() => setRows((current) => [...current, { key: "", value: "" }])}
            className="inline-flex items-center gap-1.5 text-sm text-primary hover:underline underline-offset-4"
          >
            <Plus className="w-4 h-4" aria-hidden="true" /> Add field
          </button>
          {duplicateKey && <p className="text-xs text-destructive">“{duplicateKey}” is used twice.</p>}
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <button type="button" onClick={onClose} className="h-11 px-5 rounded-2xl border border-border text-sm">
            Cancel
          </button>
          <button
            type="button"
            disabled={!canSave}
            onClick={save}
            className="h-11 px-6 rounded-2xl bg-primary text-primary-foreground text-sm font-medium flex items-center gap-2 disabled:opacity-50"
          >
            {pending && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
            {editing ? "Save changes" : "Add lead"}
          </button>
        </div>
      </div>
    </Modal>
  );
}
