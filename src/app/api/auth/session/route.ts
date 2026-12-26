import { requireAuth } from "@/lib/auth/context";
import { handleRouteError, jsonOk } from "@/lib/auth/http";

export async function GET() {
  try {
    const session = await requireAuth();
    return jsonOk(session);
  } catch (err) {
    return handleRouteError(err);
  }
}
