import {
  createExceptionSchema,
  exceptionQuerySchema,
} from "@/contracts/api";
import { requireOrgContext } from "@/lib/auth/context";
import { handleRouteError, jsonOk } from "@/lib/auth/http";
import { BadRequestError } from "@/lib/auth/rbac";
import {
  createExceptionService,
  listExceptionsService,
} from "@/lib/services/exceptions";

function parseExceptionQuery(url: string) {
  const { searchParams } = new URL(url);
  const raw = {
    search: searchParams.get("search") || undefined,
    status: searchParams.get("status") || undefined,
    severity: searchParams.get("severity") || undefined,
    exception_type: searchParams.get("exception_type") || undefined,
    shipment_id: searchParams.get("shipment_id") || undefined,
    page: searchParams.get("page") ?? undefined,
    pageSize: searchParams.get("pageSize") ?? undefined,
  };
  const parsed = exceptionQuerySchema.safeParse(raw);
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
    const query = parseExceptionQuery(req.url);
    const result = await listExceptionsService(ctx, query);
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
    const parsed = createExceptionSchema.safeParse(raw);
    if (!parsed.success) {
      const flattened = parsed.error.flatten();
      throw new BadRequestError("Validation failed.", {
        formErrors: flattened.formErrors,
        fieldErrors: flattened.fieldErrors,
      });
    }
    const exception = await createExceptionService(ctx, parsed.data);
    return jsonOk(exception, 201);
  } catch (err) {
    return handleRouteError(err);
  }
}
