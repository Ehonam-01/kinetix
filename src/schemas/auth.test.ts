import { describe, expect, it } from "vitest";
import {
  forgotPasswordSchema,
  loginSchema,
  registerSchema,
  resetPasswordSchema,
} from "./auth";

describe("registerSchema", () => {
  const base = {
    fullName: "Ama Koffi",
    email: "ama@example.com",
    whatsapp: "+228 90 00 00 00",
    password: "supersecret1",
    country: "Togo",
  };

  it("accepts a registration without any pseudo or sponsor", () => {
    expect(registerSchema.safeParse(base).success).toBe(true);
    expect(
      registerSchema.safeParse({ ...base, sponsorUsername: "" }).success,
    ).toBe(true);
    expect(
      registerSchema.safeParse({ ...base, sponsorUsername: "papa" }).success,
    ).toBe(true);
  });

  it("trims the full name and email", () => {
    const result = registerSchema.parse({
      ...base,
      fullName: "  Ama Koffi  ",
      email: "  ama@example.com  ",
    });
    expect(result.fullName).toBe("Ama Koffi");
    expect(result.email).toBe("ama@example.com");
  });

  it("only accepts a country picked from the list", () => {
    expect(
      registerSchema.safeParse({ ...base, country: "Gabon" }).success,
    ).toBe(true);
    expect(
      registerSchema.safeParse({ ...base, country: "Ma ville" }).success,
    ).toBe(false);
    expect(registerSchema.safeParse({ ...base, country: "" }).success).toBe(
      false,
    );
  });

  it("rejects a password shorter than 8 characters", () => {
    expect(
      registerSchema.safeParse({ ...base, password: "short" }).success,
    ).toBe(false);
  });

  it("rejects an invalid email", () => {
    expect(
      registerSchema.safeParse({ ...base, email: "not-an-email" }).success,
    ).toBe(false);
  });

  it("rejects a full name that is too short", () => {
    expect(registerSchema.safeParse({ ...base, fullName: "A" }).success).toBe(
      false,
    );
  });

  it("still rejects a sponsor pseudo that isn't a valid pseudo", () => {
    expect(
      registerSchema.safeParse({ ...base, sponsorUsername: "pa pa!" }).success,
    ).toBe(false);
  });
});

describe("loginSchema", () => {
  it("requires a non-empty password", () => {
    const result = loginSchema.safeParse({
      email: "ama@example.com",
      password: "",
    });
    expect(result.success).toBe(false);
  });

  it("accepts any non-empty password (server verifies it, not this schema)", () => {
    const result = loginSchema.safeParse({
      email: "ama@example.com",
      password: "x",
    });
    expect(result.success).toBe(true);
  });
});

describe("forgotPasswordSchema", () => {
  it("rejects an invalid email", () => {
    const result = forgotPasswordSchema.safeParse({ email: "nope" });
    expect(result.success).toBe(false);
  });
});

describe("resetPasswordSchema", () => {
  it("rejects a password shorter than 8 characters", () => {
    const result = resetPasswordSchema.safeParse({ password: "short" });
    expect(result.success).toBe(false);
  });

  it("accepts an 8+ character password", () => {
    const result = resetPasswordSchema.safeParse({ password: "supersecret1" });
    expect(result.success).toBe(true);
  });
});
