import { NextResponse, type NextRequest } from "next/server";

// Hosted demo only: without DEMO_ADMIN_TOKEN (local setup) every request passes untouched.
// Kept free of imports from lib/ so it stays Edge-safe.
const ADMIN_COOKIE = "echo_admin";

export function middleware(req: NextRequest) {
  const token = process.env.DEMO_ADMIN_TOKEN;
  if (!token) return NextResponse.next();
  const { pathname, searchParams } = req.nextUrl;
  if (pathname === "/demo" && searchParams.get("token") === token) {
    const url = req.nextUrl.clone();
    url.searchParams.delete("token");
    const res = NextResponse.redirect(url);
    res.cookies.set(ADMIN_COOKIE, token, { httpOnly: true, secure: true, sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 7 });
    return res;
  }
  if (req.cookies.get(ADMIN_COOKIE)?.value === token) return NextResponse.next();
  return pathname.startsWith("/api/")
    ? NextResponse.json({ error: "admin token required" }, { status: 403 })
    : NextResponse.rewrite(new URL("/_not-found", req.url), { status: 404 });
}

export const config = { matcher: ["/demo", "/api/demo/:path*", "/settings", "/api/indicators", "/api/indicators/:path*"] };
