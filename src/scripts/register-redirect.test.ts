import { beforeEach, describe, expect, it, vi } from "vitest";

// registerUser after Supabase's signUp: signed in at once (email
// confirmation off) → profile created and sent to payment; no session
// (confirmation on) → the form says to open the email.
const signUp = vi.fn();
const ensureProfile = vi.fn();
const sendVerificationEmail = vi.fn(async () => {});

vi.mock("server-only", () => ({}));
vi.mock("@/db/client", () => ({
  db: { query: { profiles: { findFirst: vi.fn() } } },
}));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({ auth: { signUp } }),
}));
vi.mock("@/services/auth/ensure-profile", () => ({ ensureProfile }));
vi.mock("@/services/auth/email-verification", () => ({
  sendVerificationEmail,
}));
vi.mock("@/lib/trusted-origin", () => ({
  getTrustedOrigin: async () => "https://example.test",
}));
vi.mock("@/lib/pwned-password", () => ({
  isPasswordPwned: async () => false,
  PWNED_PASSWORD_MESSAGE: "pwned",
}));
vi.mock("@/repositories/profiles", () => ({
  findActiveProfileByUsername: async () => ({ id: "sponsor-id" }),
  generateUsername: async () => "kana",
}));
vi.mock("@/repositories/binary-nodes", () => ({
  findNetworkRootUserId: async () => "root-id",
}));

const input = {
  fullName: "Kana Test",
  email: "kana@example.test",
  whatsapp: "+22890000000",
  password: "Un-mot-de-passe-solide-2026",
  sponsorUsername: "parrain",
};

describe("registerUser redirect", () => {
  beforeEach(() => {
    signUp.mockReset();
    ensureProfile.mockReset();
    sendVerificationEmail.mockClear();
  });

  it("sends a member signed in at once to the subscription page", async () => {
    const user = { id: "u1" };
    signUp.mockResolvedValue({ data: { user, session: {} }, error: null });
    const { registerUser } = await import("@/services/auth/register");
    const result = await registerUser(input);
    expect(result).toEqual({
      error: null,
      next: "/dashboard/subscription",
      registrationEventId: expect.stringMatching(/^inscription-[0-9a-f]{32}$/),
    });
    expect(ensureProfile).toHaveBeenCalledWith(user);
    expect(sendVerificationEmail).toHaveBeenCalledWith({
      userId: "u1",
      email: "kana@example.test",
      fullName: "Kana Test",
    });
  });

  it("sends a learner to the course they came to buy", async () => {
    signUp.mockResolvedValue({
      data: { user: { id: "u2" }, session: {} },
      error: null,
    });
    const { registerUser } = await import("@/services/auth/register");
    const result = await registerUser(input, { learnerCourseSlug: "video-ia" });
    expect(result).toEqual({
      error: null,
      next: "/formations/video-ia/acheter?seule=1",
      registrationEventId: expect.stringMatching(/^inscription-[0-9a-f]{32}$/),
    });
  });

  it("keeps the confirmation screen when there is no session", async () => {
    signUp.mockResolvedValue({
      data: { user: { id: "u3", identities: [{}] }, session: null },
      error: null,
    });
    const { registerUser } = await import("@/services/auth/register");
    const result = await registerUser(input);
    expect(result).toEqual({
      error: null,
      next: null,
      registrationEventId: expect.stringMatching(/^inscription-[0-9a-f]{32}$/),
    });
    expect(ensureProfile).not.toHaveBeenCalled();
    expect(sendVerificationEmail).not.toHaveBeenCalled();
  });

  it("says the account already exists instead of promising an e-mail Supabase never sends", async () => {
    // What Supabase answers for an address that already has an account.
    signUp.mockResolvedValue({
      data: { user: { id: "u4", identities: [] }, session: null },
      error: null,
    });
    const { registerUser } = await import("@/services/auth/register");
    const result = await registerUser(input);
    expect(result.error).toContain("Un compte existe déjà");
    expect(ensureProfile).not.toHaveBeenCalled();
  });
});
