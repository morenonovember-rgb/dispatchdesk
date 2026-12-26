import type { ApiError, ApiSuccess } from "@/contracts/api";
import type {
  DeliveryException,
  PaginatedResult,
  ReportOverview,
  Shipment,
} from "@/types/domain";

async function parseApiResponse<T>(res: Response): Promise<T> {
  let payload: ApiSuccess<T> | ApiError | null = null;
  try {
    payload = (await res.json()) as ApiSuccess<T> | ApiError;
  } catch {
    payload = null;
  }

  if (!res.ok) {
    const message =
      payload && "error" in payload && payload.error?.message
        ? payload.error.message
        : `Request failed with status ${res.status}.`;
    throw new Error(message);
  }

  if (!payload || !("data" in payload)) {
    throw new Error("Unexpected response format from server.");
  }

  return payload.data;
}

export async function fetchReportOverview(
  days: number,
): Promise<ReportOverview> {
  const res = await fetch(`/api/reports/overview?days=${days}`, {
    method: "GET",
    cache: "no-store",
  });
  return parseApiResponse<ReportOverview>(res);
}

export async function fetchRecentShipments(): Promise<
  PaginatedResult<Shipment>
> {
  const res = await fetch("/api/shipments?page=1&pageSize=6", {
    method: "GET",
    cache: "no-store",
  });
  return parseApiResponse<PaginatedResult<Shipment>>(res);
}

export async function fetchUrgentExceptions(): Promise<
  PaginatedResult<DeliveryException>
> {
  const res = await fetch("/api/exceptions?page=1&pageSize=20", {
    method: "GET",
    cache: "no-store",
  });
  return parseApiResponse<PaginatedResult<DeliveryException>>(res);
}

export function getExportCsvUrl(days: number): string {
  return `/api/reports/export?days=${days}`;
}
