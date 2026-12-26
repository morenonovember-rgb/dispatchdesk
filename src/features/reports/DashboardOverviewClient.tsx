"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  Package,
  RefreshCw,
} from "lucide-react";
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  EmptyState,
  ErrorBanner,
  ExceptionSeverityBadge,
  ExceptionStatusBadge,
  RoleBadge,
  ShipmentStatusBadge,
  SkeletonCard,
  SkeletonTable,
} from "@/components/ui";
import type { OrgRole } from "@/types/database";
import type { DeliveryException, ReportOverview, Shipment } from "@/types/domain";
import {
  fetchRecentShipments,
  fetchReportOverview,
  fetchUrgentExceptions,
} from "./api";

export interface DashboardOverviewClientProps {
  orgName: string;
  role: OrgRole;
}

function formatPercent(value: number): string {
  return `${Number.isFinite(value) ? value.toFixed(1) : "0.0"}%`;
}

function formatShortDate(value: string | null): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
  });
}

export function DashboardOverviewClient({
  orgName,
  role,
}: DashboardOverviewClientProps) {
  const [overview, setOverview] = useState<ReportOverview | null>(null);
  const [recentShipments, setRecentShipments] = useState<Shipment[]>([]);
  const [urgentExceptions, setUrgentExceptions] = useState<DeliveryException[]>(
    [],
  );
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [overviewData, shipmentsData, exceptionsData] = await Promise.all([
        fetchReportOverview(30),
        fetchRecentShipments(),
        fetchUrgentExceptions(),
      ]);
      setOverview(overviewData);
      setRecentShipments(shipmentsData.items);
      setUrgentExceptions(
        exceptionsData.items
          .filter((exc) => exc.status !== "resolved")
          .slice(0, 5),
      );
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to load dispatch overview.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-white p-6 shadow-[0_1px_2px_rgba(15,23,42,0.04)] lg:flex-row lg:items-center lg:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
              {orgName} Dispatch Overview
            </h1>
            <RoleBadge role={role} />
          </div>
          <p className="mt-1.5 text-sm text-slate-600">
            Real-time freight execution, exception triage, and 30-day delivery
            performance for your operations desk.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/shipments"
            className="inline-flex h-9 items-center justify-center gap-2 rounded-md bg-[#0f2942] px-3.5 text-sm font-medium text-white shadow-sm transition-colors hover:bg-[#1a3a5c]"
          >
            <Package className="h-4 w-4" aria-hidden="true" />
            View Shipments
          </Link>
          <Link
            href="/exceptions"
            className="inline-flex h-9 items-center justify-center gap-2 rounded-md border border-slate-300 bg-white px-3.5 text-sm font-medium text-slate-800 shadow-sm transition-colors hover:bg-slate-50"
          >
            <AlertTriangle className="h-4 w-4" aria-hidden="true" />
            Exceptions Queue
          </Link>
          <Link
            href="/reports"
            className="inline-flex h-9 items-center justify-center gap-2 rounded-md border border-slate-300 bg-white px-3.5 text-sm font-medium text-slate-800 shadow-sm transition-colors hover:bg-slate-50"
          >
            <BarChart3 className="h-4 w-4" aria-hidden="true" />
            Reports
          </Link>
        </div>
      </div>

      {error && (
        <ErrorBanner
          title="Could not load overview"
          message={error}
          onDismiss={() => setError(null)}
          action={
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => void loadDashboard()}
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              Retry
            </Button>
          }
        />
      )}

      {loading || !overview ? (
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
                Active Shipments
              </p>
              <p className="mt-2 text-3xl font-semibold tabular-nums tracking-tight text-slate-900">
                {overview.active_shipments}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Of {overview.total_shipments} total in last 30 days
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-5">
              <p className="text-xs font-medium text-slate-500">On-Time Rate</p>
              <p className="mt-2 text-3xl font-semibold tabular-nums tracking-tight text-emerald-700">
                {formatPercent(overview.on_time_delivery_rate)}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                {overview.delivered_shipments} delivered shipments
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-5">
              <p className="text-xs font-medium text-slate-500">
                Open Exceptions
              </p>
              <p className="mt-2 text-3xl font-semibold tabular-nums tracking-tight text-amber-700">
                {overview.open_exceptions}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                {formatPercent(overview.exception_rate)} exception rate
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-5">
              <p className="text-xs font-medium text-slate-500">
                Critical Alerts
              </p>
              <p className="mt-2 text-3xl font-semibold tabular-nums tracking-tight text-red-700">
                {overview.critical_exceptions}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Require immediate dispatcher action
              </p>
            </CardContent>
          </Card>
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader className="flex-row items-center justify-between gap-2">
            <div>
              <CardTitle>Recent Shipments</CardTitle>
              <CardDescription>
                Latest freight movements across your active lanes.
              </CardDescription>
            </div>
            <Link
              href="/shipments"
              className="inline-flex items-center gap-1 text-xs font-medium text-[#0f2942] hover:underline"
            >
              All shipments
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </CardHeader>
          <CardContent className="p-0">
            {loading ? (
              <div className="p-4">
                <SkeletonTable rows={5} />
              </div>
            ) : recentShipments.length === 0 ? (
              <div className="p-6">
                <EmptyState
                  title="No shipments yet"
                  description="Create your first shipment to start tracking freight execution."
                />
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                      <th scope="col" className="px-5 py-3">
                        Tracking #
                      </th>
                      <th scope="col" className="px-4 py-3">
                        Carrier
                      </th>
                      <th scope="col" className="px-4 py-3">
                        Route
                      </th>
                      <th scope="col" className="px-4 py-3">
                        Status
                      </th>
                      <th scope="col" className="px-5 py-3 text-right">
                        ETA
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {recentShipments.map((shipment) => (
                      <tr
                        key={shipment.id}
                        className="transition-colors hover:bg-slate-50"
                      >
                        <td className="px-5 py-3">
                          <Link
                            href={`/shipments/${shipment.id}`}
                            className="font-mono text-xs font-semibold text-[#0f2942] underline decoration-slate-300 underline-offset-2 hover:decoration-[#0f2942]"
                          >
                            {shipment.tracking_number}
                          </Link>
                          <p className="text-xs text-slate-500 truncate max-w-[180px]">
                            {shipment.consignee_name}
                          </p>
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-700 whitespace-nowrap">
                          {shipment.carrier_name}
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-600 whitespace-nowrap">
                          {shipment.origin_address.city},{" "}
                          {shipment.origin_address.state} →{" "}
                          {shipment.destination_address.city},{" "}
                          {shipment.destination_address.state}
                        </td>
                        <td className="px-4 py-3">
                          <ShipmentStatusBadge status={shipment.status} />
                        </td>
                        <td className="px-5 py-3 text-right text-xs tabular-nums text-slate-600 whitespace-nowrap">
                          {formatShortDate(shipment.estimated_delivery_at)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex-row items-center justify-between gap-2">
            <div>
              <CardTitle>Active Exceptions</CardTitle>
              <CardDescription>
                Priority incidents requiring review.
              </CardDescription>
            </div>
            <Link
              href="/exceptions"
              className="inline-flex items-center gap-1 text-xs font-medium text-[#0f2942] hover:underline"
            >
              Queue
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </CardHeader>
          <CardContent className="p-0">
            {loading ? (
              <div className="space-y-3 p-5">
                <SkeletonCard />
                <SkeletonCard />
              </div>
            ) : urgentExceptions.length === 0 ? (
              <div className="p-6">
                <EmptyState
                  title="Clear queue"
                  description="No active delivery exceptions require triage."
                />
              </div>
            ) : (
              <ul className="divide-y divide-slate-200">
                {urgentExceptions.map((exc) => (
                  <li
                    key={exc.id}
                    className="px-5 py-3.5 transition-colors hover:bg-slate-50"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-sm font-medium text-slate-900 line-clamp-1">
                        {exc.title}
                      </p>
                      <ExceptionSeverityBadge severity={exc.severity} />
                    </div>
                    <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2">
                      <Link
                        href={`/shipments/${exc.shipment_id}`}
                        className="font-mono text-xs text-[#0f2942] underline decoration-slate-300 underline-offset-2 hover:decoration-[#0f2942]"
                      >
                        {exc.shipment_tracking_number ??
                          exc.shipment_id.slice(0, 8)}
                      </Link>
                      <ExceptionStatusBadge status={exc.status} />
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
