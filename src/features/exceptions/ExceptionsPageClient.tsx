"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { AlertTriangle, Plus, Search } from "lucide-react";
import {
  Badge,
  Button,
  Card,
  CardContent,
  DataTable,
  ErrorBanner,
  ExceptionSeverityBadge,
  ExceptionStatusBadge,
  Input,
  Select,
  SkeletonCard,
  SkeletonTable,
  type SelectOption,
} from "@/components/ui";
import {
  EXCEPTION_SEVERITIES,
  EXCEPTION_STATUSES,
  EXCEPTION_TYPES,
} from "@/contracts/api";
import type { DataTableColumn } from "@/contracts/components";
import type {
  ExceptionSeverity,
  ExceptionStatus,
  ExceptionType,
  OrgRole,
} from "@/types/database";
import type { DeliveryException } from "@/types/domain";
import { ExceptionFormDialog } from "./ExceptionFormDialog";
import { ExceptionResolveDialog } from "./ExceptionResolveDialog";
import { fetchExceptions } from "./api";

const TYPE_LABELS: Record<ExceptionType, string> = {
  delay: "Delay",
  damaged: "Damaged",
  lost: "Lost",
  customs_hold: "Customs Hold",
  address_issue: "Address Issue",
  weather: "Weather",
  refused: "Refused",
  other: "Other",
};

const SEVERITY_LABELS: Record<ExceptionSeverity, string> = {
  low: "Low",
  medium: "Medium",
  high: "High",
  critical: "Critical",
};

const STATUS_LABELS: Record<ExceptionStatus, string> = {
  open: "Open",
  investigating: "Investigating",
  escalated: "Escalated",
  resolved: "Resolved",
};

const SEVERITY_RANK: Record<ExceptionSeverity, number> = {
  low: 1,
  medium: 2,
  high: 3,
  critical: 4,
};

function canMutateExceptions(role: OrgRole): boolean {
  return role === "owner" || role === "admin" || role === "dispatcher";
}

function formatDateTime(value: string): string {
  return new Date(value).toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

export interface ExceptionsPageClientProps {
  initialRole: OrgRole;
}

export function ExceptionsPageClient({
  initialRole,
}: ExceptionsPageClientProps) {
  const canMutate = canMutateExceptions(initialRole);

  const [exceptions, setExceptions] = useState<DeliveryException[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<ExceptionStatus | "">("");
  const [severityFilter, setSeverityFilter] = useState<ExceptionSeverity | "">(
    "",
  );
  const [typeFilter, setTypeFilter] = useState<ExceptionType | "">("");

  const [createOpen, setCreateOpen] = useState(false);
  const [activeException, setActiveException] =
    useState<DeliveryException | null>(null);

  const loadExceptions = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await fetchExceptions({
        search: search.trim() || undefined,
        status: statusFilter || undefined,
        severity: severityFilter || undefined,
        exception_type: typeFilter || undefined,
        page: 1,
        pageSize: 100,
      });
      setExceptions(result.items);
      setTotalCount(result.total);
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to load delivery exceptions.",
      );
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter, severityFilter, typeFilter]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadExceptions();
    }, 180);
    return () => window.clearTimeout(timer);
  }, [loadExceptions]);

  const kpis = useMemo(() => {
    let open = 0;
    let escalated = 0;
    let critical = 0;
    for (const item of exceptions) {
      if (item.status === "open" || item.status === "investigating") {
        open += 1;
      }
      if (item.status === "escalated") {
        escalated += 1;
      }
      if (item.severity === "critical" && item.status !== "resolved") {
        critical += 1;
      }
    }
    return {
      total: totalCount,
      open,
      escalated,
      critical,
    };
  }, [exceptions, totalCount]);

  const statusOptions: SelectOption[] = useMemo(
    () => [
      { value: "", label: "All statuses" },
      ...EXCEPTION_STATUSES.map((s) => ({
        value: s,
        label: STATUS_LABELS[s],
      })),
    ],
    [],
  );

  const severityOptions: SelectOption[] = useMemo(
    () => [
      { value: "", label: "All severities" },
      ...EXCEPTION_SEVERITIES.map((s) => ({
        value: s,
        label: SEVERITY_LABELS[s],
      })),
    ],
    [],
  );

  const typeOptions: SelectOption[] = useMemo(
    () => [
      { value: "", label: "All types" },
      ...EXCEPTION_TYPES.map((t) => ({
        value: t,
        label: TYPE_LABELS[t],
      })),
    ],
    [],
  );

  const columns: DataTableColumn<DeliveryException>[] = useMemo(
    () => [
      {
        id: "exception",
        header: "Exception",
        isRowHeader: true,
        sortType: "text",
        sortValue: (row) => row.title,
        cell: (row) => (
          <div className="min-w-0 max-w-sm">
            <p className="truncate font-medium text-slate-900">{row.title}</p>
            <p className="mt-0.5 text-xs text-slate-500">
              <Link
                href={`/shipments/${row.shipment_id}`}
                onClick={(e) => e.stopPropagation()}
                className="font-mono text-[#0f2942] underline decoration-slate-300 underline-offset-2 hover:decoration-[#0f2942]"
              >
                {row.shipment_tracking_number ?? row.shipment_id.slice(0, 8)}
              </Link>
              {row.shipment_carrier_name
                ? ` · ${row.shipment_carrier_name}`
                : ""}
            </p>
          </div>
        ),
      },
      {
        id: "type",
        header: "Type",
        sortType: "text",
        sortValue: (row) => TYPE_LABELS[row.exception_type],
        cell: (row) => (
          <Badge tone="neutral">{TYPE_LABELS[row.exception_type]}</Badge>
        ),
      },
      {
        id: "severity",
        header: "Severity",
        sortType: "number",
        sortValue: (row) => SEVERITY_RANK[row.severity],
        cell: (row) => <ExceptionSeverityBadge severity={row.severity} />,
      },
      {
        id: "status",
        header: "Status",
        sortType: "text",
        sortValue: (row) => STATUS_LABELS[row.status],
        cell: (row) => <ExceptionStatusBadge status={row.status} />,
      },
      {
        id: "reported_at",
        header: "Reported At",
        sortType: "date",
        sortValue: (row) => row.created_at,
        cell: (row) => (
          <span className="tabular-nums text-xs text-slate-600 whitespace-nowrap">
            {formatDateTime(row.created_at)}
          </span>
        ),
      },
      {
        id: "actions",
        header: "Actions",
        align: "right",
        cell: (row) => (
          <Button
            type="button"
            variant={canMutate ? "secondary" : "ghost"}
            size="sm"
            onClick={(e) => {
              e.stopPropagation();
              setActiveException(row);
            }}
          >
            {canMutate ? "Manage" : "View"}
          </Button>
        ),
      },
    ],
    [canMutate],
  );

  const hasActiveFilters = Boolean(
    search.trim() || statusFilter || severityFilter || typeFilter,
  );

  function resetFilters() {
    setSearch("");
    setStatusFilter("");
    setSeverityFilter("");
    setTypeFilter("");
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Delivery Exceptions
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Triage delays, damage reports, customs holds, and escalations across
            active freight.
          </p>
        </div>

        {canMutate && (
          <Button
            type="button"
            variant="primary"
            onClick={() => setCreateOpen(true)}
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Report Exception
          </Button>
        )}
      </div>

      {!canMutate && (
        <div
          role="note"
          className="flex items-start gap-2.5 rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-700"
        >
          <AlertTriangle
            className="mt-0.5 h-4 w-4 shrink-0 text-slate-500"
            aria-hidden="true"
          />
          <span>
            You have read-only <strong>Viewer</strong> access. Contact an
            administrator or dispatcher to report or update delivery exceptions.
          </span>
        </div>
      )}

      {error && (
        <ErrorBanner
          title="Could not load exceptions"
          message={error}
          onDismiss={() => setError(null)}
          action={
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => void loadExceptions()}
            >
              Retry
            </Button>
          }
        />
      )}

      {loading && exceptions.length === 0 ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <SkeletonCard />
          <SkeletonCard />
          <SkeletonCard />
          <SkeletonCard />
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Card>
            <CardContent className="p-5">
              <p className="text-xs font-medium text-slate-500">
                Total Exceptions
              </p>
              <p className="mt-2 text-3xl font-semibold tabular-nums tracking-tight text-slate-900">
                {kpis.total}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Matching current filter criteria
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-5">
              <p className="text-xs font-medium text-slate-500">
                Open & Investigating
              </p>
              <p className="mt-2 text-3xl font-semibold tabular-nums tracking-tight text-amber-700">
                {kpis.open}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Active queue awaiting resolution
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-5">
              <p className="text-xs font-medium text-slate-500">Escalated</p>
              <p className="mt-2 text-3xl font-semibold tabular-nums tracking-tight text-red-700">
                {kpis.escalated}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Requires carrier or lead intervention
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-5">
              <p className="text-xs font-medium text-slate-500">
                Critical Unresolved
              </p>
              <p className="mt-2 text-3xl font-semibold tabular-nums tracking-tight text-red-800">
                {kpis.critical}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Highest severity open incidents
              </p>
            </CardContent>
          </Card>
        </div>
      )}

      <Card>
        <CardContent className="p-4">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-5">
            <div className="relative lg:col-span-2">
              <Search
                className="pointer-events-none absolute top-[30px] left-3 h-4 w-4 text-slate-400"
                aria-hidden="true"
              />
              <Input
                label="Search exceptions"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search title, description, or tracking #..."
                className="pl-9"
              />
            </div>

            <Select
              label="Status"
              value={statusFilter}
              onChange={(e) =>
                setStatusFilter(e.target.value as ExceptionStatus | "")
              }
              options={statusOptions}
            />

            <Select
              label="Severity"
              value={severityFilter}
              onChange={(e) =>
                setSeverityFilter(e.target.value as ExceptionSeverity | "")
              }
              options={severityOptions}
            />

            <Select
              label="Exception Type"
              value={typeFilter}
              onChange={(e) =>
                setTypeFilter(e.target.value as ExceptionType | "")
              }
              options={typeOptions}
            />
          </div>

          {hasActiveFilters && (
            <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-3">
              <p className="text-xs text-slate-500">
                Showing {exceptions.length} of {totalCount} matching exceptions
              </p>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={resetFilters}
              >
                Clear filters
              </Button>
            </div>
          )}
        </CardContent>
      </Card>

      {loading ? (
        <SkeletonTable rows={6} />
      ) : (
        <DataTable
          id="exceptions-table"
          caption="Delivery exceptions queue"
          columns={columns}
          data={exceptions}
          rowKey={(row) => row.id}
          defaultSortId="reported_at"
          defaultSortDirection="descending"
          emptyTitle="No delivery exceptions found"
          emptyDescription={
            hasActiveFilters
              ? "Try adjusting your search or filter selections."
              : "All shipments are currently operating without logged exceptions."
          }
          onRowClick={(row) => setActiveException(row)}
        />
      )}

      {canMutate && (
        <ExceptionFormDialog
          open={createOpen}
          onClose={() => setCreateOpen(false)}
          onCreated={() => {
            void loadExceptions();
          }}
        />
      )}

      <ExceptionResolveDialog
        exception={activeException}
        open={Boolean(activeException)}
        onClose={() => setActiveException(null)}
        onUpdated={() => {
          void loadExceptions();
        }}
        readOnly={!canMutate}
      />
    </div>
  );
}
