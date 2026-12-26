"use client";

import { useEffect, useState, type FormEvent } from "react";
import {
  Button,
  Dialog,
  ErrorBanner,
  Input,
  Select,
  Textarea,
  type SelectOption,
} from "@/components/ui";
import {
  EXCEPTION_SEVERITIES,
  EXCEPTION_TYPES,
  createExceptionSchema,
} from "@/contracts/api";
import type { ExceptionSeverity, ExceptionType } from "@/types/database";
import type { DeliveryException, Shipment } from "@/types/domain";
import { createException, fetchShipmentsForSelect } from "./api";

const EXCEPTION_TYPE_LABELS: Record<ExceptionType, string> = {
  delay: "Delay",
  damaged: "Damaged",
  lost: "Lost",
  customs_hold: "Customs Hold",
  address_issue: "Address Issue",
  weather: "Weather",
  refused: "Refused",
  other: "Other",
};

const EXCEPTION_SEVERITY_LABELS: Record<ExceptionSeverity, string> = {
  low: "Low",
  medium: "Medium",
  high: "High",
  critical: "Critical",
};

export interface ExceptionFormDialogProps {
  open: boolean;
  onClose: () => void;
  onCreated: (created: DeliveryException) => void;
  defaultShipmentId?: string;
}

export function ExceptionFormDialog({
  open,
  onClose,
  onCreated,
  defaultShipmentId = "",
}: ExceptionFormDialogProps) {
  const [shipments, setShipments] = useState<Shipment[]>([]);
  const [loadingShipments, setLoadingShipments] = useState(false);

  const [shipmentId, setShipmentId] = useState(defaultShipmentId);
  const [exceptionType, setExceptionType] = useState<ExceptionType>("delay");
  const [severity, setSeverity] = useState<ExceptionSeverity>("medium");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!open) return;

    let cancelled = false;
    setShipmentId(defaultShipmentId);
    setExceptionType("delay");
    setSeverity("medium");
    setTitle("");
    setDescription("");
    setFormError(null);
    setFieldErrors({});
    setLoadingShipments(true);

    fetchShipmentsForSelect()
      .then((items) => {
        if (cancelled) return;
        setShipments(items);
        if (!defaultShipmentId && items.length > 0) {
          setShipmentId(items[0].id);
        }
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        const message =
          err instanceof Error
            ? err.message
            : "Unable to load shipments for selection.";
        setFormError(message);
      })
      .finally(() => {
        if (!cancelled) {
          setLoadingShipments(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [open, defaultShipmentId]);

  const shipmentOptions: SelectOption[] = shipments.map((shipment) => ({
    value: shipment.id,
    label: `${shipment.tracking_number} — ${shipment.carrier_name} (${shipment.consignee_name})`,
  }));

  const typeOptions: SelectOption[] = EXCEPTION_TYPES.map((type) => ({
    value: type,
    label: EXCEPTION_TYPE_LABELS[type],
  }));

  const severityOptions: SelectOption[] = EXCEPTION_SEVERITIES.map((sev) => ({
    value: sev,
    label: EXCEPTION_SEVERITY_LABELS[sev],
  }));

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);
    setFieldErrors({});

    const parsed = createExceptionSchema.safeParse({
      shipment_id: shipmentId,
      exception_type: exceptionType,
      severity,
      title,
      description,
    });

    if (!parsed.success) {
      const nextErrors: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[0];
        if (typeof key === "string" && !nextErrors[key]) {
          nextErrors[key] = issue.message;
        }
      }
      setFieldErrors(nextErrors);
      setFormError("Please fix the highlighted fields and try again.");
      return;
    }

    setSubmitting(true);
    try {
      const created = await createException(parsed.data);
      onCreated(created);
      onClose();
    } catch (err: unknown) {
      setFormError(
        err instanceof Error ? err.message : "Failed to report exception.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Report Delivery Exception"
      description="Log a delay, damage, customs hold, or other disruption against an active shipment."
      size="lg"
    >
      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        {formError && (
          <ErrorBanner
            message={formError}
            onDismiss={() => setFormError(null)}
          />
        )}

        <Select
          label="Shipment"
          value={shipmentId}
          onChange={(e) => setShipmentId(e.target.value)}
          options={shipmentOptions}
          placeholder={
            loadingShipments ? "Loading shipments..." : "Select a shipment"
          }
          disabled={loadingShipments || shipments.length === 0}
          error={fieldErrors.shipment_id}
          required
        />

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Select
            label="Exception Type"
            value={exceptionType}
            onChange={(e) => setExceptionType(e.target.value as ExceptionType)}
            options={typeOptions}
            error={fieldErrors.exception_type}
            required
          />

          <Select
            label="Severity"
            value={severity}
            onChange={(e) => setSeverity(e.target.value as ExceptionSeverity)}
            options={severityOptions}
            error={fieldErrors.severity}
            required
          />
        </div>

        <Input
          label="Title"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="e.g., Carrier hub weather delay in Memphis"
          error={fieldErrors.title}
          required
        />

        <Textarea
          label="Description"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Provide details on what occurred, affected freight, and immediate carrier guidance."
          rows={4}
          error={fieldErrors.description}
          required
        />

        <div className="flex items-center justify-end gap-2 border-t border-slate-200 pt-4">
          <Button
            type="button"
            variant="secondary"
            onClick={onClose}
            disabled={submitting}
          >
            Cancel
          </Button>
          <Button
            type="submit"
            variant="primary"
            loading={submitting}
            disabled={loadingShipments || shipments.length === 0}
          >
            Report Exception
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
