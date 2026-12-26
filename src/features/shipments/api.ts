import type {
  ApiError,
  ApiSuccess,
  CreateExceptionInput,
  CreateShipmentInput,
  ShipmentQueryInput,
  UpdateShipmentInput,
} from "@/contracts/api";
import type {
  DeliveryException,
  PaginatedResult,
  Shipment,
  ShipmentDetail,
  ShipmentEvent,
} from "@/types/domain";

function isApiError(payload: unknown): payload is ApiError {
  return (
    typeof payload === "object" &&
    payload !== null &&
    "error" in payload &&
    typeof (payload as { error?: unknown }).error === "object" &&
    (payload as { error?: unknown }).error !== null &&
    "message" in (payload as { error: Record<string, unknown> }).error &&
    typeof (payload as { error: { message?: unknown } }).error.message ===
      "string"
  );
}

async function parseErrorMessage(
  response: Response,
  fallback: string,
): Promise<string> {
  try {
    const body: unknown = await response.json();
    if (isApiError(body)) {
      return body.error.message;
    }
  } catch {
    // Response body is not valid JSON; fall through to fallback message.
  }
  return `${fallback} (HTTP ${response.status})`;
}

async function unwrapResponse<T>(
  response: Response,
  fallbackError: string,
): Promise<T> {
  if (!response.ok) {
    const message = await parseErrorMessage(response, fallbackError);
    throw new Error(message);
  }

  const body = (await response.json()) as ApiSuccess<T> | ApiError;
  if (isApiError(body)) {
    throw new Error(body.error.message);
  }

  return body.data;
}

export async function fetchShipments(
  params: Partial<ShipmentQueryInput> = {},
): Promise<PaginatedResult<Shipment>> {
  const searchParams = new URLSearchParams();

  if (params.search && params.search.trim().length > 0) {
    searchParams.set("search", params.search.trim());
  }
  if (params.status) {
    searchParams.set("status", params.status);
  }
  if (params.carrier && params.carrier.trim().length > 0) {
    searchParams.set("carrier", params.carrier.trim());
  }
  if (typeof params.page === "number") {
    searchParams.set("page", String(params.page));
  }
  if (typeof params.pageSize === "number") {
    searchParams.set("pageSize", String(params.pageSize));
  }

  const query = searchParams.toString();
  const url = query ? `/api/shipments?${query}` : "/api/shipments";

  const response = await fetch(url, {
    method: "GET",
    cache: "no-store",
  });

  return unwrapResponse<PaginatedResult<Shipment>>(
    response,
    "Failed to load shipments",
  );
}

export async function fetchShipmentDetail(id: string): Promise<ShipmentDetail> {
  const response = await fetch(`/api/shipments/${encodeURIComponent(id)}`, {
    method: "GET",
    cache: "no-store",
  });

  return unwrapResponse<ShipmentDetail>(
    response,
    "Failed to load shipment details",
  );
}

export async function createShipment(
  input: CreateShipmentInput,
): Promise<Shipment> {
  const response = await fetch("/api/shipments", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });

  return unwrapResponse<Shipment>(response, "Failed to create shipment");
}

export async function updateShipment(
  id: string,
  input: UpdateShipmentInput,
): Promise<Shipment> {
  const response = await fetch(`/api/shipments/${encodeURIComponent(id)}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });

  return unwrapResponse<Shipment>(response, "Failed to update shipment");
}

export async function deleteShipment(id: string): Promise<void> {
  const response = await fetch(`/api/shipments/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });

  if (!response.ok) {
    const message = await parseErrorMessage(
      response,
      "Failed to delete shipment",
    );
    throw new Error(message);
  }
}

export async function addShipmentNote(
  id: string,
  summary: string,
): Promise<ShipmentEvent> {
  const response = await fetch(
    `/api/shipments/${encodeURIComponent(id)}/timeline`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ summary }),
    },
  );

  return unwrapResponse<ShipmentEvent>(
    response,
    "Failed to add dispatch note",
  );
}

export async function createException(
  input: CreateExceptionInput,
): Promise<DeliveryException> {
  const response = await fetch("/api/exceptions", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });

  return unwrapResponse<DeliveryException>(
    response,
    "Failed to report delivery exception",
  );
}
