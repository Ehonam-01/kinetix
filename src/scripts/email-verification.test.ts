// « Confirme ton adresse » (explicit user decision, 9 December 2026: sign-up
// no longer waits for a confirmation email, this link blocks nothing):
// signed token and confirmation, against a disposable pglite database with
// every real migration applied (0096 adds profiles.email_verified_at).
import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it, vi } from "vitest";
import * as schema from "@/db/schema";
import { createSimulationDb, seedProfile } from "./simulation-helpers";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
let localDb: any;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
let localClient: any;

vi.mock("server-only", () => ({}));
vi.mock("@/db/client", () => ({
  get db() {
    return localDb;
  },
}));
vi.mock("@/config/env.supabase-admin", () => ({
  getSupabaseAdminEnv: () => ({ SUPABASE_SERVICE_ROLE_KEY: "test-key" }),
}));
vi.mock("@/config/env.site", () => ({
  getSiteEnv: () => ({ SITE_URL: "https://kinetix.example" }),
}));
const sent: { to: string; html: string }[] = [];
vi.mock("@/services/notifications/resend-email", () => ({
  resendEmailProvider: {
    sendEmail: async (input: { to: string; html: string }) => {
      sent.push(input);
    },
  },
}));

const getUser = vi.fn(async () => ({
  data: { user: { id: "nobody", email: "old@example.test" } },
}));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({ auth: { getUser } }),
}));

vi.mock("@/services/auth/change-password", () => ({
  isCurrentPassword: async () => true,
}));

async function member() {
  const id = randomUUID();
  await seedProfile(localClient, localDb, {
    id,
    username: `m_${id.slice(0, 8)}`,
    fullName: "Kana Test",
  });
  return id;
}

async function verifiedAt(id: string) {
  const row = await localDb.query.profiles.findFirst({
    where: eq(schema.profiles.id, id),
    columns: { emailVerifiedAt: true },
  });
  return row?.emailVerifiedAt ?? null;
}

describe("email verification (pglite)", () => {
  beforeAll(async () => {
    const { client, db } = await createSimulationDb();
    localClient = client;
    localDb = db;
  }, 120_000);

  it("emails a link whose token confirms the current address", async () => {
    const id = await member();
    const { sendVerificationEmail, confirmEmailToken } =
      await import("@/services/auth/email-verification");
    await sendVerificationEmail({
      userId: id,
      email: "Kana@Example.test",
      fullName: "Kana Test",
    });
    const mail = sent.at(-1)!;
    expect(mail.to).toBe("Kana@Example.test");
    const token = decodeURIComponent(
      /verifier-email\?token=([^"]+)"/.exec(mail.html)![1],
    );
    expect(await verifiedAt(id)).toBeNull();
    expect(
      await confirmEmailToken(token, async () => "kana@example.test"),
    ).toBe(true);
    expect(await verifiedAt(id)).not.toBeNull();
  });

  it("refuses an altered, expired or outdated token", async () => {
    const id = await member();
    const { createEmailToken, readEmailToken, confirmEmailToken } =
      await import("@/services/auth/email-verification");
    const token = createEmailToken(id, "a@example.test");
    expect(readEmailToken(token)).toEqual({
      userId: id,
      email: "a@example.test",
    });
    expect(
      readEmailToken(`${token.slice(0, -1)}${token.endsWith("0") ? "1" : "0"}`),
    ).toBeNull();
    const other = createEmailToken(randomUUID(), "a@example.test");
    expect(
      readEmailToken(`${id}.${other.split(".").slice(1).join(".")}`),
    ).toBeNull();
    expect(
      readEmailToken(
        createEmailToken(id, "a@example.test", Date.now() - 8 * 86_400_000),
      ),
    ).toBeNull();
    // The address changed since the link was sent.
    expect(await confirmEmailToken(token, async () => "b@example.test")).toBe(
      false,
    );
    expect(await verifiedAt(id)).toBeNull();
  });

  it("refuses an address change until the current address is confirmed", async () => {
    const { changeEmail } = await import("@/services/auth/change-email");
    const id = await member();
    const result = await changeEmail(id, "Kana Test", {
      email: "nouvelle@example.test",
      currentPassword: "peu-importe",
    });
    expect(result.error).toContain("Confirme d'abord ton adresse e-mail");
    // Never reached Supabase.
    expect(getUser).not.toHaveBeenCalled();
  });
});
