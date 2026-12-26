"use client";

import { useState, type FormEvent } from "react";
import {
  SERVICE_LEVELS,
  SHIPMENT_STATUSES,
  createShipmentSchema,
  type CreateShipmentInput,
} from "@/contracts/api";
import type { ShipmentStatus } from "@/types/database";
import type { Address, Shipment } from "@/types/domain";
import {
  Button,
  Dialog,
  ErrorBanner,
  Input,
  Select,
  type SelectOption,
} from "@/components/ui";
import { createShipment, updateShipment } from "./api";

export interface ShipmentFormDialogProps {
  open: boolean;
  onClose: () => void;
  shipment?: Shipment | null;
  onSaved: (shipment: Shipment) => void;
}

const SERVICE_LEVEL_LABELS: Record<(typeof SERVICE_LEVELS)[number], string> = {
  standard: "Standard",
  priority: "Priority",
  expedited: "Expedited",
  overnight: "Overnight",
  freight_ltl: "Freight (LTL)",
  freight_ftl: "Freight (FTL)",
};

const SHIPMENT_STATUS_LABELS: Record<ShipmentStatus, string> = {
  draft: "Draft",
  booked: "Booked",
  in_transit: "In Transit",
  out_for_delivery: "Out for Delivery",
  delivered: "Delivered",
  exception: "Exception",
  cancelled: "Cancelled",
};

const SERVICE_LEVEL_OPTIONS: SelectOption[] = SERVICE_LEVELS.map((value) => ({
  value,
  label: SERVICE_LEVEL_LABELS[value],
}));

const SHIPMENT_STATUS_OPTIONS: SelectOption[] = SHIPMENT_STATUSES.map(
  (value) => ({
    value,
    label: SHIPMENT_STATUS_LABELS[value],
  }),
);

interface AddressFormState {
  street: string;
  city: string;
  state: string;
  postal_code: string;
  country: string;
}

interface FormState {
  tracking_number: string;
  reference_code: string;
  carrier_name: string;
  service_level: string;
  status: ShipmentStatus;
  shipper_name: string;
  consignee_name: string;
  weight_kg: string;
  package_count: string;
  estimated_delivery_at: string;
  origin_address: AddressFormState;
  destination_address: AddressFormState;
}

function toDatetimeLocalValue(iso: string | null | undefined): string {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const offsetMs = date.getTimezoneOffset() * 60_000;
  return new Date(date.getTime() - offsetMs).toISOString().slice(0, 16);
}

function createInitialState(shipment?: Shipment | null): FormState {
  const emptyAddress: AddressFormState = {
    street: "",
    city: "",
    state: "",
    postal_code: "",
    country: "US",
  };

  if (!shipment) {
    return {
      tracking_number: "",
      reference_code: "",
      carrier_name: "",
      service_level: "standard",
      status: "booked",
      shipper_name: "",
      consignee_name: "",
      weight_kg: "",
      package_count: "1",
      estimated_delivery_at: "",
      origin_address: { ...emptyAddress },
      destination_address: { ...emptyAddress },
    };
  }

  return {
    tracking_number: shipment.tracking_number,
    reference_code: shipment.reference_code ?? "",
    carrier_name: shipment.carrier_name,
    service_level: shipment.service_level,
    status: shipment.status,
    shipper_name: shipment.shipper_name,
    consignee_name: shipment.consignee_name,
    weight_kg: shipment.weight_kg !== null ? String(shipment.weight_kg) : "",
    package_count: String(shipment.package_count),
    estimated_delivery_at: toDatetimeLocalValue(shipment.estimated_delivery_at),
    origin_address: { ...shipment.origin_address },
    destination_address: { ...shipment.destination_address },
  };
}

function AddressFields({
  prefix,
  title,
  value,
  errors,
  onChange,
}: {
  prefix: "origin_address" | "destination_address";
  title: string;
  value: AddressFormState;
  errors: Record<string, string>;
  onChange: (field: keyof Address, next: string) => void;
}) {
  return (
    <fieldset className="rounded-lg border border-slate-200 bg-slate-50/50 p-4 space-y-3">
      <legend className="px-1 text-xs font-semibold uppercase tracking-wide text-slate-600">
        {title}
      </legend>

      <Input
        label="Street Address"
        name={`${prefix}.street`}
        value={value.street}
        onChange={(event) => onChange("street", event.target.value)}
        placeholder="e.g. 1200 Freight Way"
        error={errors[`${prefix}.street`]}
        required
      />

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Input
          label="City"
          name={`${prefix}.city`}
          value={value.city}
          onChange={(event) => onChange("city", event.target.value)}
          placeholder="e.g. Chicago"
          error={errors[`${prefix}.city`]}
          required
        />
        <Input
          label="State / Region"
          name={`${prefix}.state`}
          value={value.state}
          onChange={(event) => onChange("state", event.target.value)}
          placeholder="e.g. IL"
          error={errors[`${prefix}.state`]}
          required
        />
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Input
          label="Postal Code"
          name={`${prefix}.postal_code`}
          value={value.postal_code}
          onChange={(event) => onChange("postal_code", event.target.value)}
          placeholder="e.g. 60607"
          error={errors[`${prefix}.postal_code`]}
          required
        />
        <Input
          label="Country"
          name={`${prefix}.country`}
          value={value.country}
          onChange={(event) => onChange("country", event.target.value)}
          placeholder="e.g. US"
          error={errors[`${prefix}.country`]}
          required
        />
      </div>
    </fieldset>
  );
}

function ShipmentFormBody({
  shipment,
  onClose,
  onSaved,
}: {
  shipment?: Shipment | null;
  onClose: () => void;
  onSaved: (shipment: Shipment) => void;
}) {
  const isEditing = Boolean(shipment);
  const [form, setForm] = useState<FormState>(() =>
    createInitialState(shipment),
  );
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const serviceOptions: SelectOption[] = SERVICE_LEVEL_OPTIONS.some(
    (opt) => opt.value === form.service_level,
  )
    ? SERVICE_LEVEL_OPTIONS
    : [
        ...SERVICE_LEVEL_OPTIONS,
        { value: form.service_level, label: form.service_level },
      ];

  function updateField<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((prev) => ({ ...prev, [key]: value }));
    if (fieldErrors[key]) {
      setFieldErrors((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
    }
  }

  function updateAddressField(
    prefix: "origin_address" | "destination_address",
    field: keyof Address,
    value: string,
  ) {
    setForm((prev) => ({
      ...prev,
      [prefix]: { ...prev[prefix], [field]: value },
    }));
    const errorKey = `${prefix}.${field}`;
    if (fieldErrors[errorKey]) {
      setFieldErrors((prev) => {
        const next = { ...prev };
        delete next[errorKey];
        return next;
      });
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitError(null);

    const parsedWeight =
      form.weight_kg.trim() === "" ? null : Number(form.weight_kg);
    const parsedPackages = Number(form.package_count);

    const candidate: CreateShipmentInput = {
      tracking_number: form.tracking_number,
      reference_code: form.reference_code.trim() || null,
      carrier_name: form.carrier_name,
      service_level: form.service_level,
      status: form.status,
      shipper_name: form.shipper_name,
      consignee_name: form.consignee_name,
      weight_kg: parsedWeight,
      package_count: parsedPackages,
      estimated_delivery_at: form.estimated_delivery_at.trim() || null,
      origin_address: form.origin_address,
      destination_address: form.destination_address,
    };

    const validation = createShipmentSchema.safeParse(candidate);
    if (!validation.success) {
      const nextErrors: Record<string, string> = {};
      for (const issue of validation.error.issues) {
        const pathKey = issue.path.join(".");
        if (pathKey && !nextErrors[pathKey]) {
          nextErrors[pathKey] = issue.message;
        }
      }
      setFieldErrors(nextErrors);
      setSubmitError("Please review the highlighted fields and try again.");
      return;
    }

    setFieldErrors({});
    setSubmitting(true);

    try {
      const saved = shipment
        ? await updateShipment(shipment.id, validation.data)
        : await createShipment(validation.data);
      onSaved(saved);
      onClose();
    } catch (error) {
      setSubmitError(
        error instanceof Error ? error.message : "Failed to save shipment.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-5">
      {submitError && (
        <ErrorBanner
          message={submitError}
          onDismiss={() => setSubmitError(null)}
        />
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Input
          label="Tracking Number"
          name="tracking_number"
          value={form.tracking_number}
          onChange={(event) =>
            updateField("tracking_number", event.target.value)
          }
          placeholder="e.g. DD-2026-1042"
          error={fieldErrors.tracking_number}
          required
        />
        <Input
          label="Reference Code"
          name="reference_code"
          value={form.reference_code}
          onChange={(event) =>
            updateField("reference_code", event.target.value)
          }
          placeholder="Optional PO or BOL ref"
          error={fieldErrors.reference_code}
        />
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Input
          label="Carrier Name"
          name="carrier_name"
          value={form.carrier_name}
          onChange={(event) => updateField("carrier_name", event.target.value)}
          placeholder="e.g. FedEx Freight"
          error={fieldErrors.carrier_name}
          required
        />
        <Select
          label="Service Level"
          name="service_level"
          value={form.service_level}
          onChange={(event) => updateField("service_level", event.target.value)}
          options={serviceOptions}
          error={fieldErrors.service_level}
          required
        />
        <Select
          label="Status"
          name="status"
          value={form.status}
          onChange={(event) =>
            updateField("status", event.target.value as ShipmentStatus)
          }
          options={SHIPMENT_STATUS_OPTIONS}
          error={fieldErrors.status}
          required
        />
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Input
          label="Shipper Name"
          name="shipper_name"
          value={form.shipper_name}
          onChange={(event) => updateField("shipper_name", event.target.value)}
          placeholder="e.g. Northwind Supply Co."
          error={fieldErrors.shipper_name}
          required
        />
        <Input
          label="Consignee Name"
          name="consignee_name"
          value={form.consignee_name}
          onChange={(event) =>
            updateField("consignee_name", event.target.value)
          }
          placeholder="e.g. Harborview Medical"
          error={fieldErrors.consignee_name}
          required
        />
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Input
          label="Weight (kg)"
          name="weight_kg"
          type="number"
          min="0"
          step="0.1"
          value={form.weight_kg}
          onChange={(event) => updateField("weight_kg", event.target.value)}
          placeholder="e.g. 24.5"
          error={fieldErrors.weight_kg}
        />
        <Input
          label="Package Count"
          name="package_count"
          type="number"
          min="1"
          step="1"
          value={form.package_count}
          onChange={(event) => updateField("package_count", event.target.value)}
          error={fieldErrors.package_count}
          required
        />
        <Input
          label="Estimated Delivery"
          name="estimated_delivery_at"
          type="datetime-local"
          value={form.estimated_delivery_at}
          onChange={(event) =>
            updateField("estimated_delivery_at", event.target.value)
          }
          error={fieldErrors.estimated_delivery_at}
        />
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <AddressFields
          prefix="origin_address"
          title="Origin Address"
          value={form.origin_address}
          errors={fieldErrors}
          onChange={(field, next) =>
            updateAddressField("origin_address", field, next)
          }
        />
        <AddressFields
          prefix="destination_address"
          title="Destination Address"
          value={form.destination_address}
          errors={fieldErrors}
          onChange={(field, next) =>
            updateAddressField("destination_address", field, next)
          }
        />
      </div>

      <div className="flex items-center justify-end gap-2 border-t border-slate-200 pt-4">
        <Button
          type="button"
          variant="secondary"
          onClick={onClose}
          disabled={submitting}
        >
          Cancel
        </Button>
        <Button type="submit" variant="primary" loading={submitting}>
          {isEditing ? "Save Changes" : "Create Shipment"}
        </Button>
      </div>
    </form>
  );
}

export function ShipmentFormDialog({
  open,
  onClose,
  shipment,
  onSaved,
}: ShipmentFormDialogProps) {
  const isEditing = Boolean(shipment);
  const formKey = `${shipment?.id ?? "new"}-${open ? "open" : "closed"}`;

  return (
    <Dialog
      open={open}
      onClose={onClose}
      size="lg"
      title={isEditing ? "Edit Shipment" : "New Shipment"}
      description={
        isEditing
          ? `Update dispatch details for ${shipment?.tracking_number ?? "this shipment"}.`
          : "Enter carrier, route, and cargo details to book a new shipment."
      }
    >
      <ShipmentFormBody
        key={formKey}
        shipment={shipment}
        onClose={onClose}
        onSaved={onSaved}
      />
    </Dialog>
  );
}
