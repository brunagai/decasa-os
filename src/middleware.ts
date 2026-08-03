import NextAuth from "next-auth";
import { NextResponse } from "next/server";
import { authConfig } from "@/lib/auth.config";

const { auth } = NextAuth(authConfig);

function isPublicPath(pathname: string) {
  if (pathname === "/login" || pathname.startsWith("/login/")) return true;
  if (pathname.startsWith("/api/auth")) return true;
  if (
    pathname === "/api/whatsapp/webhook" ||
    pathname.startsWith("/api/whatsapp/webhook/")
  ) {
    return true;
  }
  return false;
}

function isAdminOnlyPath(pathname: string) {
  if (pathname === "/reports" || pathname.startsWith("/reports/")) return true;
  if (pathname === "/settings" || pathname.startsWith("/settings/")) return true;
  if (
    pathname === "/catalogo-orcamento" ||
    pathname.startsWith("/catalogo-orcamento/")
  ) {
    return true;
  }
  if (pathname === "/api/metrics" || pathname.startsWith("/api/metrics/")) {
    return true;
  }
  return false;
}

export default auth((request) => {
  const { pathname } = request.nextUrl;
  const isLoggedIn = !!request.auth;

  if (isPublicPath(pathname)) {
    if (isLoggedIn && (pathname === "/login" || pathname.startsWith("/login/"))) {
      return NextResponse.redirect(new URL("/follow-ups", request.nextUrl));
    }
    return NextResponse.next();
  }

  if (!isLoggedIn) {
    if (pathname.startsWith("/api/")) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const loginUrl = new URL("/login", request.nextUrl);
    loginUrl.searchParams.set("callbackUrl", pathname);
    return NextResponse.redirect(loginUrl);
  }

  const role = request.auth?.user?.role;
  if (isAdminOnlyPath(pathname) && role !== "ADMIN") {
    if (pathname.startsWith("/api/")) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    return NextResponse.redirect(new URL("/follow-ups", request.nextUrl));
  }

  return NextResponse.next();
});

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
