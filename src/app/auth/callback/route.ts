import { NextResponse } from "next/server";
import type { EmailOtpType } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";

/**
 * Handles every kind of link Supabase emails out (sign-up confirmation,
 * magic link, email change):
 *
 * 1. `?token_hash=…&type=…`  — recommended. Works in ANY browser or device,
 *    because nothing depends on cookies from the browser that signed up.
 * 2. `?code=…`               — default PKCE link. Only signs the user in when
 *    opened in the same browser that requested it. If opened elsewhere, the
 *    email is still confirmed by Supabase, so we send the user to sign in
 *    instead of showing an error.
 * 3. `?error=…`              — Supabase rejected the link (expired / used).
 */
export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);

  const next = safeNext(searchParams.get("next"));
  const code = searchParams.get("code");
  const tokenHash = searchParams.get("token_hash");
  const type = searchParams.get("type") as EmailOtpType | null;
  const linkError = searchParams.get("error_code") ?? searchParams.get("error");

  const toLogin = (status: string) =>
    NextResponse.redirect(`${origin}/login?status=${status}`);

  if (linkError) {
    return toLogin(linkError === "otp_expired" ? "link-expired" : "link-invalid");
  }

  const supabase = await createClient();

  if (tokenHash && type) {
    const { error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type });
    if (!error) return NextResponse.redirect(`${origin}${next}`);
    return toLogin(/expired/i.test(error.message) ? "link-expired" : "link-invalid");
  }

  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) return NextResponse.redirect(`${origin}${next}`);
    // Opened in a different browser/app. For sign-up links the address is already
    // confirmed; for password resets the user must use the requesting browser.
    return toLogin(next === "/reset-password" ? "reset-other-device" : "confirmed");
  }

  return toLogin("link-invalid");
}

/** Only allow redirects back into this app. */
function safeNext(value: string | null) {
  return value && value.startsWith("/") && !value.startsWith("//") ? value : "/";
}
