import { beforeEach, describe, expect, it, vi } from "vitest";

// Buying a course without an account (services/auth/checkout-signup.ts):
// a new customer is created as accepted by Supabase, flagged, signed in and
// sent our own confirmation e-mail; an existing address is signed in only
// with its own password; « Modifier » only before any payment.
const createUser = vi.fn();
const updateUserById = vi.fn();
const signInWithPassword = vi.fn();
const ensureProfile = vi.fn(async () => ({}));
const sendVerificationEmail = vi.fn(async () => {});
const loginUser = vi.fn();
const findPayment = vi.fn();
const rateLimited = vi.fn(async () => false);

vi.mock("server-only", () => ({}));
vi.mock("next/server", () => ({
  after: () => {
    throw new Error("outside a request");
  },
}));
vi.mock("@/db/client", () => ({
  db: { query: { payments: { findFirst: findPayment } } },
}));
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({
    auth: { admin: { createUser, updateUserById } },
  }),
}));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({ auth: { signInWithPassword } }),
}));
vi.mock("@/lib/rate-limit", () => ({
  isRateLimited: rateLimited,
  RATE_LIMIT_MESSAGE: "trop",
}));
vi.mock("@/services/auth/ensure-profile", () => ({
  CHECKOUT_ACCOUNT_FLAG: "checkout_account",
  ensureProfile,
}));
vi.mock("@/services/auth/email-verification", () => ({
  sendVerificationEmail,
}));
vi.mock("@/services/auth/login", () => ({ loginUser }));
vi.mock("@/services/auth/register", () => ({
  prepareSignup: async (input: { email: string; password: string }) => ({
    error: null,
    email: input.email,
    password: input.password,
    fullName: "Kana Test",
    learnerNext: "/formations/un-serum-mental/acheter?seule=1",
    metadata: { account_type: "LEARNER", learner_course: "un-serum-mental" },
  }),
}));

const input = {
  fullName: "Kana Test",
  email: "kana@example.test",
  whatsapp: "+22890000000",
  password: "Un-mot-de-passe-solide-2026",
};
const extra = { learnerCourseSlug: "un-serum-mental" };

describe("checkout sign-up", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    rateLimited.mockResolvedValue(false);
  });

  it("opens a new customer's account, flagged unverified, and signs them in", async () => {
    createUser.mockResolvedValue({ data: { user: { id: "u1" } }, error: null });
    signInWithPassword.mockResolvedValue({
      data: { user: { id: "u1" } },
      error: null,
    });
    const { checkoutSignup } = await import("@/services/auth/checkout-signup");
    const result = await checkoutSignup(input, extra);

    expect(result).toEqual({
      status: "signed-in",
      created: true,
      registrationEventId: expect.stringMatching(/^inscription-[0-9a-f]{32}$/),
    });
    expect(createUser).toHaveBeenCalledWith({
      email: "kana@example.test",
      password: input.password,
      email_confirm: true,
      user_metadata: {
        account_type: "LEARNER",
        learner_course: "un-serum-mental",
      },
      app_metadata: { checkout_account: true },
    });
    expect(signInWithPassword).toHaveBeenCalledWith({
      email: "kana@example.test",
      password: input.password,
    });
    expect(ensureProfile).toHaveBeenCalledWith({ id: "u1" });
    // Our own « confirme ton adresse » goes out, blocking nothing.
    expect(sendVerificationEmail).toHaveBeenCalledWith({
      userId: "u1",
      email: "kana@example.test",
      fullName: "Kana Test",
    });
  });

  it("signs an existing customer in when the password typed is theirs", async () => {
    createUser.mockResolvedValue({
      data: { user: null },
      error: { code: "email_exists" },
    });
    loginUser.mockResolvedValue({ error: null });
    const { checkoutSignup } = await import("@/services/auth/checkout-signup");
    const result = await checkoutSignup(input, extra);

    expect(result).toEqual({ status: "signed-in", created: false });
    expect(loginUser).toHaveBeenCalledWith({
      email: "kana@example.test",
      password: input.password,
    });
    expect(signInWithPassword).not.toHaveBeenCalled();
    expect(sendVerificationEmail).not.toHaveBeenCalled();
  });

  it("never signs an existing customer in with a wrong password: asks for it", async () => {
    createUser.mockResolvedValue({
      data: { user: null },
      error: { code: "email_exists" },
    });
    loginUser.mockResolvedValue({ error: "Email ou mot de passe incorrect." });
    const { checkoutSignup, checkoutSignIn } =
      await import("@/services/auth/checkout-signup");
    const result = await checkoutSignup(input, extra);
    expect(result.status).toBe("exists");
    expect(result.status === "exists" && result.error).toContain(
      "Mot de passe oublié",
    );

    // The password asked next: still refused when wrong.
    const retry = await checkoutSignIn("kana@example.test", "mauvais");
    expect(retry.status).toBe("exists");
    loginUser.mockResolvedValue({ error: null });
    const ok = await checkoutSignIn("kana@example.test", "le-bon");
    expect(ok).toEqual({ status: "signed-in", created: false });
  });

  it("stops password guessing on one address", async () => {
    rateLimited.mockResolvedValue(true);
    const { checkoutSignIn } = await import("@/services/auth/checkout-signup");
    const result = await checkoutSignIn("kana@example.test", "x");
    expect(result).toEqual({ status: "exists", error: "trop" });
    expect(loginUser).not.toHaveBeenCalled();
  });

  it("lets a fresh checkout account fix its address before paying, never after", async () => {
    const authUser = {
      id: "u1",
      email: "kana@gmai.com",
      app_metadata: { checkout_account: true },
    };
    const profile = { id: "u1", fullName: "Kana Test", emailVerifiedAt: null };
    updateUserById.mockResolvedValue({ error: null });
    findPayment.mockResolvedValue(undefined);
    const { fixCheckoutEmail } =
      await import("@/services/auth/checkout-signup");

    const fixed = await fixCheckoutEmail(authUser, profile, "kana@gmail.com");
    expect(fixed).toEqual({ error: null, email: "kana@gmail.com" });
    expect(updateUserById).toHaveBeenCalledWith("u1", {
      email: "kana@gmail.com",
      email_confirm: true,
    });
    expect(sendVerificationEmail).toHaveBeenCalledWith({
      userId: "u1",
      email: "kana@gmail.com",
      fullName: "Kana Test",
    });

    // Paid already: from the settings only.
    updateUserById.mockClear();
    findPayment.mockResolvedValue({ id: "p1" });
    const refused = await fixCheckoutEmail(authUser, profile, "x@gmail.com");
    expect(refused.error).toContain("Paramètres");
    expect(updateUserById).not.toHaveBeenCalled();

    // An ordinary account (not opened at the checkout): refused too.
    findPayment.mockResolvedValue(undefined);
    const ordinary = await fixCheckoutEmail(
      { ...authUser, app_metadata: {} },
      profile,
      "x@gmail.com",
    );
    expect(ordinary.error).toContain("Paramètres");
    expect(updateUserById).not.toHaveBeenCalled();
  });
});
