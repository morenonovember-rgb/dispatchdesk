import { createTimelineNoteSchema } from "@/contracts/api";
import { requireOrgContext } from "@/lib/auth/context";
import {
  assertUuid,
  handleRouteError,
  jsonOk,
  parseJsonBody,
} from "@/lib/auth/http";
import {
  addShipmentNoteService,
  listShipmentTimelineService,
} from "@/lib/services/shipments";

interface RouteParams {
  params: Promise<{ id: string }>;
}

export async function GET(_req: Request, context: RouteParams) {
  try {
    const ctx = await requireOrgContext();
    const { id } = await context.params;
    assertUuid(id, "shipment ID");
    const events = await listShipmentTimelineService(ctx, id);
    return jsonOk(events);
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function POST(req: Request, context: RouteParams) {
  try {
    const ctx = await requireOrgContext(["owner", "admin", "dispatcher"]);
    const { id } = await context.params;
    assertUuid(id, "shipment ID");
    const body = await parseJsonBody(req, createTimelineNoteSchema);
    const event = await addShipmentNoteService(ctx, id, body);
    return jsonOk(event, 201);
  } catch (err) {
    return handleRouteError(err);
  }
}
