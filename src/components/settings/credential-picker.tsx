"use client";

import { memo } from "react";
import { useController, useFormContext } from "react-hook-form";
import { fieldStyles } from "@/lib/field-styles";
import { cn } from "@/lib/utils";
import { usePartnerCredentials } from "@/services/platform/mcp";

interface CredentialPickerProps {
  name: string;
  className?: string;
  /** Rendered as the empty option, e.g. "No credential" vs "Keep current". */
  emptyLabel?: string;
}

/**
 * Select bound to a `credential_id` form field, sourced from the same
 * `PartnerCredential` rows the Integrations settings page manages
 * (`usePartnerCredentials`, `GET /partner-credentials`) — never the raw
 * secret, only `{id, provider, credential_type}` metadata.
 *
 * Mirrors Makunai's `CredentialPicker` embedded in its tool edit form: this
 * is the *attachment* picker only, not credential management (that stays on
 * the Integrations page). Reads `control` via `useFormContext` (the parent
 * form must render inside a `FormProvider`) and is `memo`-wrapped, matching
 * `JsonTextField`'s exact shape — an unwrapped plain function export here
 * trips the `react-hooks/refs` lint rule on every `field.*` read below.
 */
export const CredentialPicker = memo(function CredentialPicker({
  name,
  className,
  emptyLabel = "No credential",
}: CredentialPickerProps) {
  const { control } = useFormContext();
  const { field } = useController({ name, control });
  const { data: credentials, isLoading } = usePartnerCredentials();
  const value = (field.value as string | null | undefined) ?? "";
  const handleChange = (event: React.ChangeEvent<HTMLSelectElement>) => {
    field.onChange(event.target.value === "" ? undefined : event.target.value);
  };

  return (
    <select
      name={field.name}
      ref={field.ref}
      value={value}
      onChange={handleChange}
      onBlur={field.onBlur}
      disabled={isLoading}
      aria-label="Tool credential"
      className={cn(fieldStyles.fieldSm, "min-w-0", className)}
    >
      <option value="">{isLoading ? "Loading credentials…" : emptyLabel}</option>
      {(credentials ?? []).map((credential) => (
        <option key={credential.id} value={credential.id}>
          {credential.provider} · {credential.credential_type}
        </option>
      ))}
    </select>
  );
});
