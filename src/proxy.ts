import { NextResponse, type NextRequest } from "next/server";
import { isAuthorized } from "@/lib/basic-auth";

/**
 * Optional password protection. When APP_PASSWORD is set, every request must
 * send it with HTTP Basic auth (the browser shows a sign-in prompt once).
 */
export function proxy(request: NextRequest) {
  const password = process.env.APP_PASSWORD;
  if (!password) return NextResponse.next();
  if (isAuthorized(request.headers.get("authorization"), password)) {
    return NextResponse.next();
  }
  return new NextResponse("Authentication required", {
    status: 401,
    headers: { "WWW-Authenticate": 'Basic realm="Course Library", charset="UTF-8"' },
  });
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|icon.svg|icon1.png|apple-icon.png).*)"],
};
