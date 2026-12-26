"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Download, RefreshCw } from "lucide-react";
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  DataTable,
  EmptyState,
  ErrorBanner,
  Select,
  SkeletonCard,
  SkeletonTable,
  type SelectOption,
} from "@/components/ui";
import type { DataTableColumn } from "@/contracts/components";
import type {
  CarrierMetric,
  DailyVolumePoint,
  ExceptionBreakdown,
  ReportOverview,
} from "@/types/domain";
import { fetchReportOverview, getExportCsvUrl } from "./api";

const RANGE_OPTIONS: SelectOption[] = [
  { value: "7", label: "Last 7 days" },
  { value: "14", label: "Last 14 days" },
  { value: "30", label: "Last 30 days" },
  { value: "90", label: "Last 90 days" },
];

const SEVERITY_COLORS: Record<string, string> = {
  critical: "#991b1b",
  high: "#b45309",
  medium: "#0369a1",
  low: "#64748b",
};

function formatPercent(value: number): string {
  return `${Number.isFinite(value) ? value.toFixed(1) : "0.0"}%`;
}

function formatShortDate(isoDate: string): string {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return isoDate;
  return date.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

interface DailyVolumeChartProps {
  data: DailyVolumePoint[];
  periodDays: number;
}

function DailyVolumeChart({ data, periodDays }: DailyVolumeChartProps) {
  if (data.length === 0) {
    return (
      <EmptyState
        title="No volume data"
        description="No shipments were recorded in the selected date range."
      />
    );
  }

  // Show a readable subset if the range is very long (e.g., 90 days)
  const displayData = data.length > 21 ? data.slice(-21) : data;
  const maxVal = Math.max(
    1,
    ...displayData.flatMap((d) => [d.created, d.delivered, d.exceptions]),
  );
  const yTicks = [0, Math.ceil(maxVal / 2), maxVal];

  const width = 760;
  const height = 260;
  const padLeft = 42;
  const padRight = 16;
  const padTop = 20;
  const padBottom = 46;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const groupW = plotW / displayData.length;
  const barW = Math.max(4, Math.min(14, (groupW - 8) / 3));
  const labelStep = Math.max(1, Math.ceil(displayData.length / 8));

  const totalCreated = displayData.reduce((s, d) => s + d.created, 0);
  const totalDelivered = displayData.reduce((s, d) => s + d.delivered, 0);
  const totalExceptions = displayData.reduce((s, d) => s + d.exceptions, 0);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600">
        <span className="inline-flex items-center gap-1.5">
          <span
            className="h-2.5 w-2.5 rounded-sm bg-[#0f2942]"
            aria-hidden="true"
          />
          Created ({totalCreated})
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span
            className="h-2.5 w-2.5 rounded-sm bg-[#059669]"
            aria-hidden="true"
          />
          Delivered ({totalDelivered})
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span
            className="h-2.5 w-2.5 rounded-sm bg-[#dc2626]"
            aria-hidden="true"
          />
          Exceptions ({totalExceptions})
        </span>
        {data.length > displayData.length && (
          <span className="text-slate-400">
            Showing most recent {displayData.length} of {data.length} days
          </span>
        )}
      </div>

      <div className="w-full overflow-x-auto">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          role="img"
          aria-label={`Daily shipment volume grouped bar chart over ${periodDays} days: ${totalCreated} created, ${totalDelivered} delivered, ${totalExceptions} exceptions.`}
          className="h-auto w-full min-w-[520px]"
        >
          {/* Horizontal gridlines & Y axis labels */}
          {yTicks.map((tick) => {
            const y = padTop + plotH - (tick / maxVal) * plotH;
            return (
              <g key={tick}>
                <line
                  x1={padLeft}
                  y1={y}
                  x2={width - padRight}
                  y2={y}
                  stroke="#e2e8f0"
                  strokeDasharray={tick === 0 ? undefined : "3 3"}
                />
                <text
                  x={padLeft - 8}
                  y={y + 4}
                  textAnchor="end"
                  className="fill-slate-500 text-[11px] tabular-nums"
                >
                  {tick}
                </text>
              </g>
            );
          })}

          {/* Axis baseline */}
          <line
            x1={padLeft}
            y1={padTop + plotH}
            x2={width - padRight}
            y2={padTop + plotH}
            stroke="#cbd5e1"
          />

          {/* Bars */}
          {displayData.map((point, index) => {
            const groupX = padLeft + index * groupW;
            const totalBarsW = barW * 3 + 4;
            const startX = groupX + (groupW - totalBarsW) / 2;

            const hCreated = (point.created / maxVal) * plotH;
            const hDelivered = (point.delivered / maxVal) * plotH;
            const hExceptions = (point.exceptions / maxVal) * plotH;
            const shortDate = formatShortDate(point.date);

            return (
              <g key={point.date}>
                <rect
                  x={startX}
                  y={padTop + plotH - hCreated}
                  width={barW}
                  height={Math.max(0, hCreated)}
                  rx={2}
                  fill="#0f2942"
                >
                  <title>{`${shortDate}: ${point.created} created`}</title>
                </rect>
                <rect
                  x={startX + barW + 2}
                  y={padTop + plotH - hDelivered}
                  width={barW}
                  height={Math.max(0, hDelivered)}
                  rx={2}
                  fill="#059669"
                >
                  <title>{`${shortDate}: ${point.delivered} delivered`}</title>
                </rect>
                <rect
                  x={startX + (barW + 2) * 2}
                  y={padTop + plotH - hExceptions}
                  width={barW}
                  height={Math.max(0, hExceptions)}
                  rx={2}
                  fill="#dc2626"
                >
                  <title>{`${shortDate}: ${point.exceptions} exceptions`}</title>
                </rect>

                {index % labelStep === 0 && (
                  <text
                    x={groupX + groupW / 2}
                    y={padTop + plotH + 18}
                    textAnchor="middle"
                    className="fill-slate-500 text-[10px]"
                  >
                    {shortDate}
                  </text>
                )}
              </g>
            );
          })}

          <text
            x={padLeft + plotW / 2}
            y={height - 6}
            textAnchor="middle"
            className="fill-slate-500 text-[11px] font-medium"
          >
            Date
          </text>
        </svg>
      </div>
    </div>
  );
}

interface HorizontalBarChartProps {
  title: string;
  items: ExceptionBreakdown[];
  colorForKey?: (key: string) => string;
  defaultColor?: string;
}

function HorizontalBarChart({
  title,
  items,
  colorForKey,
  defaultColor = "#0f2942",
}: HorizontalBarChartProps) {
  if (items.length === 0) {
    return (
      <EmptyState
        title="No exception data"
        description="No exceptions recorded in this period."
      />
    );
  }

  const maxCount = Math.max(1, ...items.map((item) => item.count));
  const rowH = 34;
  const padTop = 8;
  const padBottom = 16;
  const labelW = 112;
  const countW = 42;
  const width = 460;
  const barAreaW = width - labelW - countW - 16;
  const height = padTop + items.length * rowH + padBottom;

  const summary = items.map((i) => `${i.label}: ${i.count}`).join(", ");

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      role="img"
      aria-label={`${title}. ${summary}.`}
      className="h-auto w-full"
    >
      {items.map((item, idx) => {
        const y = padTop + idx * rowH;
        const barW = Math.max(
          item.count > 0 ? 4 : 0,
          (item.count / maxCount) * barAreaW,
        );
        const fill = colorForKey ? colorForKey(item.key) : defaultColor;

        return (
          <g key={item.key}>
            <text
              x={labelW - 8}
              y={y + 18}
              textAnchor="end"
              className="fill-slate-700 text-[12px] font-medium"
            >
              {item.label}
            </text>
            <rect
              x={labelW}
              y={y + 6}
              width={barAreaW}
              height={16}
              rx={4}
              fill="#f1f5f9"
            />
            <rect
              x={labelW}
              y={y + 6}
              width={barW}
              height={16}
              rx={4}
              fill={fill}
            >
              <title>{`${item.label}: ${item.count}`}</title>
            </rect>
            <text
              x={labelW + barAreaW + 10}
              y={y + 18}
              textAnchor="start"
              className="fill-slate-900 text-[12px] font-semibold tabular-nums"
            >
              {item.count}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

export function ReportsPageClient() {
  const [days, setDays] = useState(30);
  const [report, setReport] = useState<ReportOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadReport = useCallback(async (selectedDays: number) => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchReportOverview(selectedDays);
      setReport(data);
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to load operational reports.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadReport(days);
  }, [days, loadReport]);

  const carrierColumns: DataTableColumn<CarrierMetric>[] = useMemo(
    () => [
      {
        id: "carrier",
        header: "Carrier",
        isRowHeader: true,
        sortType: "text",
        sortValue: (row) => row.carrier_name,
        cell: (row) => (
          <span className="font-medium text-slate-900">{row.carrier_name}</span>
        ),
      },
      {
        id: "total_shipments",
        header: "Shipments",
        align: "right",
        sortType: "number",
        sortValue: (row) => row.total_shipments,
        cell: (row) => (
          <span className="tabular-nums text-slate-700">
            {row.total_shipments}
          </span>
        ),
      },
      {
        id: "delivered_shipments",
        header: "Delivered",
        align: "right",
        sortType: "number",
        sortValue: (row) => row.delivered_shipments,
        cell: (row) => (
          <span className="tabular-nums text-slate-700">
            {row.delivered_shipments}
          </span>
        ),
      },
      {
        id: "on_time_rate",
        header: "On-Time Rate",
        align: "right",
        sortType: "number",
        sortValue: (row) => row.on_time_rate,
        cell: (row) => (
          <span
            className={`font-medium tabular-nums ${
              row.on_time_rate >= 90
                ? "text-emerald-700"
                : row.on_time_rate >= 75
                  ? "text-amber-700"
                  : "text-red-700"
            }`}
          >
            {formatPercent(row.on_time_rate)}
          </span>
        ),
      },
      {
        id: "open_exceptions",
        header: "Open Exceptions",
        align: "right",
        sortType: "number",
        sortValue: (row) => row.open_exceptions,
        cell: (row) => (
          <span
            className={`tabular-nums ${
              row.open_exceptions > 0
                ? "font-medium text-red-700"
                : "text-slate-500"
            }`}
          >
            {row.open_exceptions}
          </span>
        ),
      },
    ],
    [],
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Operations Reports
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Shipment throughput, on-time delivery performance, exception
            breakdowns, and carrier metrics.
          </p>
        </div>

        <div className="flex flex-wrap items-end gap-2">
          <div className="w-40">
            <Select
              label="Date Range"
              value={String(days)}
              onChange={(e) => setDays(Number(e.target.value))}
              options={RANGE_OPTIONS}
            />
          </div>

          <Button
            type="button"
            variant="secondary"
            onClick={() => void loadReport(days)}
            disabled={loading}
          >
            <RefreshCw
              className={`h-4 w-4 ${loading ? "animate-spin" : ""}`}
              aria-hidden="true"
            />
            Refresh
          </Button>

          <a
            href={getExportCsvUrl(days)}
            download
            className="inline-flex h-9 items-center justify-center gap-2 rounded-md bg-[#0f2942] px-3.5 text-sm font-medium text-white shadow-sm transition-colors hover:bg-[#1a3a5c]"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            Export CSV
          </a>
        </div>
      </div>

      {error && (
        <ErrorBanner
          title="Could not load report"
          message={error}
          onDismiss={() => setError(null)}
          action={
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => void loadReport(days)}
            >
              Retry
            </Button>
          }
        />
      )}

      {loading || !report ? (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <SkeletonCard />
            <SkeletonCard />
            <SkeletonCard />
            <SkeletonCard />
          </div>
          <SkeletonTable rows={5} />
        </>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Card>
              <CardContent className="p-5">
                <p className="text-xs font-medium text-slate-500">
                  Total Shipments
                </p>
                <p className="mt-2 text-3xl font-semibold tabular-nums tracking-tight text-slate-900">
                  {report.total_shipments}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  {report.delivered_shipments} delivered ·{" "}
                  {report.active_shipments} active
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-5">
                <p className="text-xs font-medium text-slate-500">
                  On-Time Delivery Rate
                </p>
                <p className="mt-2 text-3xl font-semibold tabular-nums tracking-tight text-emerald-700">
                  {formatPercent(report.on_time_delivery_rate)}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Delivered on or before estimated date
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-5">
                <p className="text-xs font-medium text-slate-500">
                  Open Exceptions
                </p>
                <p className="mt-2 text-3xl font-semibold tabular-nums tracking-tight text-amber-700">
                  {report.open_exceptions}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  {report.critical_exceptions} critical requiring action
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-5">
                <p className="text-xs font-medium text-slate-500">
                  Exception Rate
                </p>
                <p className="mt-2 text-3xl font-semibold tabular-nums tracking-tight text-red-700">
                  {formatPercent(report.exception_rate)}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Percentage of shipments with exceptions
                </p>
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader>
              <CardTitle>Daily Shipment Volume</CardTitle>
              <CardDescription>
                Created, delivered, and exception counts over the last {days}{" "}
                days.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <DailyVolumeChart data={report.daily_volume} periodDays={days} />
            </CardContent>
          </Card>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>Exceptions by Severity</CardTitle>
                <CardDescription>
                  Distribution of logged exceptions by urgency tier.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <HorizontalBarChart
                  title="Exceptions by severity"
                  items={report.exceptions_by_severity}
                  colorForKey={(key) => SEVERITY_COLORS[key] ?? "#0f2942"}
                />
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Exceptions by Type</CardTitle>
                <CardDescription>
                  Root-cause categories affecting freight delivery.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <HorizontalBarChart
                  title="Exceptions by type"
                  items={report.exceptions_by_type}
                  defaultColor="#1d4ed8"
                />
              </CardContent>
            </Card>
          </div>

          <div className="space-y-3">
            <div>
              <h2 className="text-base font-semibold tracking-tight text-slate-900">
                Carrier Performance
              </h2>
              <p className="text-xs text-slate-500">
                Comparative delivery reliability and open incident count by
                carrier.
              </p>
            </div>
            <DataTable
              id="carrier-performance-table"
              caption="Carrier performance metrics"
              columns={carrierColumns}
              data={report.carrier_performance}
              rowKey={(row) => row.carrier_name}
              defaultSortId="total_shipments"
              defaultSortDirection="descending"
              emptyTitle="No carrier metrics"
              emptyDescription="No carrier shipments were recorded during this reporting window."
            />
          </div>
        </>
      )}
    </div>
  );
}
