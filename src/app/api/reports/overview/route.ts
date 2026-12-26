import { reportQuerySchema } from "@/contracts/api";
import { requireOrgContext } from "@/lib/auth/context";
import { handleRouteError, jsonOk } from "@/lib/auth/http";
import { BadRequestError } from "@/lib/auth/rbac";
import { getReportOverviewService } from "@/lib/services/reports";

export async function GET(req: Request) {
  try {
    const ctx = await requireOrgContext();
    const { searchParams } = new URL(req.url);
    const parsed = reportQuerySchema.safeParse({
      days: searchParams.get("days") ?? undefined,
    });
    if (!parsed.success) {
      throw new BadRequestError(
        "Invalid query parameters.",
        parsed.error.flatten().fieldErrors,
      );
    }

    const overview = await getReportOverviewService(ctx, parsed.data.days);
    return jsonOk(overview);
  } catch (err) {
    return handleRouteError(err);
  }
}
