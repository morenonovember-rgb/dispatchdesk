"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Eye,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { SHIPMENT_STATUSES } from "@/contracts/api";
import type { DataTableColumn } from "@/contracts/components";
import type { OrgRole, ShipmentStatus } from "@/types/database";
import type { PaginatedResult, Shipment } from "@/types/domain";
import {
  canDeleteShipments,
  canManageShipments,
} from "@/lib/auth/rbac";
import {
  Button,
  DataTable,
  Dialog,
  ErrorBanner,
  Input,
  ShipmentStatusBadge,
  SkeletonTable,
} from "@/components/ui";
import { deleteShipment, fetchShipments } from "./api";
import { ShipmentFormDialog } from "./ShipmentFormDialog";

export interface ShipmentsPageClientProps {
  initialRole: OrgRole;
}

const PAGE_SIZE = 20;

const STATUS_PILL_LABELS: Record<ShipmentStatus, string> = {
  draft: "Draft",
  booked: "Booked",
  in_transit: "In Transit",
  out_for_delivery: "Out for Delivery",
  delivered: "Delivered",
  exception: "Exception",
  cancelled: "Cancelled",
};

const SERVICE_LEVEL_LABELS: Record<string, string> = {
  standard: "Standard",
  priority: "Priority",
  expedited: "Expedited",
  overnight: "Overnight",
  freight_ltl: "Freight (LTL)",
  freight_ftl: "Freight (FTL)",
};

const etaFormatter = new Intl.DateTimeFormat(undefined, {
  month: "short",
  day: "numeric",
  year: "numeric",
});

function formatEta(iso: string | null): string {
  if (!iso) return "—";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  return etaFormatter.format(date);
}

function formatServiceLevel(serviceLevel: string): string {
  return (
    SERVICE_LEVEL_LABELS[serviceLevel] ??
    serviceLevel.replace(/_/g, " ")
  );
}

export function ShipmentsPageClient({ initialRole }: ShipmentsPageClientProps) {
  const canManage = canManageShipments(initialRole);
  const canDelete = canDeleteShipments(initialRole);

  const [statusFilter, setStatusFilter] = useState<ShipmentStatus | "">("");
  const [searchInput, setSearchInput] = useState("");
  const [carrierInput, setCarrierInput] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [debouncedCarrier, setDebouncedCarrier] = useState("");
  const [page, setPage] = useState(1);

  const [result, setResult] = useState<PaginatedResult<Shipment>>({
    items: [],
    total: 0,
    page: 1,
    pageSize: PAGE_SIZE,
    totalPages: 1,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [refreshToken, setRefreshToken] = useState(0);

  const [formOpen, setFormOpen] = useState(false);
  const [editingShipment, setEditingShipment] = useState<Shipment | null>(null);

  const [deletingShipment, setDeletingShipment] = useState<Shipment | null>(
    null,
  );
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
      setPage(1);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedCarrier(carrierInput.trim());
      setPage(1);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [carrierInput]);

  useEffect(() => {
    let active = true;

    async function load() {
      setLoading(true);
      setError(null);
      try {
        const data = await fetchShipments({
          search: debouncedSearch || undefined,
          status: statusFilter || undefined,
          carrier: debouncedCarrier || undefined,
          page,
          pageSize: PAGE_SIZE,
        });
        if (!active) return;
        setResult(data);
      } catch (err) {
        if (!active) return;
        setError(
          err instanceof Error ? err.message : "Failed to load shipments.",
        );
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    void load();

    return () => {
      active = false;
    };
  }, [debouncedSearch, debouncedCarrier, statusFilter, page, refreshToken]);

  const hasFilters = Boolean(
    statusFilter || searchInput.trim() || carrierInput.trim(),
  );

  function handleClearFilters() {
    setStatusFilter("");
    setSearchInput("");
    setCarrierInput("");
    setDebouncedSearch("");
    setDebouncedCarrier("");
    setPage(1);
  }

  function handleOpenCreate() {
    setEditingShipment(null);
    setFormOpen(true);
  }

  const handleOpenEdit = useCallback((shipment: Shipment) => {
    setEditingShipment(shipment);
    setFormOpen(true);
  }, []);

  const handleOpenDelete = useCallback((shipment: Shipment) => {
    setDeleteError(null);
    setDeletingShipment(shipment);
  }, []);

  async function handleConfirmDelete() {
    if (!deletingShipment) return;
    setDeleting(true);
    setDeleteError(null);

    try {
      await deleteShipment(deletingShipment.id);
      setDeletingShipment(null);
      setRefreshToken((prev) => prev + 1);
    } catch (err) {
      setDeleteError(
        err instanceof Error ? err.message : "Failed to delete shipment.",
      );
    } finally {
      setDeleting(false);
    }
  }

  const columns = useMemo<DataTableColumn<Shipment>[]>(
    () => [
      {
        id: "tracking_number",
        header: "Tracking #",
        isRowHeader: true,
        sortType: "text",
        sortValue: (row) => row.tracking_number,
        cell: (row) => (
          <div className="min-w-0">
            <Link
              href={`/shipments/${row.id}`}
              className="font-semibold text-[var(--color-navy)] hover:text-[var(--color-teal)] hover:underline whitespace-nowrap"
            >
              {row.tracking_number}
            </Link>
            {row.reference_code && (
              <p className="text-xs text-slate-500 truncate max-w-[180px]">
                Ref: {row.reference_code}
              </p>
            )}
          </div>
        ),
      },
      {
        id: "carrier",
        header: "Carrier & Service",
        sortType: "text",
        sortValue: (row) => `${row.carrier_name} ${row.service_level}`,
        cell: (row) => (
          <div className="min-w-0">
            <p className="font-medium text-slate-900 whitespace-nowrap">
              {row.carrier_name}
            </p>
            <p className="text-xs text-slate-500 capitalize whitespace-nowrap">
              {formatServiceLevel(row.service_level)}
            </p>
          </div>
        ),
      },
      {
        id: "route",
        header: "Route",
        sortType: "text",
        sortValue: (row) =>
          `${row.origin_address.city} ${row.destination_address.city}`,
        cell: (row) => (
          <div className="inline-flex items-center gap-1.5 text-slate-700 whitespace-nowrap">
            <span>
              {row.origin_address.city}, {row.origin_address.state}
            </span>
            <ArrowRight
              className="h-3.5 w-3.5 text-slate-400 shrink-0"
              aria-hidden="true"
            />
            <span>
              {row.destination_address.city}, {row.destination_address.state}
            </span>
          </div>
        ),
      },
      {
        id: "consignee",
        header: "Consignee",
        sortType: "text",
        sortValue: (row) => row.consignee_name,
        cell: (row) => (
          <span className="block truncate max-w-[180px] text-slate-700">
            {row.consignee_name}
          </span>
        ),
      },
      {
        id: "status",
        header: "Status",
        sortType: "text",
        sortValue: (row) => row.status,
        cell: (row) => <ShipmentStatusBadge status={row.status} />,
      },
      {
        id: "eta",
        header: "ETA",
        sortType: "date",
        sortValue: (row) => row.estimated_delivery_at,
        cell: (row) => (
          <span className="whitespace-nowrap tabular-nums text-slate-700">
            {formatEta(row.estimated_delivery_at)}
          </span>
        ),
      },
      {
        id: "actions",
        header: "Actions",
        align: "right",
        cell: (row) => (
          <div className="inline-flex items-center justify-end gap-1">
            <Link
              href={`/shipments/${row.id}`}
              aria-label={`View shipment ${row.tracking_number}`}
              className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900"
            >
              <Eye className="h-4 w-4" aria-hidden="true" />
            </Link>

            {canManage && (
              <button
                type="button"
                onClick={() => handleOpenEdit(row)}
                aria-label={`Edit shipment ${row.tracking_number}`}
                className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900"
              >
                <Pencil className="h-4 w-4" aria-hidden="true" />
              </button>
            )}

            {canDelete && (
              <button
                type="button"
                onClick={() => handleOpenDelete(row)}
                aria-label={`Delete shipment ${row.tracking_number}`}
                className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-500 transition-colors hover:bg-red-50 hover:text-red-700"
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
          </div>
        ),
      },
    ],
    [canManage, canDelete, handleOpenEdit, handleOpenDelete],
  );

  const totalPages = Math.max(1, result.totalPages);

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold text-slate-900 tracking-tight">
            Shipments
          </h1>
          <p className="mt-0.5 text-sm text-slate-500">
            Track active loads, inspect route status, and manage dispatch records.
          </p>
        </div>

        {canManage && (
          <Button
            type="button"
            variant="primary"
            onClick={handleOpenCreate}
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            New Shipment
          </Button>
        )}
      </div>

      <section
        aria-label="Shipment filters"
        className="rounded-lg border border-slate-200 bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)] space-y-3"
      >
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter by status">
          <button
            type="button"
            aria-pressed={statusFilter === ""}
            onClick={() => {
              setStatusFilter("");
              setPage(1);
            }}
            className={`rounded-md border px-2.5 py-1 text-xs font-medium transition-colors ${
              statusFilter === ""
                ? "border-[var(--color-navy)] bg-[var(--color-navy)] text-white"
                : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
            }`}
          >
            All
          </button>

          {SHIPMENT_STATUSES.map((status) => {
            const active = statusFilter === status;
            return (
              <button
                key={status}
                type="button"
                aria-pressed={active}
                onClick={() => {
                  setStatusFilter(active ? "" : status);
                  setPage(1);
                }}
                className={`rounded-md border px-2.5 py-1 text-xs font-medium transition-colors ${
                  active
                    ? "border-[var(--color-navy)] bg-[var(--color-navy)] text-white"
                    : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                }`}
              >
                {STATUS_PILL_LABELS[status]}
              </button>
            );
          })}
        </div>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <div className="relative flex-1 min-w-0">
            <Input
              label="Search shipments"
              hideLabel
              placeholder="Search tracking #, reference, shipper, or consignee..."
              value={searchInput}
              onChange={(event) => setSearchInput(event.target.value)}
              className="pl-9"
            />
            <Search
              className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400"
              aria-hidden="true"
            />
          </div>

          <Input
            label="Carrier filter"
            hideLabel
            placeholder="Filter by carrier..."
            value={carrierInput}
            onChange={(event) => setCarrierInput(event.target.value)}
            wrapperClassName="sm:w-56"
          />

          {hasFilters && (
            <Button
              type="button"
              variant="secondary"
              size="md"
              onClick={handleClearFilters}
            >
              <X className="h-4 w-4" aria-hidden="true" />
              Clear filters
            </Button>
          )}
        </div>
      </section>

      {error && (
        <ErrorBanner
          title="Unable to load shipments"
          message={error}
          action={
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => setRefreshToken((prev) => prev + 1)}
            >
              Retry
            </Button>
          }
        />
      )}

      {loading ? (
        <SkeletonTable rows={6} />
      ) : (
        <>
          <DataTable
            id="shipments-table"
            caption="Shipments list"
            columns={columns}
            data={result.items}
            rowKey={(row) => row.id}
            emptyTitle={
              hasFilters ? "No matching shipments" : "No shipments yet"
            }
            emptyDescription={
              hasFilters
                ? "Try clearing or adjusting your search, carrier, or status filters."
                : canManage
                  ? "Create your first shipment to begin tracking carrier activity."
                  : "No shipments have been recorded for this organization yet."
            }
          />

          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between text-xs text-slate-600">
            <p className="tabular-nums">
              {result.total} {result.total === 1 ? "shipment" : "shipments"} total
            </p>

            <div className="inline-flex items-center gap-2">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={page <= 1}
                onClick={() => setPage((prev) => Math.max(1, prev - 1))}
              >
                <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                Previous
              </Button>
              <span className="px-2 font-medium text-slate-700 tabular-nums">
                Page {result.page} of {totalPages}
              </span>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={page >= totalPages}
                onClick={() =>
                  setPage((prev) => Math.min(totalPages, prev + 1))
                }
              >
                Next
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              </Button>
            </div>
          </div>
        </>
      )}

      {canManage && (
        <ShipmentFormDialog
          open={formOpen}
          onClose={() => setFormOpen(false)}
          shipment={editingShipment}
          onSaved={() => setRefreshToken((prev) => prev + 1)}
        />
      )}

      {canDelete && (
        <Dialog
          open={Boolean(deletingShipment)}
          onClose={() => {
            if (!deleting) setDeletingShipment(null);
          }}
          size="sm"
          title="Delete Shipment"
          description={
            deletingShipment
              ? `Permanently delete shipment ${deletingShipment.tracking_number} and its associated timeline events?`
              : undefined
          }
        >
          <div className="space-y-4">
            {deleteError && (
              <ErrorBanner
                message={deleteError}
                onDismiss={() => setDeleteError(null)}
              />
            )}

            <p className="text-sm text-slate-700">
              This action cannot be undone. Any linked delivery exceptions for
              this shipment will also be removed.
            </p>

            <div className="flex items-center justify-end gap-2 border-t border-slate-200 pt-4">
              <Button
                type="button"
                variant="secondary"
                onClick={() => setDeletingShipment(null)}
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
