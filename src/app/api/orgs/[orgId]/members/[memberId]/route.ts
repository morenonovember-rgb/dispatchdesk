import { updateMemberRoleSchema } from "@/contracts/api";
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
  params: Promise<{ orgId: string; memberId: string }>;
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

export async function PATCH(req: Request, context: RouteParams) {
  try {
    const session = await requireAuth();
    const { orgId, memberId } = await context.params;
    assertUuid(orgId, "organization ID");
    assertUuid(memberId, "member ID");

    const ctx = buildOrgContextForUrlOrg(session, orgId);
    if (!canManageMembers(ctx.role)) {
      throw new ForbiddenError(
        "Only owners and admins can update member roles.",
      );
    }

    const body = await parseJsonBody(req, updateMemberRoleSchema);
    if (!canAssignRole(ctx.role, body.role)) {
      throw new ForbiddenError(
        `Role '${ctx.role}' cannot assign the '${body.role}' role.`,
      );
    }

    const repo = getRepository();
    const updated = await repo.updateOrganizationMemberRole(
      ctx,
      memberId,
      body.role,
    );
    return jsonOk(updated);
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function DELETE(_req: Request, context: RouteParams) {
  try {
    const session = await requireAuth();
    const { orgId, memberId } = await context.params;
    assertUuid(orgId, "organization ID");
    assertUuid(memberId, "member ID");

    const ctx = buildOrgContextForUrlOrg(session, orgId);
    if (!canManageMembers(ctx.role)) {
      throw new ForbiddenError("Only owners and admins can remove members.");
    }

    const repo = getRepository();
    await repo.removeOrganizationMember(ctx, memberId);
    return jsonOk({ deleted: true });
  } catch (err) {
    return handleRouteError(err);
  }
}
