import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

/**
 * Auth temporarily disabled for Stage 8 frontend work.
 * All routes (including /follow-ups and APIs) pass through freely.
 */
export function middleware(_request: NextRequest) {
  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
