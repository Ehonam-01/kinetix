import { describe, expect, it } from "vitest";
import { countryCodeFromName } from "./signup-countries";

describe("countryCodeFromName", () => {
  it("finds the payment form's code from the name on the profile", () => {
    expect(countryCodeFromName("Togo")).toBe("TG");
    expect(countryCodeFromName(" cote d'ivoire ")).toBe("CI");
    expect(countryCodeFromName("Sénégal")).toBe("SN");
    expect(countryCodeFromName("Gabon")).toBeNull();
    expect(countryCodeFromName(null)).toBeNull();
  });
});
