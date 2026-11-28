import { NextRequest, NextResponse } from "next/server";
import { verifyToken } from "@/lib/auth";
import { safeNextPath } from "@/lib/safe-next";

function loginRedirect(request: NextRequest): NextResponse {
  const loginUrl = new URL("/login", request.url);
  const next = request.nextUrl.pathname + request.nextUrl.search;
  if (next !== "/") loginUrl.searchParams.set("next", next);
  return NextResponse.redirect(loginUrl);
}

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  // Repair accidental /notesSlug (missing slash). Do not touch sibling
  // routes like /notes-answers — hyphen after "notes" is intentional.
  const glued = /^\/notes([A-Za-z0-9].+)$/.exec(pathname);
  if (glued) {
    const url = request.nextUrl.clone();
    url.pathname = `/notes/${glued[1]}`;
    return NextResponse.redirect(url);
  }

  const token = request.cookies.get("admin_session")?.value;
  const authPages = ["/login", "/forgot-password", "/reset-password"];
  const isAuthPage = authPages.includes(pathname);

  if (!token && !isAuthPage) {
    return loginRedirect(request);
  }

  if (token) {
    try {
      await verifyToken(token);
      if (isAuthPage) {
        const target =
          pathname === "/login"
            ? safeNextPath(request.nextUrl.searchParams.get("next"), "/dashboard")
            : "/dashboard";
        return NextResponse.redirect(new URL(target, request.url));
      }
    } catch {
      const response = isAuthPage
        ? NextResponse.redirect(new URL("/login", request.url))
        : loginRedirect(request);
      response.cookies.delete("admin_session");
      return response;
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.svg$).*)"],
};
