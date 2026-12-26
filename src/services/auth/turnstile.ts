import "server-only";
import { headers } from "next/headers";

// Cloudflare Turnstile on the sign-up forms (explicit user request,
// 26 December 2026): the token the widget hands the browser is checked
// here with Cloudflare before any account is created. Robots can't get
// one, so the per-IP cap on sign-ups (lib/rate-limit.ts, signupByIp) can
// stay wide enough for mobile networks where many people share one
// address.
//
// Off until both keys are set on Vercel (NEXT_PUBLIC_TURNSTILE_SITE_KEY,
// TURNSTILE_SECRET_KEY): the forms then work as before, protected by the
// per-IP cap alone.
const VERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify";

export const TURNSTILE_ERROR =
  "La vérification anti-robot a échoué. Recharge la page et réessaie.";

export function getTurnstileSiteKey() {
  const siteKey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY?.trim();
  const secret = process.env.TURNSTILE_SECRET_KEY?.trim();
  return siteKey && secret ? siteKey : null;
}

// True when the token is valid, or when Turnstile isn't configured.
export async function verifyTurnstile(token: unknown): Promise<boolean> {
  const secret = process.env.TURNSTILE_SECRET_KEY?.trim();
  if (!secret || !getTurnstileSiteKey()) return true;
  if (typeof token !== "string" || !token || token.length > 2048) {
    return false;
  }
  const body = new URLSearchParams({ secret, response: token });
  const ip = (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim();
  if (ip) body.set("remoteip", ip);
  try {
    const response = await fetch(VERIFY_URL, {
      method: "POST",
      body,
      signal: AbortSignal.timeout(8000),
    });
    const result = (await response.json()) as { success?: boolean };
    return result.success === true;
  } catch (err) {
    // Cloudflare unreachable: refused (a sign-up can be retried, an open
    // door can't be closed afterwards).
    console.error("Turnstile injoignable :", err);
    return false;
  }
}
