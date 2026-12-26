import { randomUUID } from "node:crypto";
import { signupSchema } from "@/contracts/api";
import {
  ACTIVE_ORG_COOKIE,
  DEMO_USER_COOKIE,
  buildSessionCookieOptions,
} from "@/lib/auth/context";
import { handleRouteError, jsonOk, parseJsonBody } from "@/lib/auth/http";
import { BadRequestError, ServiceUnavailableError } from "@/lib/auth/rbac";
import { getRepository } from "@/lib/repositories";
import { demoAuthRegister } from "@/lib/repositories/demo-repository";
import { getAppMode } from "@/lib/supabase/config";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { OrganizationWithRole, SessionContext } from "@/types/domain";

const ONE_WEEK_SECONDS = 60 * 60 * 24 * 7;

function slugifyOrgName(name: string): string {
  const base = name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return base.length >= 2 ? base : `org-${randomUUID().slice(0, 8)}`;
}

export async function POST(req: Request) {
  try {
    const mode = getAppMode();
    if (mode === "unconfigured") {
      throw new ServiceUnavailableError();
    }

    const body = await parseJsonBody(req, signupSchema);
    const repo = getRepository();

    const defaultOrgName =
      body.organization_name?.trim() || `${body.full_name.trim()}'s Workspace`;

    if (mode === "demo") {
      const profile = demoAuthRegister({
        email: body.email,
        password: body.password,
        full_name: body.full_name,
      });

      const organizations: OrganizationWithRole[] = [];
      const baseSlug = slugifyOrgName(defaultOrgName);
      let org: OrganizationWithRole;
      try {
        org = await repo.createOrganization(
          profile.id,
          defaultOrgName,
          baseSlug,
        );
      } catch {
        org = await repo.createOrganization(
          profile.id,
          defaultOrgName,
          `${baseSlug}-${randomUUID().slice(0, 6)}`,
        );
      }
      organizations.push(org);

      const activeOrganization = organizations[0] ?? null;
      const session: SessionContext = {
        mode: "demo",
        user: {
          id: profile.id,
          email: profile.email,
          full_name: profile.full_name,
          avatar_url: profile.avatar_url,
        },
        organizations,
        activeOrganization,
      };

      const res = jsonOk(session, 201);
      res.cookies.set(
        DEMO_USER_COOKIE,
        profile.id,
        buildSessionCookieOptions(ONE_WEEK_SECONDS),
      );
      if (activeOrganization) {
        res.cookies.set(
          ACTIVE_ORG_COOKIE,
          activeOrganization.id,
          buildSessionCookieOptions(ONE_WEEK_SECONDS),
        );
      } else {
        res.cookies.set(ACTIVE_ORG_COOKIE, "", buildSessionCookieOptions(0));
      }
      return res;
    }

    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.auth.signUp({
      email: body.email,
      password: body.password,
      options: {
        data: {
          full_name: body.full_name,
        },
      },
    });

    if (error || !data.user) {
      throw new BadRequestError(error?.message || "Failed to create account.");
    }

    const organizations: OrganizationWithRole[] = [];
    const requiresEmailConfirmation = !data.session;
    if (data.session) {
      const baseSlug = slugifyOrgName(defaultOrgName);
      try {
        const org = await repo.createOrganization(
          data.user.id,
          defaultOrgName,
          baseSlug,
        );
        organizations.push(org);
      } catch {
        const org = await repo.createOrganization(
          data.user.id,
          defaultOrgName,
          `${baseSlug}-${randomUUID().slice(0, 6)}`,
        );
        organizations.push(org);
      }
    }

    const activeOrganization = organizations[0] ?? null;
    const session: SessionContext & { requires_email_confirmation?: boolean } = {
      mode: "supabase",
      user: {
        id: data.user.id,
        email: data.user.email ?? body.email,
        full_name: body.full_name,
        avatar_url: null,
      },
      organizations,
      activeOrganization,
      ...(requiresEmailConfirmation ? { requires_email_confirmation: true } : {}),
    };

    const res = jsonOk(session, 201);
    if (activeOrganization) {
      res.cookies.set(
        ACTIVE_ORG_COOKIE,
        activeOrganization.id,
        buildSessionCookieOptions(ONE_WEEK_SECONDS),
      );
    } else {
      res.cookies.set(ACTIVE_ORG_COOKIE, "", buildSessionCookieOptions(0));
    }
    return res;
  } catch (err) {
    return handleRouteError(err);
  }
}
