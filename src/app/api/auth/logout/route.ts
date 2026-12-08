import { NextResponse, type NextRequest } from "next/server";
import { clearSessionCookie } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const redirect = NextResponse.redirect(new URL("/", req.url));
  clearSessionCookie(redirect);
  return redirect;
}
