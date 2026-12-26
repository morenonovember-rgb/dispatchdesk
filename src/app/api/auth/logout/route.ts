import {
  ACTIVE_ORG_COOKIE,
  DEMO_USER_COOKIE,
  buildSessionCookieOptions,
} from "@/lib/auth/context";
import { handleRouteError, jsonOk } from "@/lib/auth/http";
import { getAppMode } from "@/lib/supabase/config";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function POST() {
  try {
    if (getAppMode() === "supabase") {
      const supabase = await createSupabaseServerClient();
      await supabase.auth.signOut();
    }

    const res = jsonOk({ signed_out: true });
    res.cookies.set(DEMO_USER_COOKIE, "", buildSessionCookieOptions(0));
    res.cookies.set(ACTIVE_ORG_COOKIE, "", buildSessionCookieOptions(0));
    return res;
  } catch (err) {
    return handleRouteError(err);
  }
}
