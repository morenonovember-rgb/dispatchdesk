"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import {
  Button,
  Dialog,
  ErrorBanner,
  ExceptionSeverityBadge,
  ExceptionStatusBadge,
  Select,
  Textarea,
  type SelectOption,
} from "@/components/ui";
import {
  EXCEPTION_SEVERITIES,
  EXCEPTION_STATUSES,
  updateExceptionSchema,
} from "@/contracts/api";
import type { ExceptionSeverity, ExceptionStatus } from "@/types/database";
import type { DeliveryException } from "@/types/domain";
import { updateException } from "./api";

const STATUS_LABELS: Record<ExceptionStatus, string> = {
  open: "Open",
  investigating: "Investigating",
  escalated: "Escalated",
  resolved: "Resolved",
};

const SEVERITY_LABELS: Record<ExceptionSeverity, string> = {
  low: "Low",
  medium: "Medium",
  high: "High",
  critical: "Critical",
};

export interface ExceptionResolveDialogProps {
  exception: DeliveryException | null;
  open: boolean;
  onClose: () => void;
  onUpdated: (updated: DeliveryException) => void;
  readOnly?: boolean;
}

export function ExceptionResolveDialog({
  exception,
  open,
  onClose,
  onUpdated,
  readOnly = false,
}: ExceptionResolveDialogProps) {
  const [status, setStatus] = useState<ExceptionStatus>("open");
  const [severity, setSeverity] = useState<ExceptionSeverity>("medium");
  const [resolutionNotes, setResolutionNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [notesError, setNotesError] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !exception) return;
    setStatus(exception.status);
    setSeverity(exception.severity);
    setResolutionNotes(exception.resolution_notes ?? "");
    setFormError(null);
    setNotesError(null);
  }, [open, exception]);

  const statusOptions: SelectOption[] = EXCEPTION_STATUSES.map((s) => ({
    value: s,
    label: STATUS_LABELS[s],
  }));

  const severityOptions: SelectOption[] = EXCEPTION_SEVERITIES.map((sev) => ({
    value: sev,
    label: SEVERITY_LABELS[sev],
  }));

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!exception || readOnly) return;

    setFormError(null);
    setNotesError(null);

    const trimmedNotes = resolutionNotes.trim();
    if (status === "resolved" && trimmedNotes.length < 3) {
      setNotesError(
        "Resolution notes (at least 3 characters) are required to resolve an exception.",
      );
      return;
    }

    const parsed = updateExceptionSchema.safeParse({
      status,
      severity,
      resolution_notes: trimmedNotes.length > 0 ? trimmedNotes : null,
    });

    if (!parsed.success) {
      const noteIssue = parsed.error.issues.find(
        (issue) => issue.path[0] === "resolution_notes",
      );
      if (noteIssue) {
        setNotesError(noteIssue.message);
      }
      setFormError(
        parsed.error.issues[0]?.message ?? "Please review the form inputs.",
      );
      return;
    }

    setSubmitting(true);
    try {
      const updated = await updateException(exception.id, parsed.data);
      onUpdated(updated);
      onClose();
    } catch (err: unknown) {
      setFormError(
        err instanceof Error ? err.message : "Failed to update exception.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={readOnly ? "Exception Details" : "Manage Delivery Exception"}
      description={
        exception
          ? exception.shipment_tracking_number
            ? `Shipment ${exception.shipment_tracking_number}`
            : `Shipment ID ${exception.shipment_id}`
          : undefined
      }
      size="lg"
    >
      {exception && (
        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          {formError && (
            <ErrorBanner
              message={formError}
              onDismiss={() => setFormError(null)}
            />
          )}

          <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-slate-900">
                {exception.title}
              </h3>
              <div className="flex items-center gap-2">
                <ExceptionSeverityBadge severity={exception.severity} />
                <ExceptionStatusBadge status={exception.status} />
              </div>
            </div>
            <p className="mt-2 text-sm text-slate-700 whitespace-pre-wrap">
              {exception.description}
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
              <span>
                Shipment:{" "}
                <Link
                  href={`/shipments/${exception.shipment_id}`}
                  className="font-medium text-[#0f2942] underline decoration-slate-300 underline-offset-2 hover:decoration-[#0f2942]"
                >
                  {exception.shipment_tracking_number ?? exception.shipment_id}
                </Link>
              </span>
              {exception.shipment_carrier_name && (
                <span>Carrier: {exception.shipment_carrier_name}</span>
              )}
              <span>
                Reported:{" "}
                {new Date(exception.created_at).toLocaleString("en-US", {
                  dateStyle: "medium",
                  timeStyle: "short",
                })}
              </span>
              {exception.resolved_at && (
                <span>
                  Resolved:{" "}
                  {new Date(exception.resolved_at).toLocaleString("en-US", {
                    dateStyle: "medium",
                    timeStyle: "short",
                  })}
                </span>
              )}
            </div>
          </div>

          {readOnly ? (
            <div className="space-y-2">
              <h4 className="text-xs font-medium text-slate-800">
                Resolution Notes
              </h4>
              <p className="rounded-md border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 whitespace-pre-wrap">
                {exception.resolution_notes && exception.resolution_notes.trim()
                  ? exception.resolution_notes
                  : "No resolution notes recorded yet."}
              </p>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Select
                  label="Status"
                  value={status}
                  onChange={(e) => {
                    setStatus(e.target.value as ExceptionStatus);
                    setNotesError(null);
                  }}
                  options={statusOptions}
                  required
                />

                <Select
                  label="Severity"
                  value={severity}
                  onChange={(e) =>
                    setSeverity(e.target.value as ExceptionSeverity)
                  }
                  options={severityOptions}
                  required
                />
              </div>

              <Textarea
                label="Resolution Notes"
                hint={
                  status === "resolved"
                    ? "Required (minimum 3 characters) when marking an exception as resolved."
                    : "Optional progress notes or carrier follow-up summary."
                }
                value={resolutionNotes}
                onChange={(e) => {
                  setResolutionNotes(e.target.value);
                  if (notesError) setNotesError(null);
                }}
                placeholder="Document carrier resolution, revised ETA, claim reference, or customer confirmation."
                rows={4}
                error={notesError ?? undefined}
                required={status === "resolved"}
              />
            </>
          )}

          <div className="flex items-center justify-end gap-2 border-t border-slate-200 pt-4">
            <Button
              type="button"
              variant="secondary"
              onClick={onClose}
              disabled={submitting}
            >
              {readOnly ? "Close" : "Cancel"}
            </Button>
            {!readOnly && (
              <Button type="submit" variant="primary" loading={submitting}>
                Save Changes
              </Button>
            )}
          </div>
        </form>
      )}
    </Dialog>
  );
}
