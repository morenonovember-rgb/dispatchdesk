import { reportQuerySchema } from "@/contracts/api";
import { requireOrgContext } from "@/lib/auth/context";
import { handleRouteError } from "@/lib/auth/http";
import { BadRequestError } from "@/lib/auth/rbac";
import { exportShipmentsCsvService } from "@/lib/services/reports";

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

    const csv = await exportShipmentsCsvService(ctx, parsed.data.days);
    return new Response(csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": 'attachment; filename="dispatchdesk-shipments.csv"',
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    return handleRouteError(err);
  }
}
