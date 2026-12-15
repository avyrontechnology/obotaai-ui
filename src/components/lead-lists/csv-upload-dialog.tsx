"use client";

import { useMemo, useRef, useState } from "react";
import { AlertCircle, FileUp, Loader2, Upload, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { parseCsv, type ParsedCsv } from "@/lib/csv";
import { Modal } from "@/components/common/modal";
import { fieldStyles } from "@/lib/field-styles";
import { useUploadLeadListCsv } from "@/services/platform/lead-lists";
import { minRoleFor, useCan } from "@/lib/rbac";
import { cn } from "@/lib/utils";

interface CsvUploadDialogProps {
  open: boolean;
  onClose: () => void;
}

function guessPhoneColumn(headers: string[]): string {
  const match = headers.find((header) => /phone|number|mobile|tel/i.test(header));
  return match ?? headers[0] ?? "";
}

export function CsvUploadDialog({ open, onClose }: CsvUploadDialogProps) {
  const router = useRouter();
  const upload = useUploadLeadListCsv();
  const fileRef = useRef<HTMLInputElement>(null);
  const canWrite = useCan("leadLists.write");

  const [name, setName] = useState("");
  const [rawFile, setRawFile] = useState<File | null>(null);
  const [csv, setCsv] = useState<ParsedCsv | null>(null);
  const [fileName, setFileName] = useState("");
  const [parseError, setParseError] = useState<string | null>(null);
  const [phoneColumn, setPhoneColumn] = useState("");
  const [mappedColumns, setMappedColumns] = useState<Record<string, string>>({});
  const [duplicateOption, setDuplicateOption] = useState<"skip" | "overwrite" | "clone">("skip");

  const preview = useMemo(() => {
    if (!csv || !phoneColumn) return { ready: 0, skipped: 0 };
    let ready = 0;
    let skipped = 0;
    for (const row of csv.rows) {
      if ((row[phoneColumn] ?? "").trim()) ready += 1;
      else skipped += 1;
    }
    return { ready, skipped };
  }, [csv, phoneColumn]);

  const fieldMapping = useMemo(() => {
    if (!phoneColumn) return {};
    const mapping: Record<string, string> = { [phoneColumn]: "phone" };
    for (const [column, target] of Object.entries(mappedColumns)) {
      if (column !== phoneColumn && target.trim()) mapping[column] = target.trim();
    }
    return mapping;
  }, [phoneColumn, mappedColumns]);

  const reset = () => {
    setName("");
    setRawFile(null);
    setCsv(null);
    setFileName("");
    setParseError(null);
    setPhoneColumn("");
    setMappedColumns({});
    setDuplicateOption("skip");
  };

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    setParseError(null);
    try {
      const parsed = parseCsv(await file.text());
      setCsv(parsed);
      setRawFile(file);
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
      setRawFile(null);
      setFileName("");
      setParseError(error instanceof Error ? error.message : "Could not parse CSV");
    }
  };

  const canSubmit = canWrite && name.trim().length > 0 && !!rawFile && !!phoneColumn && preview.ready > 0 && !upload.isPending;

  const handleSubmit = async () => {
    if (!canSubmit || !rawFile) return;
    try {
      const created = await upload.mutateAsync({ name: name.trim(), file: rawFile, fieldMapping, duplicateOption });
      reset();
      onClose();
      router.push(`/lead-lists/${created.list_id}`);
    } catch {
      // Surfaced via upload.error below.
    }
  };

  return (
    <Modal
      open={open}
      onClose={() => {
        reset();
        onClose();
      }}
      label="Upload lead list"
      className="max-w-2xl p-0"
      header={
        <div className="flex items-center justify-between p-6 pb-4 border-b border-border sticky top-0 bg-card z-10">
          <div>
            <p className="text-xs font-mono uppercase tracking-widest text-muted-foreground mb-1">New lead list</p>
            <h3 className="text-xl font-semibold tracking-tight text-foreground">Upload CSV</h3>
          </div>
          <button
            onClick={() => {
              reset();
              onClose();
            }}
            aria-label="Close lead list uploader"
            className="p-2 rounded-xl text-muted-foreground hover:text-foreground hover:bg-muted transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ember-400/50"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      }
    >
      <div className="p-6 space-y-6">
        <label className="flex flex-col gap-1.5">
          <span className="text-xs font-mono uppercase tracking-widest text-muted-foreground">List name</span>
          <input
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="Diwali leads"
            className={fieldStyles.field}
          />
        </label>

        <div>
          <span className="text-xs font-mono uppercase tracking-widest text-muted-foreground">CSV file</span>
          <button
            onClick={() => fileRef.current?.click()}
            className="mt-2 w-full flex items-center justify-center gap-2 min-h-24 px-4 py-3 rounded-2xl border border-dashed border-border bg-muted/40 hover:bg-muted/70 transition-colors text-sm text-muted-foreground text-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ember-400/50 motion-reduce:transition-none"
          >
            <FileUp className="w-5 h-5 shrink-0" />
            <span className="truncate" title={fileName || undefined}>{fileName || "Upload CSV — phone,name,…"}</span>
          </button>
          <input
            ref={fileRef}
            type="file"
            accept=".csv,text/csv"
            className="hidden"
            aria-label="Upload lead list CSV"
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

        {csv && (
          <div className="space-y-4 rounded-2xl border border-border bg-muted/40 p-4">
            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-mono uppercase tracking-widest text-muted-foreground">Phone column</span>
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
                Column mapping (blank to skip a column)
              </span>
              <div className="mt-2 space-y-2">
                {csv.headers
                  .filter((header) => header !== phoneColumn)
                  .map((header) => (
                    <div key={header} className="flex items-center gap-2">
                      <span className="flex-1 min-w-0 font-mono text-xs text-muted-foreground truncate" title={header}>
                        {header}
                      </span>
                      <span className="text-xs text-muted-foreground shrink-0">→</span>
                      <input
                        value={mappedColumns[header] ?? ""}
                        onChange={(event) => setMappedColumns((prev) => ({ ...prev, [header]: event.target.value }))}
                        placeholder="target field (e.g. name)"
                        aria-label={`Target field for ${header}`}
                        className={cn(fieldStyles.field, "h-9 font-mono text-xs flex-1 min-w-0")}
                      />
                    </div>
                  ))}
              </div>
            </div>
            <p className="text-xs text-muted-foreground">
              {preview.ready} leads ready
              {preview.skipped > 0 && ` · ${preview.skipped} rows skipped (no number)`}
            </p>
          </div>
        )}

        <label className="flex flex-col gap-1.5">
          <span className="text-xs font-mono uppercase tracking-widest text-muted-foreground">
            Duplicate phones within this file
          </span>
          <select
            value={duplicateOption}
            onChange={(event) => setDuplicateOption(event.target.value as "skip" | "overwrite" | "clone")}
            aria-label="Duplicate handling"
            className={fieldStyles.field}
          >
            <option value="skip">Skip — keep the first row</option>
            <option value="overwrite">Overwrite — keep the last row</option>
            <option value="clone">Clone — keep every row</option>
          </select>
        </label>

        {upload.isError && (
          <p role="alert" className="flex items-center gap-2 text-sm text-red-700 dark:text-red-400">
            <AlertCircle className="w-4 h-4 shrink-0" />{" "}
            {upload.error instanceof Error && upload.error.message
              ? upload.error.message
              : "Failed to upload the CSV. Check the backend and retry."}
          </p>
        )}

        <button
          onClick={handleSubmit}
          disabled={!canSubmit}
          title={canWrite ? undefined : `Requires ${minRoleFor("leadLists.write")} role`}
          className="w-full h-12 rounded-2xl bg-primary text-primary-foreground font-semibold text-sm transition-all hover:bg-primary/90 disabled:opacity-50 flex items-center justify-center gap-2 shadow-lg shadow-primary/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ember-400/50 motion-reduce:transition-none"
        >
          {upload.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
          Create lead list{preview.ready > 0 && ` · ${preview.ready} leads`}
        </button>
      </div>
    </Modal>
  );
}
