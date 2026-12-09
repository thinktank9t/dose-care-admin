import { NextResponse, type NextRequest } from "next/server";
import type { EmailOtpType } from "@supabase/supabase-js";

import { getSupabaseServerClient } from "@/lib/supabase/server";

/**
 * Where the emailed link lands.
 *
 * Supabase sends one of two shapes depending on project settings, so both
 * are handled: `?code=` (PKCE, exchanged for a session) and
 * `?token_hash=&type=` (the verify-OTP shape). Supporting only one of them
 * produces a sign-in flow that works until someone flips a toggle in the
 * Supabase dashboard. The PKCE branch also covers Google OAuth — its
 * authorize redirect carries the same `?code=` shape.
 *
 * Operator sign-in does not come through here. Email and password are
 * checked against `public.admin_users` in the sign-in action, and that
 * path does not write a `public.users` row.
 *
 * On any failure we send the operator back to /sign-in with a reason rather
 * than rendering an error page — the fix is always "try again", and that
 * button lives there.
 */
export async function GET(request: NextRequest) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const tokenHash = url.searchParams.get("token_hash");
  const type = url.searchParams.get("type") as EmailOtpType | null;

  const rawNext = url.searchParams.get("next") ?? "/admin";
  const next =
    rawNext.startsWith("/") && !rawNext.startsWith("//") ? rawNext : "/admin";

  const supabase = await getSupabaseServerClient();

  let success = false;
  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    success = !error;
  } else if (tokenHash && type) {
    const { error } = await supabase.auth.verifyOtp({
      type,
      token_hash: tokenHash,
    });
    success = !error;
  }

  if (success) return NextResponse.redirect(new URL(next, url.origin));

  return NextResponse.redirect(new URL("/sign-in?error=link", url.origin));
}