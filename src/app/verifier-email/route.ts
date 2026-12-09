import { NextResponse } from "next/server";
import { getSiteEnv } from "@/config/env.site";
import { db } from "@/db/client";
import { findAuthEmailByUserId } from "@/repositories/auth-users";
import { confirmEmailToken } from "@/services/auth/email-verification";

// The link in the « confirme ton adresse » email
// (services/auth/email-verification.ts). Works in any browser, signed in
// or not: the token alone says who and which address.
export async function GET(request: Request) {
  const token = new URL(request.url).searchParams.get("token") ?? "";
  const ok = await confirmEmailToken(token, (userId) =>
    findAuthEmailByUserId(db, userId),
  ).catch((error) => {
    console.error("Confirmation d'adresse impossible :", error);
    return false;
  });
  return NextResponse.redirect(
    `${getSiteEnv().SITE_URL}/dashboard?email=${ok ? "confirme" : "lien-invalide"}`,
  );
}
