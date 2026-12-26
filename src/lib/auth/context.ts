import { cookies } from "next/headers";
import {
  ForbiddenError,
  ServiceUnavailableError,
  UnauthorizedError,
  assertRole,
} from "@/lib/auth/rbac";
import { getRepository } from "@/lib/repositories";
import { demoGetProfile } from "@/lib/repositories/demo-repository";
import { getAppMode, isDemoMode } from "@/lib/supabase/config";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { OrgRole } from "@/types/database";
import type { OrgContext, SessionContext } from "@/types/domain";

export const ACTIVE_ORG_COOKIE = "dispatchdesk_org_id";
export const DEMO_USER_COOKIE = "dispatchdesk_demo_user_id";

export interface SessionCookieOptions {
  httpOnly: boolean;
  sameSite: "lax";
  path: string;
  secure: boolean;
  maxAge?: number;
}

export function buildSessionCookieOptions(
  maxAgeSeconds?: number,
): SessionCookieOptions {
  const options: SessionCookieOptions = {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    secure: process.env.NODE_ENV === "production" && !isDemoMode(),
  };
  if (maxAgeSeconds !== undefined) {
    options.maxAge = maxAgeSeconds;
  }
  return options;
}

export async function getSessionContext(): Promise<SessionContext | null> {
  const mode = getAppMode();
  if (mode === "unconfigured") {
    return null;
  }

  const cookieStore = await cookies();
  const activeOrgCookie = cookieStore.get(ACTIVE_ORG_COOKIE)?.value;

  let user: SessionContext["user"] | null = null;

  if (mode === "demo") {
    const demoUserId = cookieStore.get(DEMO_USER_COOKIE)?.value;
    if (!demoUserId) {
      return null;
    }
    const profile = demoGetProfile(demoUserId);
    if (!profile) {
      return null;
    }
    user = {
      id: profile.id,
      email: profile.email,
      full_name: profile.full_name,
      avatar_url: profile.avatar_url,
    };
  } else {
    const supabase = await createSupabaseServerClient();
    // Never trust getSession() on the server; always revalidate with getUser().
    const {
      data: { user: authUser },
      error,
    } = await supabase.auth.getUser();

    if (error || !authUser) {
      return null;
    }

    const { data: profile } = await supabase
      .from("profiles")
      .select("id, email, full_name, avatar_url")
      .eq("id", authUser.id)
      .maybeSingle();

    const metaFullName =
      typeof authUser.user_metadata?.full_name === "string"
        ? authUser.user_metadata.full_name
        : null;
    const metaAvatarUrl =
      typeof authUser.user_metadata?.avatar_url === "string"
        ? authUser.user_metadata.avatar_url
        : null;

    user = {
      id: profile?.id ?? authUser.id,
      email: profile?.email ?? authUser.email ?? "",
      full_name: profile?.full_name ?? metaFullName,
      avatar_url: profile?.avatar_url ?? metaAvatarUrl,
    };
  }

  const repo = getRepository();
  const organizations = await repo.listUserOrganizations(user.id);

  // Resolve active org strictly from verified memberships.
  const matchedOrg = activeOrgCookie
    ? organizations.find((org) => org.id === activeOrgCookie)
    : undefined;
  const activeOrganization = matchedOrg ?? organizations[0] ?? null;

  return {
    mode,
    user,
    organizations,
    activeOrganization,
  };
}

export async function requireAuth(): Promise<SessionContext> {
  if (getAppMode() === "unconfigured") {
    throw new ServiceUnavailableError();
  }

  const session = await getSessionContext();
  if (!session) {
    throw new UnauthorizedError();
  }
  return session;
}

export async function requireOrgContext(
  allowedRoles?: OrgRole[],
): Promise<OrgContext> {
  const session = await requireAuth();
  if (session.mode === "unconfigured") {
    throw new ServiceUnavailableError();
  }
  if (!session.activeOrganization) {
    throw new ForbiddenError(
      "You do not belong to an active organization. Create or join an organization to continue.",
    );
  }
  if (allowedRoles && allowedRoles.length > 0) {
    assertRole(session.activeOrganization.role, allowedRoles);
  }

  return {
    userId: session.user.id,
    userEmail: session.user.email,
    userName: session.user.full_name,
    organizationId: session.activeOrganization.id,
    role: session.activeOrganization.role,
    mode: session.mode,
  };
}
