import { NextResponse } from "next/server";
import type { EmailOtpType } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { signedInDestination } from "../signed-in-destination";

// The sign-up confirmation link (explicit user report, 10 December 2026:
// « à chaque fois que je clique sur le lien de confirmation on me dit qu'il
// a expiré »). Supabase's default link (auth/callback, PKCE) only opens a
// session in the browser the sign-up was made in: opened from the Gmail
// app or another browser, the address got confirmed but the sign-in failed
// with « lien expiré ». This one carries a token hash that works in any
// browser — the Supabase « Confirm signup » email template has to point
// here:
//   {{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=email&redirect_to={{ .RedirectTo }}
// redirect_to is the emailRedirectTo the sign-up gave (auth/callback?next=…):
// only its next is used, and only a path on this site.
const TYPES: EmailOtpType[] = ["signup", "email", "invite", "magiclink"];

function nextFrom(searchParams: URLSearchParams, origin: string) {
  const direct = searchParams.get("next");
  if (direct) return direct;
  const redirectTo = searchParams.get("redirect_to");
  if (!redirectTo) return null;
  try {
    const url = new URL(redirectTo, origin);
    return url.origin === origin ? url.searchParams.get("next") : null;
  } catch {
    return null;
  }
}

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const tokenHash = searchParams.get("token_hash");
  const type = searchParams.get("type") as EmailOtpType | null;

  if (tokenHash && type && TYPES.includes(type)) {
    const supabase = await createClient();
    const { data, error } = await supabase.auth.verifyOtp({
      type,
      token_hash: tokenHash,
    });
    if (!error && data.user) {
      const destination = await signedInDestination(
        data.user,
        nextFrom(searchParams, origin),
      );
      return NextResponse.redirect(`${origin}${destination}`);
    }
  }
  return NextResponse.redirect(`${origin}/login?error=confirm_failed`);
}
