import {
  EXCEPTION_SEVERITIES,
  EXCEPTION_TYPES,
  SHIPMENT_STATUSES,
} from "@/contracts/api";
import { getRepository } from "@/lib/repositories";
import { toCsv } from "@/lib/utils/csv";
import type { ShipmentStatus } from "@/types/database";
import type {
  CarrierMetric,
  DailyVolumePoint,
  ExceptionBreakdown,
  OrgContext,
  ReportOverview,
} from "@/types/domain";

const ACTIVE_STATUSES: ReadonlySet<ShipmentStatus> = new Set([
  "draft",
  "booked",
  "in_transit",
  "out_for_delivery",
  "exception",
]);

const OPEN_EXCEPTION_STATUSES = new Set([
  "open",
  "investigating",
  "escalated",
]);

const SEVERITY_LABELS: Record<string, string> = {
  low: "Low",
  medium: "Medium",
  high: "High",
  critical: "Critical",
};

const TYPE_LABELS: Record<string, string> = {
  delay: "Delay",
  damaged: "Damaged",
  lost: "Lost",
  customs_hold: "Customs Hold",
  address_issue: "Address Issue",
  weather: "Weather",
  refused: "Refused",
  other: "Other",
};

function roundOneDecimal(value: number): number {
  return Math.round(value * 10) / 10;
}

function getUtcDateKey(iso: string): string {
  return iso.slice(0, 10);
}

function computeSinceIso(days: number): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() - days);
  d.setUTCHours(0, 0, 0, 0);
  return d.toISOString();
}

export async function getReportOverviewService(
  ctx: OrgContext,
  days: number,
): Promise<ReportOverview> {
  const repo = getRepository();
  const sinceIso = computeSinceIso(days);

  const [shipments, exceptions] = await Promise.all([
    repo.listAllShipmentsForReport(ctx, sinceIso),
    repo.listAllExceptionsForReport(ctx, sinceIso),
  ]);

  const statusCounts: Record<ShipmentStatus, number> = {
    draft: 0,
    booked: 0,
    in_transit: 0,
    out_for_delivery: 0,
    delivered: 0,
    exception: 0,
    cancelled: 0,
  };

  for (const status of SHIPMENT_STATUSES) {
    statusCounts[status] = 0;
  }

  let activeShipments = 0;
  let deliveredShipments = 0;
  let cancelledShipments = 0;
  let onTimeCount = 0;

  for (const s of shipments) {
    statusCounts[s.status] = (statusCounts[s.status] ?? 0) + 1;
    if (ACTIVE_STATUSES.has(s.status)) {
      activeShipments += 1;
    }
    if (s.status === "delivered") {
      deliveredShipments += 1;
      if (!s.estimated_delivery_at) {
        onTimeCount += 1;
      } else if (
        s.actual_delivery_at &&
        Date.parse(s.actual_delivery_at) <= Date.parse(s.estimated_delivery_at)
      ) {
        onTimeCount += 1;
      }
    }
    if (s.status === "cancelled") {
      cancelledShipments += 1;
    }
  }

  const totalShipments = shipments.length;
  const onTimeDeliveryRate =
    deliveredShipments > 0
      ? roundOneDecimal((onTimeCount / deliveredShipments) * 100)
      : 0;

  let openExceptions = 0;
  let criticalExceptions = 0;
  const shipmentIdsWithExceptions = new Set<string>();
  const severityCounts = new Map<string, number>();
  const typeCounts = new Map<string, number>();

  for (const sev of EXCEPTION_SEVERITIES) {
    severityCounts.set(sev, 0);
  }
  for (const type of EXCEPTION_TYPES) {
    typeCounts.set(type, 0);
  }

  const shipmentById = new Map(shipments.map((s) => [s.id, s]));

  for (const exc of exceptions) {
    if (shipmentById.has(exc.shipment_id)) {
      shipmentIdsWithExceptions.add(exc.shipment_id);
    }
    if (OPEN_EXCEPTION_STATUSES.has(exc.status)) {
      openExceptions += 1;
      if (exc.severity === "critical") {
        criticalExceptions += 1;
      }
    }
    severityCounts.set(
      exc.severity,
      (severityCounts.get(exc.severity) ?? 0) + 1,
    );
    typeCounts.set(
      exc.exception_type,
      (typeCounts.get(exc.exception_type) ?? 0) + 1,
    );
  }

  const exceptionRate =
    totalShipments > 0
      ? roundOneDecimal((shipmentIdsWithExceptions.size / totalShipments) * 100)
      : 0;

  const exceptionsBySeverity: ExceptionBreakdown[] = EXCEPTION_SEVERITIES.map(
    (key) => ({
      key,
      label: SEVERITY_LABELS[key] ?? key,
      count: severityCounts.get(key) ?? 0,
    }),
  );

  const exceptionsByType: ExceptionBreakdown[] = EXCEPTION_TYPES.map((key) => ({
    key,
    label: TYPE_LABELS[key] ?? key,
    count: typeCounts.get(key) ?? 0,
  })).filter((entry) => entry.count > 0);

  // Carrier performance metrics
  const carrierMap = new Map<
    string,
    {
      total: number;
      delivered: number;
      onTime: number;
      openExceptions: number;
    }
  >();

  for (const s of shipments) {
    const entry = carrierMap.get(s.carrier_name) ?? {
      total: 0,
      delivered: 0,
      onTime: 0,
      openExceptions: 0,
    };
    entry.total += 1;
    if (s.status === "delivered") {
      entry.delivered += 1;
      if (
        !s.estimated_delivery_at ||
        (s.actual_delivery_at &&
          Date.parse(s.actual_delivery_at) <=
            Date.parse(s.estimated_delivery_at))
      ) {
        entry.onTime += 1;
      }
    }
    carrierMap.set(s.carrier_name, entry);
  }

  for (const exc of exceptions) {
    if (!OPEN_EXCEPTION_STATUSES.has(exc.status)) continue;
    const shipment = shipmentById.get(exc.shipment_id);
    if (!shipment) continue;
    const entry = carrierMap.get(shipment.carrier_name);
    if (entry) {
      entry.openExceptions += 1;
    }
  }

  const carrierPerformance: CarrierMetric[] = Array.from(carrierMap.entries())
    .map(([carrier_name, m]) => ({
      carrier_name,
      total_shipments: m.total,
      delivered_shipments: m.delivered,
      on_time_deliveries: m.onTime,
      on_time_rate:
        m.delivered > 0 ? roundOneDecimal((m.onTime / m.delivered) * 100) : 0,
      open_exceptions: m.openExceptions,
    }))
    .sort((a, b) => b.total_shipments - a.total_shipments);

  // Continuous daily volume series (capped to last 30 days for clean charts)
  const seriesDays = Math.min(Math.max(days, 7), 30);
  const dailyMap = new Map<string, DailyVolumePoint>();
  const today = new Date();
  today.setUTCHours(0, 0, 0, 0);

  for (let offset = seriesDays - 1; offset >= 0; offset -= 1) {
    const d = new Date(today);
    d.setUTCDate(today.getUTCDate() - offset);
    const key = d.toISOString().slice(0, 10);
    dailyMap.set(key, {
      date: key,
      created: 0,
      delivered: 0,
      exceptions: 0,
    });
  }

  for (const s of shipments) {
    const createdKey = getUtcDateKey(s.created_at);
    const createdBucket = dailyMap.get(createdKey);
    if (createdBucket) {
      createdBucket.created += 1;
    }
    if (s.status === "delivered" && s.actual_delivery_at) {
      const deliveredKey = getUtcDateKey(s.actual_delivery_at);
      const deliveredBucket = dailyMap.get(deliveredKey);
      if (deliveredBucket) {
        deliveredBucket.delivered += 1;
      }
    }
  }

  for (const exc of exceptions) {
    const excKey = getUtcDateKey(exc.created_at);
    const excBucket = dailyMap.get(excKey);
    if (excBucket) {
      excBucket.exceptions += 1;
    }
  }

  return {
    period_days: days,
    total_shipments: totalShipments,
    active_shipments: activeShipments,
    delivered_shipments: deliveredShipments,
    cancelled_shipments: cancelledShipments,
    on_time_delivery_rate: onTimeDeliveryRate,
    open_exceptions: openExceptions,
    critical_exceptions: criticalExceptions,
    exception_rate: exceptionRate,
    status_counts: statusCounts,
    exceptions_by_severity: exceptionsBySeverity,
    exceptions_by_type: exceptionsByType,
    carrier_performance: carrierPerformance,
    daily_volume: Array.from(dailyMap.values()),
  };
}

export async function exportShipmentsCsvService(
  ctx: OrgContext,
  days: number,
): Promise<string> {
  const repo = getRepository();
  const sinceIso = computeSinceIso(days);
  const shipments = await repo.listAllShipmentsForReport(ctx, sinceIso);

  const sorted = [...shipments].sort((a, b) =>
    b.created_at.localeCompare(a.created_at),
  );

  const headers = [
    "Tracking Number",
    "Reference Code",
    "Carrier",
    "Service Level",
    "Status",
    "Shipper",
    "Consignee",
    "Origin City",
    "Origin State",
    "Origin Country",
    "Destination City",
    "Destination State",
    "Destination Country",
    "Weight (kg)",
    "Packages",
    "Estimated Delivery",
    "Actual Delivery",
    "Created At",
  ];

  const rows = sorted.map((s) => [
    s.tracking_number,
    s.reference_code ?? "",
    s.carrier_name,
    s.service_level,
    s.status,
    s.shipper_name,
    s.consignee_name,
    s.origin_address.city,
    s.origin_address.state,
    s.origin_address.country,
    s.destination_address.city,
    s.destination_address.state,
    s.destination_address.country,
    s.weight_kg ?? "",
    s.package_count,
    s.estimated_delivery_at ?? "",
    s.actual_delivery_at ?? "",
    s.created_at,
  ]);

  return toCsv(headers, rows);
}
