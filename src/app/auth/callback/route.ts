import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const code = searchParams.get("code");
  const nextParam = searchParams.get("next") ?? "/onboarding";
  const next =
    nextParam.startsWith("/") && !nextParam.startsWith("//") ? nextParam : "/onboarding";

  // Supabase sends these when it rejected the link itself (expired or already used).
  if (searchParams.get("error_code") || searchParams.get("error")) {
    return NextResponse.redirect(new URL("/login?error=link_expired", origin));
  }

  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      return NextResponse.redirect(new URL(next, origin));
    }
    // Supabase only sends a code after confirming the email, so the account IS confirmed.
    // We just couldn't sign in automatically (e.g. link opened in another browser).
    return NextResponse.redirect(new URL("/login?notice=confirmed", origin));
  }

  return NextResponse.redirect(new URL("/login?error=link_expired", origin));
}