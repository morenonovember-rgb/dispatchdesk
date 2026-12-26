import type {
  ApiError,
  ApiSuccess,
  CreateExceptionInput,
  ExceptionQueryInput,
  UpdateExceptionInput,
} from "@/contracts/api";
import type {
  DeliveryException,
  PaginatedResult,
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

export async function fetchExceptions(
  query: Partial<ExceptionQueryInput> = {},
): Promise<PaginatedResult<DeliveryException>> {
  const params = new URLSearchParams();
  if (query.search) params.set("search", query.search);
  if (query.status) params.set("status", query.status);
  if (query.severity) params.set("severity", query.severity);
  if (query.exception_type) params.set("exception_type", query.exception_type);
  if (query.shipment_id) params.set("shipment_id", query.shipment_id);
  if (query.page) params.set("page", String(query.page));
  if (query.pageSize) params.set("pageSize", String(query.pageSize));

  const qs = params.toString();
  const res = await fetch(`/api/exceptions${qs ? `?${qs}` : ""}`, {
    method: "GET",
    cache: "no-store",
  });
  return parseApiResponse<PaginatedResult<DeliveryException>>(res);
}

export async function fetchExceptionById(
  id: string,
): Promise<DeliveryException> {
  const res = await fetch(`/api/exceptions/${encodeURIComponent(id)}`, {
    method: "GET",
    cache: "no-store",
  });
  return parseApiResponse<DeliveryException>(res);
}

export async function createException(
  input: CreateExceptionInput,
): Promise<DeliveryException> {
  const res = await fetch("/api/exceptions", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  return parseApiResponse<DeliveryException>(res);
}

export async function updateException(
  id: string,
  input: UpdateExceptionInput,
): Promise<DeliveryException> {
  const res = await fetch(`/api/exceptions/${encodeURIComponent(id)}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  return parseApiResponse<DeliveryException>(res);
}

export async function fetchShipmentsForSelect(): Promise<Shipment[]> {
  const res = await fetch("/api/shipments?pageSize=100", {
    method: "GET",
    cache: "no-store",
  });
  const result = await parseApiResponse<PaginatedResult<Shipment>>(res);
  return result.items;
}
