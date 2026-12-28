// The course checkout without an account (explicit user request,
// 26 December 2026), end to end against a disposable pglite database with
// every real migration applied, a fake Supabase and a fake payment
// provider: a new customer, an existing customer, a failed payment.
// Nothing shared is touched, no real account or charge is made.
import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it, vi } from "vitest";
import * as schema from "@/db/schema";
import {
  createSimulationDb,
  seedBaselineParameters,
} from "./simulation-helpers";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
let localDb: any;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
let localClient: any;

vi.mock("server-only", () => ({}));
vi.mock("next/server", () => ({
  after: () => {
    throw new Error("outside a request");
  },
}));
vi.mock("@/db/client", () => ({
  get db() {
    return localDb;
  },
}));

// A fake Supabase Auth: accounts by e-mail, kept in auth.users like the
// real one, and who is signed in.
type FakeUser = {
  id: string;
  email: string;
  password: string;
  confirmed: boolean;
  user_metadata: Record<string, unknown>;
  app_metadata: Record<string, unknown>;
  created_at: string;
  email_confirmed_at: string | null;
};
const accounts = new Map<string, FakeUser>();
let signedIn: string | null = null;
function publicUser(user: FakeUser) {
  const rest: Partial<FakeUser> = { ...user };
  delete rest.password;
  delete rest.confirmed;
  return rest as Omit<FakeUser, "password" | "confirmed">;
}
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({
    auth: {
      admin: {
        createUser: async (input: {
          email: string;
          password: string;
          email_confirm: boolean;
          user_metadata: Record<string, unknown>;
          app_metadata: Record<string, unknown>;
        }) => {
          if (accounts.has(input.email)) {
            return { data: { user: null }, error: { code: "email_exists" } };
          }
          const now = new Date().toISOString();
          const user: FakeUser = {
            id: randomUUID(),
            email: input.email,
            password: input.password,
            confirmed: input.email_confirm,
            user_metadata: input.user_metadata,
            app_metadata: input.app_metadata,
            created_at: now,
            email_confirmed_at: input.email_confirm ? now : null,
          };
          accounts.set(input.email, user);
          await localClient.query(
            'INSERT INTO "auth"."users" (id, email, raw_user_meta_data) VALUES ($1, $2, $3);',
            [user.id, user.email, JSON.stringify(user.user_metadata)],
          );
          return { data: { user: publicUser(user) }, error: null };
        },
        updateUserById: async (id: string, input: { email: string }) => {
          const user = [...accounts.values()].find((u) => u.id === id)!;
          accounts.delete(user.email);
          user.email = input.email;
          accounts.set(input.email, user);
          return { data: { user: publicUser(user) }, error: null };
        },
      },
    },
  }),
}));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    auth: {
      signInWithPassword: async (input: {
        email: string;
        password: string;
      }) => {
        const user = accounts.get(input.email);
        if (!user || user.password !== input.password) {
          return {
            data: { user: null },
            error: { code: "invalid_credentials", status: 400 },
          };
        }
        if (!user.confirmed) {
          return {
            data: { user: null },
            error: { code: "email_not_confirmed", status: 400 },
          };
        }
        signedIn = user.id;
        return { data: { user: publicUser(user) }, error: null };
      },
    },
  }),
}));
// The platform's own account, the sponsor of anyone without a link.
let networkRootId: string | null = null;
vi.mock("@/repositories/binary-nodes", () => ({
  findNetworkRootUserId: async () => networkRootId,
}));
vi.mock("@/lib/rate-limit", () => ({
  isRateLimited: async () => false,
  RATE_LIMIT_MESSAGE: "trop",
}));
vi.mock("@/lib/pwned-password", () => ({
  isPasswordPwned: async () => false,
  PWNED_PASSWORD_MESSAGE: "pwned",
}));
const verificationEmails: string[] = [];
vi.mock("@/services/auth/email-verification", () => ({
  sendVerificationEmail: async (input: { email: string }) => {
    verificationEmails.push(input.email);
  },
}));
vi.mock("@/services/payments/provider-selector", () => ({
  getActivePaymentProvider: async () => ({
    name: "PAYDUNYA",
    createPayment: async () => ({
      providerReference: `ref-${randomUUID()}`,
      checkoutUrl: null,
      confirmationMessage: "Vérifie ton téléphone.",
    }),
  }),
}));
vi.mock("@/services/notifications/resend-email", () => ({
  resendEmailProvider: { sendEmail: async () => undefined },
}));
process.env.SITE_URL ??= "https://kinetix.example";

const COURSE_SLUG = "un-serum-mental";
let courseId: string;

function customer(email: string, password = "Un-mot-de-passe-solide-2026") {
  return {
    fullName: "Ama Mensah",
    email,
    whatsapp: "+22890000000",
    password,
  };
}

async function profileOf(userId: string) {
  return localDb.query.profiles.findFirst({
    where: eq(schema.profiles.id, userId),
  });
}

// Starts the purchase, then settles it the way the provider's webhook does.
async function pay(userId: string, status: "CONFIRMED" | "FAILED") {
  const { initiateCoursePurchase } =
    await import("@/services/lms/course-purchase");
  const { processWebhookEvent } =
    await import("@/services/payments/process-webhook-event");
  const intent = await initiateCoursePurchase({
    buyerUserId: userId,
    courseId,
    email: "acheteur@example.test",
    fullName: "Ama Mensah",
    returnUrl: `https://kinetix.example/formations/${COURSE_SLUG}/acheter`,
    country: "TG",
    operator: "TMONEY",
    phone: "90000000",
  });
  await localDb.transaction((tx: never) =>
    processWebhookEvent(tx, {
      providerReference: intent.payment.providerReference!,
      status,
      eventType: "test",
      dedupeKey: `test:${intent.payment.id}`,
      raw: {},
    }),
  );
  return intent.payment.id as string;
}

describe("course checkout journeys (pglite)", () => {
  beforeAll(async () => {
    const { client, db } = await createSimulationDb();
    localClient = client;
    localDb = db;
    await client.query(
      'ALTER TABLE "auth"."users" ADD COLUMN IF NOT EXISTS email text, ADD COLUMN IF NOT EXISTS raw_user_meta_data jsonb;',
    );
    await seedBaselineParameters(db);
    // The platform's own account: the sponsor of anyone without a link.
    const rootId = randomUUID();
    await client.query('INSERT INTO "auth"."users" (id) VALUES ($1);', [
      rootId,
    ]);
    await db.insert(schema.profiles).values({
      id: rootId,
      username: "kinetix",
      fullName: "Kinetix Africa",
      status: "ACTIVE",
      emailVerifiedAt: new Date(),
    });
    networkRootId = rootId;
    const [course] = await db
      .insert(schema.courses)
      .values({
        title: "Un sérum mental",
        slug: COURSE_SLUG,
        status: "PUBLISHED",
        salePrice: 6500,
      })
      .returning();
    courseId = course.id;
  }, 120_000);

  it("a new customer: account opened and signed in, pays, gets the course; Purchase once with what was paid", async () => {
    const { checkoutSignup } = await import("@/services/auth/checkout-signup");
    const { hasCourseAccess } = await import("@/repositories/courses");
    const { purchaseEventFor, recentCoursePurchasePaymentId } =
      await import("@/services/marketing/purchase-event");
    const { listUnfinishedPurchases } =
      await import("@/repositories/unfinished-purchases");

    signedIn = null;
    const result = await checkoutSignup(customer("nouveau@example.test"), {
      learnerCourseSlug: COURSE_SLUG,
    });
    expect(result).toEqual({
      status: "signed-in",
      created: true,
      registrationEventId: expect.stringMatching(/^inscription-[0-9a-f]{32}$/),
    });
    const user = accounts.get("nouveau@example.test")!;
    expect(signedIn).toBe(user.id);
    // A learner, address NOT verified, our confirmation e-mail sent.
    const profile = await profileOf(user.id);
    expect(profile.accountType).toBe("LEARNER");
    expect(profile.emailVerifiedAt).toBeNull();
    expect(verificationEmails).toContain("nouveau@example.test");

    // Not paid yet: listed for the admin, no access.
    const before = await listUnfinishedPurchases(localDb);
    expect(before).toContainEqual(
      expect.objectContaining({
        userId: user.id,
        phone: "22890000000",
        courseTitle: "Un sérum mental",
        stage: "NO_PAYMENT",
      }),
    );
    expect(await hasCourseAccess(localDb, user.id, courseId)).toBe(false);

    const paymentId = await pay(user.id, "CONFIRMED");
    expect(await hasCourseAccess(localDb, user.id, courseId)).toBe(true);
    // The « Merci » page finds this order, and its Purchase carries it.
    expect(
      await recentCoursePurchasePaymentId(localDb, user.id, courseId),
    ).toBe(paymentId);
    const event = await purchaseEventFor(localDb, paymentId, user.id);
    expect(event).toEqual({
      eventID: `commande-${paymentId}`,
      params: {
        content_name: "Un sérum mental",
        content_ids: [courseId],
        content_type: "product",
        value: 6500,
        currency: "XOF",
      },
    });
    // Off the admin list once paid.
    const after = await listUnfinishedPurchases(localDb);
    expect(after.find((row) => row.userId === user.id)).toBeUndefined();
  });

  it("a new customer can fix a mistyped address before paying, not after", async () => {
    const { checkoutSignup, fixCheckoutEmail } =
      await import("@/services/auth/checkout-signup");
    // « Non, mon adresse est correcte » ticked: kept as typed.
    await checkoutSignup(
      { ...customer("faute@gmai.com"), emailTypoConfirmed: true },
      { learnerCourseSlug: COURSE_SLUG },
    );
    const user = accounts.get("faute@gmai.com")!;
    const profile = await profileOf(user.id);
    const fixed = await fixCheckoutEmail(
      publicUser(user),
      profile,
      "faute@gmail.com",
    );
    expect(fixed).toEqual({ error: null, email: "faute@gmail.com" });
    expect(accounts.has("faute@gmail.com")).toBe(true);

    await pay(user.id, "CONFIRMED");
    const refused = await fixCheckoutEmail(
      publicUser(user),
      profile,
      "autre@gmail.com",
    );
    expect(refused.error).toContain("Paramètres");
  });

  it("an existing customer is signed in only with their own password, then pays the same course", async () => {
    const { checkoutSignup, checkoutSignIn } =
      await import("@/services/auth/checkout-signup");
    const { hasCourseAccess } = await import("@/repositories/courses");
    await checkoutSignup(customer("ancien@example.test", "Mot-de-passe-1"), {
      learnerCourseSlug: COURSE_SLUG,
    });
    const user = accounts.get("ancien@example.test")!;
    const accountsBefore = accounts.size;

    // Comes back and fills the form again with another password.
    signedIn = null;
    const again = await checkoutSignup(
      customer("ancien@example.test", "Pas-le-bon-mot-de-passe"),
      { learnerCourseSlug: COURSE_SLUG },
    );
    expect(again.status).toBe("exists");
    expect(signedIn).toBeNull();
    expect(accounts.size).toBe(accountsBefore);

    const wrong = await checkoutSignIn("ancien@example.test", "encore-faux");
    expect(wrong.status).toBe("exists");
    expect(signedIn).toBeNull();

    const right = await checkoutSignIn("ancien@example.test", "Mot-de-passe-1");
    expect(right).toEqual({ status: "signed-in", created: false });
    expect(signedIn).toBe(user.id);
    await pay(user.id, "CONFIRMED");
    expect(await hasCourseAccess(localDb, user.id, courseId)).toBe(true);
  });

  it("a failed payment opens nothing, sends no Purchase, and is listed for the admin", async () => {
    const { checkoutSignup } = await import("@/services/auth/checkout-signup");
    const { hasCourseAccess } = await import("@/repositories/courses");
    const { purchaseEventFor, recentCoursePurchasePaymentId } =
      await import("@/services/marketing/purchase-event");
    const { listUnfinishedPurchases } =
      await import("@/repositories/unfinished-purchases");
    await checkoutSignup(customer("echec@example.test"), {
      learnerCourseSlug: COURSE_SLUG,
    });
    const user = accounts.get("echec@example.test")!;

    const paymentId = await pay(user.id, "FAILED");
    expect(await hasCourseAccess(localDb, user.id, courseId)).toBe(false);
    expect(await purchaseEventFor(localDb, paymentId, user.id)).toBeNull();
    expect(
      await recentCoursePurchasePaymentId(localDb, user.id, courseId),
    ).toBeNull();
    const rows = await listUnfinishedPurchases(localDb);
    expect(rows).toContainEqual(
      expect.objectContaining({
        userId: user.id,
        fullName: "Ama Mensah",
        stage: "FAILED",
      }),
    );
  });
});
