import { setActiveOrgSchema } from "@/contracts/api";
import {
  ACTIVE_ORG_COOKIE,
  buildSessionCookieOptions,
  requireAuth,
} from "@/lib/auth/context";
import { handleRouteError, jsonOk, parseJsonBody } from "@/lib/auth/http";
import { ForbiddenError } from "@/lib/auth/rbac";

const ONE_WEEK_SECONDS = 60 * 60 * 24 * 7;

export async function POST(req: Request) {
  try {
    const session = await requireAuth();
    const body = await parseJsonBody(req, setActiveOrgSchema);

    const matchedOrg = session.organizations.find(
      (org) => org.id === body.organization_id,
    );
    if (!matchedOrg) {
      throw new ForbiddenError(
        "You are not a member of the requested organization.",
      );
    }

    const res = jsonOk(matchedOrg);
    res.cookies.set(
      ACTIVE_ORG_COOKIE,
      matchedOrg.id,
      buildSessionCookieOptions(ONE_WEEK_SECONDS),
    );
    return res;
  } catch (err) {
    return handleRouteError(err);
  }
}
