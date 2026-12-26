import { inviteMemberSchema } from "@/contracts/api";
import { requireAuth } from "@/lib/auth/context";
import {
  assertUuid,
  handleRouteError,
  jsonOk,
  parseJsonBody,
} from "@/lib/auth/http";
import {
  ForbiddenError,
  ServiceUnavailableError,
  canAssignRole,
  canManageMembers,
} from "@/lib/auth/rbac";
import { getRepository } from "@/lib/repositories";
import type { OrgContext } from "@/types/domain";

interface RouteParams {
  params: Promise<{ orgId: string }>;
}

function buildOrgContextForUrlOrg(
  session: Awaited<ReturnType<typeof requireAuth>>,
  orgId: string,
): OrgContext {
  if (session.mode === "unconfigured") {
    throw new ServiceUnavailableError();
  }
  const membership = session.organizations.find((org) => org.id === orgId);
  if (!membership) {
    throw new ForbiddenError("You are not a member of this organization.");
  }
  return {
    userId: session.user.id,
    userEmail: session.user.email,
    userName: session.user.full_name,
    organizationId: membership.id,
    role: membership.role,
    mode: session.mode,
  };
}

export async function GET(_req: Request, context: RouteParams) {
  try {
    const session = await requireAuth();
    const { orgId } = await context.params;
    assertUuid(orgId, "organization ID");

    const ctx = buildOrgContextForUrlOrg(session, orgId);
    const repo = getRepository();
    const members = await repo.listOrganizationMembers(ctx);
    return jsonOk(members);
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function POST(req: Request, context: RouteParams) {
  try {
    const session = await requireAuth();
    const { orgId } = await context.params;
    assertUuid(orgId, "organization ID");

    const ctx = buildOrgContextForUrlOrg(session, orgId);
    if (!canManageMembers(ctx.role)) {
      throw new ForbiddenError("Only owners and admins can invite members.");
    }

    const body = await parseJsonBody(req, inviteMemberSchema);
    if (!canAssignRole(ctx.role, body.role)) {
      throw new ForbiddenError(
        `Role '${ctx.role}' cannot assign the '${body.role}' role.`,
      );
    }

    const repo = getRepository();
    const member = await repo.inviteOrganizationMember(
      ctx,
      body.email,
      body.role,
    );
    return jsonOk(member, 201);
  } catch (err) {
    return handleRouteError(err);
  }
}
