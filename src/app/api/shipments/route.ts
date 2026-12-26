import {
  createShipmentSchema,
  shipmentQuerySchema,
} from "@/contracts/api";
import { requireOrgContext } from "@/lib/auth/context";
import { handleRouteError, jsonOk } from "@/lib/auth/http";
import { BadRequestError } from "@/lib/auth/rbac";
import {
  createShipmentService,
  listShipmentsService,
} from "@/lib/services/shipments";

function parseShipmentQuery(url: string) {
  const { searchParams } = new URL(url);
  const raw = {
    search: searchParams.get("search") || undefined,
    status: searchParams.get("status") || undefined,
    carrier: searchParams.get("carrier") || undefined,
    page: searchParams.get("page") ?? undefined,
    pageSize: searchParams.get("pageSize") ?? undefined,
  };
  const parsed = shipmentQuerySchema.safeParse(raw);
  if (!parsed.success) {
    throw new BadRequestError(
      "Invalid query parameters.",
      parsed.error.flatten().fieldErrors,
    );
  }
  return parsed.data;
}

export async function GET(req: Request) {
  try {
    const ctx = await requireOrgContext();
    const query = parseShipmentQuery(req.url);
    const result = await listShipmentsService(ctx, query);
    return jsonOk(result);
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function POST(req: Request) {
  try {
    const ctx = await requireOrgContext(["owner", "admin", "dispatcher"]);
    let raw: unknown;
    try {
      raw = await req.json();
    } catch {
      throw new BadRequestError("Request body must be valid JSON.");
    }
    const parsed = createShipmentSchema.safeParse(raw);
    if (!parsed.success) {
      const flattened = parsed.error.flatten();
      throw new BadRequestError("Validation failed.", {
        formErrors: flattened.formErrors,
        fieldErrors: flattened.fieldErrors,
      });
    }
    const shipment = await createShipmentService(ctx, parsed.data);
    return jsonOk(shipment, 201);
  } catch (err) {
    return handleRouteError(err);
  }
}
