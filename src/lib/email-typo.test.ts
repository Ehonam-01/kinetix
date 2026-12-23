import { describe, expect, it } from "vitest";
import { suggestEmailFix } from "./email-typo";

describe("suggestEmailFix", () => {
  it("catches common misspellings of the usual providers", () => {
    expect(suggestEmailFix("ama@gmai.com")).toBe("ama@gmail.com");
    expect(suggestEmailFix("ama@gmial.com")).toBe("ama@gmail.com");
    expect(suggestEmailFix("ama@gamil.com")).toBe("ama@gmail.com");
    expect(suggestEmailFix("ama@gmail.con")).toBe("ama@gmail.com");
    expect(suggestEmailFix("ama@gmail.co")).toBe("ama@gmail.com");
    expect(suggestEmailFix("ama@gmial.con")).toBe("ama@gmail.com");
    expect(suggestEmailFix("Ama.Mensah@GMAI.COM")).toBe("Ama.Mensah@gmail.com");
    expect(suggestEmailFix("ama@yahooo.fr")).toBe("ama@yahoo.fr");
    expect(suggestEmailFix("ama@hotmial.com")).toBe("ama@hotmail.com");
    expect(suggestEmailFix("ama@outlok.fr")).toBe("ama@outlook.fr");
  });

  it("leaves correct or unrelated domains alone", () => {
    expect(suggestEmailFix("ama@gmail.com")).toBeNull();
    expect(suggestEmailFix("ama@yahoo.fr")).toBeNull();
    expect(suggestEmailFix("ama@evetech.tg")).toBeNull();
    expect(suggestEmailFix("ama@orange.sn")).toBeNull();
    expect(suggestEmailFix("ama@kinetix-africa.com")).toBeNull();
    expect(suggestEmailFix("pas-une-adresse")).toBeNull();
  });
});

describe("registerSchema", () => {
  const base = {
    fullName: "Ama Mensah",
    whatsapp: "+22890000000",
    password: "motdepasse",
  };

  it("refuses a misspelled domain until it's corrected or kept", async () => {
    const { registerSchema, EMAIL_TYPO_ERROR } = await import("@/schemas/auth");
    const typo = registerSchema.safeParse({ ...base, email: "ama@gmai.com" });
    expect(typo.success).toBe(false);
    expect(typo.error?.issues[0]?.message).toBe(EMAIL_TYPO_ERROR);
    expect(
      registerSchema.safeParse({
        ...base,
        email: "ama@gmai.com",
        emailTypoConfirmed: true,
      }).success,
    ).toBe(true);
    expect(
      registerSchema.safeParse({ ...base, email: "ama@gmail.com" }).success,
    ).toBe(true);
  });
});
