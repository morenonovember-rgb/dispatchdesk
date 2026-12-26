"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CalendarClock,
  MapPin,
  Package,
  Pencil,
  Trash2,
  Truck,
  User,
} from "lucide-react";
import {
  EXCEPTION_SEVERITIES,
  EXCEPTION_TYPES,
  SHIPMENT_STATUSES,
  createExceptionSchema,
} from "@/contracts/api";
import type {
  ExceptionSeverity,
  ExceptionType,
  OrgRole,
  ShipmentStatus,
} from "@/types/database";
import type { Address, ShipmentDetail, ShipmentEvent } from "@/types/domain";
import {
  canDeleteShipments,
  canManageShipments,
} from "@/lib/auth/rbac";
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Dialog,
  EmptyState,
  ErrorBanner,
  ExceptionSeverityBadge,
  ExceptionStatusBadge,
  Input,
  Select,
  ShipmentStatusBadge,
  Skeleton,
  SkeletonCard,
  Textarea,
  type SelectOption,
} from "@/components/ui";
import {
  createException,
  deleteShipment,
  fetchShipmentDetail,
  updateShipment,
} from "./api";
import { ShipmentFormDialog } from "./ShipmentFormDialog";
import { ShipmentTimeline } from "./ShipmentTimeline";

export interface ShipmentDetailClientProps {
  shipmentId: string;
  initialRole: OrgRole;
}

const SHIPMENT_STATUS_LABELS: Record<ShipmentStatus, string> = {
  draft: "Draft",
  booked: "Booked",
  in_transit: "In Transit",
  out_for_delivery: "Out for Delivery",
  delivered: "Delivered",
  exception: "Exception",
  cancelled: "Cancelled",
};

const SHIPMENT_STATUS_OPTIONS: SelectOption[] = SHIPMENT_STATUSES.map(
  (value) => ({
    value,
    label: SHIPMENT_STATUS_LABELS[value],
  }),
);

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

const EXCEPTION_TYPE_OPTIONS: SelectOption[] = EXCEPTION_TYPES.map(
  (value) => ({
    value,
    label: EXCEPTION_TYPE_LABELS[value],
  }),
);

const EXCEPTION_SEVERITY_OPTIONS: SelectOption[] = EXCEPTION_SEVERITIES.map(
  (value) => ({
    value,
    label: EXCEPTION_SEVERITY_LABELS[value],
  }),
);

const SERVICE_LEVEL_LABELS: Record<string, string> = {
  standard: "Standard",
  priority: "Priority",
  expedited: "Expedited",
  overnight: "Overnight",
  freight_ltl: "Freight (LTL)",
  freight_ftl: "Freight (FTL)",
};

const dateTimeFormatter = new Intl.DateTimeFormat(undefined, {
  month: "short",
  day: "numeric",
  year: "numeric",
  hour: "numeric",
  minute: "2-digit",
});

function formatDateTime(iso: string | null): string {
  if (!iso) return "—";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  return dateTimeFormatter.format(date);
}

function formatAddress(address: Address): string {
  return `${address.city}, ${address.state} ${address.postal_code}, ${address.country}`;
}

function ReportExceptionDialog({
  open,
  onClose,
  shipmentId,
  trackingNumber,
  onReported,
}: {
  open: boolean;
  onClose: () => void;
  shipmentId: string;
  trackingNumber: string;
  onReported: () => void;
}) {
  const [exceptionType, setExceptionType] = useState<ExceptionType>("delay");
  const [severity, setSeverity] = useState<ExceptionSeverity>("medium");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitError(null);

    const validation = createExceptionSchema.safeParse({
      shipment_id: shipmentId,
      exception_type: exceptionType,
      severity,
      title,
      description,
    });

    if (!validation.success) {
      const nextErrors: Record<string, string> = {};
      for (const issue of validation.error.issues) {
        const key = issue.path.join(".");
        if (key && !nextErrors[key]) {
          nextErrors[key] = issue.message;
        }
      }
      setFieldErrors(nextErrors);
      setSubmitError("Please review the highlighted fields and try again.");
      return;
    }

    setFieldErrors({});
    setSubmitting(true);
    try {
      await createException(validation.data);
      onReported();
      onClose();
    } catch (err) {
      setSubmitError(
        err instanceof Error ? err.message : "Failed to report exception.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog
      open={open}
      onClose={() => {
        if (!submitting) onClose();
      }}
      size="md"
      title="Report Delivery Exception"
      description={`Log an exception against shipment ${trackingNumber}.`}
    >
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        {submitError && (
          <ErrorBanner
            message={submitError}
            onDismiss={() => setSubmitError(null)}
          />
        )}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Select
            label="Exception Type"
            value={exceptionType}
            onChange={(event) =>
              setExceptionType(event.target.value as ExceptionType)
            }
            options={EXCEPTION_TYPE_OPTIONS}
            error={fieldErrors.exception_type}
            required
          />
          <Select
            label="Severity"
            value={severity}
            onChange={(event) =>
              setSeverity(event.target.value as ExceptionSeverity)
            }
            options={EXCEPTION_SEVERITY_OPTIONS}
            error={fieldErrors.severity}
            required
          />
        </div>

        <Input
          label="Title"
          value={title}
          onChange={(event) => {
            setTitle(event.target.value);
            if (fieldErrors.title) {
              setFieldErrors((prev) => {
                const next = { ...prev };
                delete next.title;
                return next;
              });
            }
          }}
          placeholder="e.g. Delayed at regional sorting hub"
          error={fieldErrors.title}
          required
        />

        <Textarea
          label="Description"
          value={description}
          onChange={(event) => {
            setDescription(event.target.value);
            if (fieldErrors.description) {
              setFieldErrors((prev) => {
                const next = { ...prev };
                delete next.description;
                return next;
              });
            }
          }}
          placeholder="Provide carrier details, location, and recommended follow-up..."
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
          <Button type="submit" variant="danger" loading={submitting}>
            Report Exception
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

export function ShipmentDetailClient({
  shipmentId,
  initialRole,
}: ShipmentDetailClientProps) {
  const router = useRouter();
  const canManage = canManageShipments(initialRole);
  const canDelete = canDeleteShipments(initialRole);

  const [detail, setDetail] = useState<ShipmentDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [nextStatus, setNextStatus] = useState<ShipmentStatus>("booked");
  const [statusUpdating, setStatusUpdating] = useState(false);
  const [statusError, setStatusError] = useState<string | null>(null);

  const [editOpen, setEditOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [reportOpen, setReportOpen] = useState(false);

  const loadDetail = useCallback(async () => {
    setError(null);
    try {
      const data = await fetchShipmentDetail(shipmentId);
      setDetail(data);
      setNextStatus(data.status);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to load shipment details.",
      );
    } finally {
      setLoading(false);
    }
  }, [shipmentId]);

  useEffect(() => {
    setLoading(true);
    void loadDetail();
  }, [loadDetail]);

  async function handleStatusUpdate() {
    if (!detail || nextStatus === detail.status) return;
    setStatusUpdating(true);
    setStatusError(null);
    try {
      await updateShipment(detail.id, { status: nextStatus });
      await loadDetail();
    } catch (err) {
      setStatusError(
        err instanceof Error ? err.message : "Failed to update status.",
      );
    } finally {
      setStatusUpdating(false);
    }
  }

  async function handleConfirmDelete() {
    if (!detail) return;
    setDeleting(true);
    setDeleteError(null);
    try {
      await deleteShipment(detail.id);
      router.push("/shipments");
    } catch (err) {
      setDeleteError(
        err instanceof Error ? err.message : "Failed to delete shipment.",
      );
      setDeleting(false);
    }
  }

  function handleEventAdded(event: ShipmentEvent) {
    setDetail((prev) =>
      prev ? { ...prev, events: [event, ...prev.events] } : prev,
    );
  }

  if (loading) {
    return (
      <div className="space-y-5">
        <Skeleton className="h-5 w-36" />
        <Skeleton className="h-10 w-72" />
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
          <div className="lg:col-span-2 space-y-5">
            <SkeletonCard />
            <SkeletonCard />
          </div>
          <SkeletonCard />
        </div>
      </div>
    );
  }

  if (error || !detail) {
    return (
      <div className="space-y-4">
        <Link
          href="/shipments"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to Shipments
        </Link>
        <ErrorBanner
          title="Unable to load shipment"
          message={error ?? "Shipment not found."}
          action={
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => {
                setLoading(true);
                void loadDetail();
              }}
            >
              Retry
            </Button>
          }
        />
      </div>
    );
  }

  const serviceLabel =
    SERVICE_LEVEL_LABELS[detail.service_level] ??
    detail.service_level.replace(/_/g, " ");

  return (
    <div className="space-y-6">
      <nav aria-label="Breadcrumb">
        <Link
          href="/shipments"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 transition-colors hover:text-[var(--color-navy)]"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Shipments
        </Link>
      </nav>

      <header className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-xl font-semibold text-slate-900 tracking-tight">
              {detail.tracking_number}
            </h1>
            <ShipmentStatusBadge status={detail.status} />
          </div>
          <p className="text-sm text-slate-500">
            {detail.carrier_name} &middot;{" "}
            <span className="capitalize">{serviceLabel}</span>
            {detail.reference_code ? ` · Ref: ${detail.reference_code}` : ""}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canManage && (
            <>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => setReportOpen(true)}
              >
                <AlertTriangle
                  className="h-4 w-4 text-red-700"
                  aria-hidden="true"
                />
                Report Exception
              </Button>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => setEditOpen(true)}
              >
                <Pencil className="h-4 w-4" aria-hidden="true" />
                Edit
              </Button>
            </>
          )}

          {canDelete && (
            <Button
              type="button"
              variant="danger"
              size="sm"
              onClick={() => {
                setDeleteError(null);
                setDeleteOpen(true);
              }}
            >
              <Trash2 className="h-4 w-4" aria-hidden="true" />
              Delete
            </Button>
          )}
        </div>
      </header>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <div className="lg:col-span-2 space-y-5">
          <Card>
            <CardHeader>
              <CardTitle>Route &amp; Cargo Details</CardTitle>
              <CardDescription>
                Origin, destination, parties, and delivery schedule.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-5">
              <div className="grid grid-cols-1 gap-4 rounded-lg border border-slate-200 bg-slate-50/60 p-4 sm:grid-cols-[1fr_auto_1fr] sm:items-center">
                <div className="space-y-1">
                  <p className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500">
                    <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                    Origin
                  </p>
                  <p className="text-sm font-medium text-slate-900">
                    {detail.origin_address.street}
                  </p>
                  <p className="text-xs text-slate-600">
                    {formatAddress(detail.origin_address)}
                  </p>
                </div>

                <ArrowRight
                  className="hidden h-5 w-5 text-slate-400 sm:block"
                  aria-hidden="true"
                />

                <div className="space-y-1">
                  <p className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500">
                    <MapPin
                      className="h-3.5 w-3.5 text-[var(--color-teal)]"
                      aria-hidden="true"
                    />
                    Destination
                  </p>
                  <p className="text-sm font-medium text-slate-900">
                    {detail.destination_address.street}
                  </p>
                  <p className="text-xs text-slate-600">
                    {formatAddress(detail.destination_address)}
                  </p>
                </div>
              </div>

              <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 text-sm">
                <div className="space-y-0.5">
                  <dt className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500">
                    <User className="h-3.5 w-3.5" aria-hidden="true" />
                    Shipper
                  </dt>
                  <dd className="font-medium text-slate-900">
                    {detail.shipper_name}
                  </dd>
                </div>

                <div className="space-y-0.5">
                  <dt className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500">
                    <User className="h-3.5 w-3.5" aria-hidden="true" />
                    Consignee
                  </dt>
                  <dd className="font-medium text-slate-900">
                    {detail.consignee_name}
                  </dd>
                </div>

                <div className="space-y-0.5">
                  <dt className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500">
                    <Truck className="h-3.5 w-3.5" aria-hidden="true" />
                    Carrier &amp; Service
                  </dt>
                  <dd className="font-medium text-slate-900">
                    {detail.carrier_name}{" "}
                    <span className="font-normal text-slate-500 capitalize">
                      ({serviceLabel})
                    </span>
                  </dd>
                </div>

                <div className="space-y-0.5">
                  <dt className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500">
                    <Package className="h-3.5 w-3.5" aria-hidden="true" />
                    Weight / Packages
                  </dt>
                  <dd className="font-medium text-slate-900 tabular-nums">
                    {detail.weight_kg !== null ? `${detail.weight_kg} kg` : "—"}{" "}
                    &middot; {detail.package_count}{" "}
                    {detail.package_count === 1 ? "pkg" : "pkgs"}
                  </dd>
                </div>

                <div className="space-y-0.5">
                  <dt className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500">
                    <CalendarClock className="h-3.5 w-3.5" aria-hidden="true" />
                    Estimated Delivery
                  </dt>
                  <dd className="font-medium text-slate-900 tabular-nums">
                    {formatDateTime(detail.estimated_delivery_at)}
                  </dd>
                </div>

                <div className="space-y-0.5">
                  <dt className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500">
                    <CalendarClock className="h-3.5 w-3.5" aria-hidden="true" />
                    Actual Delivery
                  </dt>
                  <dd className="font-medium text-slate-900 tabular-nums">
                    {formatDateTime(detail.actual_delivery_at)}
                  </dd>
                </div>
              </dl>

              {canManage && (
                <div className="border-t border-slate-200 pt-4 space-y-3">
                  {statusError && (
                    <ErrorBanner
                      message={statusError}
                      onDismiss={() => setStatusError(null)}
                    />
                  )}
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
                    <Select
                      label="Quick status transition"
                      value={nextStatus}
                      onChange={(event) =>
                        setNextStatus(event.target.value as ShipmentStatus)
                      }
                      options={SHIPMENT_STATUS_OPTIONS}
                      wrapperClassName="sm:w-64"
                    />
                    <Button
                      type="button"
                      variant="primary"
                      size="md"
                      loading={statusUpdating}
                      disabled={nextStatus === detail.status}
                      onClick={() => void handleStatusUpdate()}
                    >
                      Update Status
                    </Button>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div className="flex items-center justify-between gap-2">
                <div>
                  <CardTitle>Activity Timeline</CardTitle>
                  <CardDescription>
                    Chronological audit trail and dispatcher notes.
                  </CardDescription>
                </div>
                <Badge tone="neutral" className="tabular-nums">
                  {detail.events.length}
                </Badge>
              </div>
            </CardHeader>
            <CardContent>
              <ShipmentTimeline
                shipmentId={detail.id}
                events={detail.events}
                canEdit={canManage}
                onEventAdded={handleEventAdded}
              />
            </CardContent>
          </Card>
        </div>

        <aside className="space-y-5">
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between gap-2">
                <div>
                  <CardTitle>Delivery Exceptions</CardTitle>
                  <CardDescription>
                    Issues linked to this shipment.
                  </CardDescription>
                </div>
                <Badge
                  tone={detail.exceptions.length > 0 ? "danger" : "neutral"}
                  className="tabular-nums"
                >
                  {detail.exceptions.length}
                </Badge>
              </div>
            </CardHeader>
            <CardContent className="space-y-3">
              {detail.exceptions.length === 0 ? (
                <EmptyState
                  title="No exceptions"
                  description="No delivery exceptions have been reported for this shipment."
                  icon={<AlertTriangle className="h-5 w-5" aria-hidden="true" />}
                />
              ) : (
                <ul className="space-y-3">
                  {detail.exceptions.map((exc) => (
                    <li
                      key={exc.id}
                      className="rounded-lg border border-slate-200 bg-slate-50/50 p-3 space-y-2"
                    >
                      <div className="flex flex-wrap items-center gap-1.5">
                        <ExceptionSeverityBadge severity={exc.severity} />
                        <ExceptionStatusBadge status={exc.status} />
                        <Badge tone="neutral">
                          {EXCEPTION_TYPE_LABELS[exc.exception_type]}
                        </Badge>
                      </div>
                      <p className="text-sm font-semibold text-slate-900">
                        {exc.title}
                      </p>
                      <p className="text-xs text-slate-600 line-clamp-3">
                        {exc.description}
                      </p>
                      <p className="text-[11px] text-slate-500 tabular-nums">
                        Reported {formatDateTime(exc.created_at)}
                      </p>
                    </li>
                  ))}
                </ul>
              )}

              <div className="border-t border-slate-200 pt-3">
                <Link
                  href="/exceptions"
                  className="inline-flex items-center gap-1 text-xs font-medium text-[var(--color-navy)] hover:text-[var(--color-teal)] hover:underline"
                >
                  Open Exception Queue
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </div>
            </CardContent>
          </Card>
        </aside>
      </div>

      {canManage && (
        <>
          <ShipmentFormDialog
            open={editOpen}
            onClose={() => setEditOpen(false)}
            shipment={detail}
            onSaved={() => void loadDetail()}
          />
          <ReportExceptionDialog
            key={reportOpen ? "report-open" : "report-closed"}
            open={reportOpen}
            onClose={() => setReportOpen(false)}
            shipmentId={detail.id}
            trackingNumber={detail.tracking_number}
            onReported={() => void loadDetail()}
          />
        </>
      )}

      {canDelete && (
        <Dialog
          open={deleteOpen}
          onClose={() => {
            if (!deleting) setDeleteOpen(false);
          }}
          size="sm"
          title="Delete Shipment"
          description={`Permanently delete shipment ${detail.tracking_number}?`}
        >
          <div className="space-y-4">
            {deleteError && (
              <ErrorBanner
                message={deleteError}
                onDismiss={() => setDeleteError(null)}
              />
            )}
            <p className="text-sm text-slate-700">
              This action cannot be undone and will remove all linked timeline
              events and delivery exceptions.
            </p>
            <div className="flex items-center justify-end gap-2 border-t border-slate-200 pt-4">
              <Button
                type="button"
                variant="secondary"
                onClick={() => setDeleteOpen(false)}
                disabled={deleting}
              >
                Cancel
              </Button>
              <Button
                type="button"
                variant="danger"
                loading={deleting}
                onClick={() => void handleConfirmDelete()}
              >
                Delete Shipment
              </Button>
            </div>
          </div>
        </Dialog>
      )}
    </div>
  );
}
