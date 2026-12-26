import { loginSchema } from "@/contracts/api";
import {
  ACTIVE_ORG_COOKIE,
  DEMO_USER_COOKIE,
  buildSessionCookieOptions,
} from "@/lib/auth/context";
import { handleRouteError, jsonOk, parseJsonBody } from "@/lib/auth/http";
import { ServiceUnavailableError, UnauthorizedError } from "@/lib/auth/rbac";
import { getRepository } from "@/lib/repositories";
import { demoAuthVerify } from "@/lib/repositories/demo-repository";
import { getAppMode } from "@/lib/supabase/config";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { SessionContext } from "@/types/domain";

const ONE_WEEK_SECONDS = 60 * 60 * 24 * 7;

export async function POST(req: Request) {
  try {
    const mode = getAppMode();
    if (mode === "unconfigured") {
      throw new ServiceUnavailableError();
    }

    const body = await parseJsonBody(req, loginSchema);
    const repo = getRepository();

    if (mode === "demo") {
      const profile = demoAuthVerify(body.email, body.password);
      const organizations = await repo.listUserOrganizations(profile.id);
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

      const res = jsonOk(session);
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
    const { data, error } = await supabase.auth.signInWithPassword({
      email: body.email,
      password: body.password,
    });

    if (error || !data.user) {
      throw new UnauthorizedError(error?.message || "Invalid email or password.");
    }

    const { data: profile } = await supabase
      .from("profiles")
      .select("id, email, full_name, avatar_url")
      .eq("id", data.user.id)
      .maybeSingle();

    const metaFullName =
      typeof data.user.user_metadata?.full_name === "string"
        ? data.user.user_metadata.full_name
        : null;
    const metaAvatarUrl =
      typeof data.user.user_metadata?.avatar_url === "string"
        ? data.user.user_metadata.avatar_url
        : null;

    const organizations = await repo.listUserOrganizations(data.user.id);
    const activeOrganization = organizations[0] ?? null;

    const session: SessionContext = {
      mode: "supabase",
      user: {
        id: profile?.id ?? data.user.id,
        email: profile?.email ?? data.user.email ?? body.email,
        full_name: profile?.full_name ?? metaFullName,
        avatar_url: profile?.avatar_url ?? metaAvatarUrl,
      },
      organizations,
      activeOrganization,
    };

    const res = jsonOk(session);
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
