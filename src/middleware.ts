import { NextResponse, type NextRequest } from "next/server";
import { hasSupabaseEnv, isDemoMode } from "@/lib/supabase/config";
import { updateSession } from "@/lib/supabase/middleware";

const DEMO_USER_COOKIE = "dispatchdesk_demo_user_id";

function isPublicPath(pathname: string): boolean {
  return (
    pathname === "/login" ||
    pathname === "/signup" ||
    pathname.startsWith("/api/")
  );
}

function isProtectedDashboardPath(pathname: string): boolean {
  return (
    pathname === "/" ||
    pathname === "/shipments" ||
    pathname.startsWith("/shipments/") ||
    pathname === "/exceptions" ||
    pathname.startsWith("/exceptions/") ||
    pathname === "/reports" ||
    pathname.startsWith("/reports/") ||
    pathname === "/settings" ||
    pathname.startsWith("/settings/")
  );
}

function redirectToLogin(request: NextRequest): NextResponse {
  const loginUrl = request.nextUrl.clone();
  loginUrl.pathname = "/login";
  const nextPath = `${request.nextUrl.pathname}${request.nextUrl.search}`;
  if (nextPath && nextPath !== "/" && nextPath.startsWith("/")) {
    loginUrl.searchParams.set("next", nextPath);
  }
  return NextResponse.redirect(loginUrl);
}

export async function middleware(request: NextRequest): Promise<NextResponse> {
  const { pathname } = request.nextUrl;

  if (isPublicPath(pathname)) {
    return NextResponse.next({ request });
  }

  if (!isProtectedDashboardPath(pathname)) {
    return NextResponse.next({ request });
  }

  if (hasSupabaseEnv()) {
    return updateSession(request);
  }

  if (isDemoMode()) {
    const demoUserId = request.cookies.get(DEMO_USER_COOKIE)?.value;
    if (!demoUserId) {
      return redirectToLogin(request);
    }
    return NextResponse.next({ request });
  }

  // Unconfigured mode: redirect dashboard navigations to /login.
  return redirectToLogin(request);
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
