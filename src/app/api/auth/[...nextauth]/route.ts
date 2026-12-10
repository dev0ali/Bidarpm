import NextAuth from "next-auth";
import type { NextRequest } from "next/server";
import { buildAuthOptions, isHttpsHeaders } from "@/lib/auth";

type RouteContext = { params: Promise<{ nextauth: string[] }> };

async function handler(req: NextRequest, context: RouteContext) {
  const useSecure =
    req.nextUrl.protocol === "https:" || isHttpsHeaders(req.headers);
  return NextAuth(buildAuthOptions(useSecure))(req, context);
}

export { handler as GET, handler as POST };
