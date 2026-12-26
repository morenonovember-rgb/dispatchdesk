import { randomUUID } from "node:crypto";
import { createOrgSchema } from "@/contracts/api";
import {
  ACTIVE_ORG_COOKIE,
  buildSessionCookieOptions,
  requireAuth,
} from "@/lib/auth/context";
import { handleRouteError, jsonOk, parseJsonBody } from "@/lib/auth/http";
import { getRepository } from "@/lib/repositories";

const ONE_WEEK_SECONDS = 60 * 60 * 24 * 7;

function slugifyOrgName(name: string): string {
  const base = name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return base.length >= 2 ? base : `org-${randomUUID().slice(0, 8)}`;
}

export async function GET() {
  try {
    const session = await requireAuth();
    return jsonOk(session.organizations);
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function POST(req: Request) {
  try {
    const session = await requireAuth();
    const body = await parseJsonBody(req, createOrgSchema);
    const repo = getRepository();

    const slug = body.slug ?? slugifyOrgName(body.name);
    const org = await repo.createOrganization(session.user.id, body.name, slug);

    const res = jsonOk(org, 201);
    res.cookies.set(
      ACTIVE_ORG_COOKIE,
      org.id,
      buildSessionCookieOptions(ONE_WEEK_SECONDS),
    );
    return res;
  } catch (err) {
    return handleRouteError(err);
  }
}
