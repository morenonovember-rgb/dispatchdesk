import { updateShipmentSchema } from "@/contracts/api";
import { requireOrgContext } from "@/lib/auth/context";
import {
  assertUuid,
  handleRouteError,
  jsonOk,
  parseJsonBody,
} from "@/lib/auth/http";
import {
  deleteShipmentService,
  getShipmentDetailService,
  updateShipmentService,
} from "@/lib/services/shipments";

interface RouteParams {
  params: Promise<{ id: string }>;
}

export async function GET(_req: Request, context: RouteParams) {
  try {
    const ctx = await requireOrgContext();
    const { id } = await context.params;
    assertUuid(id, "shipment ID");
    const detail = await getShipmentDetailService(ctx, id);
    return jsonOk(detail);
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function PATCH(req: Request, context: RouteParams) {
  try {
    const ctx = await requireOrgContext(["owner", "admin", "dispatcher"]);
    const { id } = await context.params;
    assertUuid(id, "shipment ID");
    const body = await parseJsonBody(req, updateShipmentSchema);
    const updated = await updateShipmentService(ctx, id, body);
    return jsonOk(updated);
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function DELETE(_req: Request, context: RouteParams) {
  try {
    const ctx = await requireOrgContext(["owner", "admin"]);
    const { id } = await context.params;
    assertUuid(id, "shipment ID");
    await deleteShipmentService(ctx, id);
    return jsonOk({ deleted: true });
  } catch (err) {
    return handleRouteError(err);
  }
}
