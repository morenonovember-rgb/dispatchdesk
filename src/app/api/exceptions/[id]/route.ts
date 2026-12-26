import { updateExceptionSchema } from "@/contracts/api";
import { requireOrgContext } from "@/lib/auth/context";
import {
  assertUuid,
  handleRouteError,
  jsonOk,
  parseJsonBody,
} from "@/lib/auth/http";
import {
  getExceptionService,
  updateExceptionService,
} from "@/lib/services/exceptions";

interface RouteParams {
  params: Promise<{ id: string }>;
}

export async function GET(_req: Request, context: RouteParams) {
  try {
    const ctx = await requireOrgContext();
    const { id } = await context.params;
    assertUuid(id, "exception ID");
    const exception = await getExceptionService(ctx, id);
    return jsonOk(exception);
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function PATCH(req: Request, context: RouteParams) {
  try {
    const ctx = await requireOrgContext(["owner", "admin", "dispatcher"]);
    const { id } = await context.params;
    assertUuid(id, "exception ID");
    const body = await parseJsonBody(req, updateExceptionSchema);
    const updated = await updateExceptionService(ctx, id, body);
    return jsonOk(updated);
  } catch (err) {
    return handleRouteError(err);
  }
}
