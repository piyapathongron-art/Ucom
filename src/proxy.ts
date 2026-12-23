import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { safeReturnPath } from "@/lib/safe-return";

const OWNER_ONLY_PREFIXES = ["/report", "/settings", "/expenses"];

// Next.js 16 renamed middleware.ts -> proxy.ts (same mechanism).
// Refreshes the Supabase session cookie on every request and enforces Ucom
// `public.profiles` membership (ADR 0008: auth.users is shared with DailyGold).
export async function proxy(request: NextRequest) {
  if (["/api/line/webhook", "/api/line/cash-reminder"].includes(request.nextUrl.pathname)) {
    return NextResponse.next();
  }

  let response = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value),
          );
          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options),
          );
        },
      },
    },
  );

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const path = request.nextUrl.pathname;
  const isLoginPage = path === "/login";
  const isLiffDepositPage = path === "/liff/deposit";

  if (!user && !isLoginPage && !isLiffDepositPage) {
    const destination = new URL("/login", request.url);
    destination.searchParams.set("next", safeReturnPath(`${request.nextUrl.pathname}${request.nextUrl.search}`));
    return NextResponse.redirect(destination);
  }

  if (user) {
    const { data: profile } = await supabase
      .from("profiles")
      .select("role")
      .eq("id", user.id)
      .maybeSingle();

    const isMember = profile?.role === "owner" || profile?.role === "staff";

    // A user authenticated on the shared Supabase project (e.g. DailyGold) without a Ucom
    // profile must be rejected on protected routes instead of landing on broken staff views.
    if (!isMember) {
      if (isLoginPage || isLiffDepositPage) {
        return response;
      }
      if (path.startsWith("/api/")) {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
      }
      const destination = new URL("/login", request.url);
      destination.searchParams.set("error", "unauthorized");
      return NextResponse.redirect(destination);
    }

    if (isLoginPage) {
      return NextResponse.redirect(
        new URL(safeReturnPath(request.nextUrl.searchParams.get("next")), request.url),
      );
    }

    if (OWNER_ONLY_PREFIXES.some((prefix) => path.startsWith(prefix)) && profile.role !== "owner") {
      return NextResponse.redirect(new URL("/pos", request.url));
    }
  }

  return response;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
