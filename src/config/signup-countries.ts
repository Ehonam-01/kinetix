import { PAYDUNYA_COUNTRY_OPTIONS } from "./paydunya-countries";

// The « Pays » asked at sign-up (explicit user request, 10 December 2026):
// the countries the payment form offers, then « Autre pays » with the name
// typed. Stored as the country's name in profiles.country, the free text
// the settings page already edits.
export const SIGNUP_COUNTRY_OPTIONS = PAYDUNYA_COUNTRY_OPTIONS;
export const SIGNUP_OTHER_COUNTRY = "OTHER";

function normalize(name: string) {
  return name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z]/gi, "")
    .toLowerCase();
}

// The payment form's country code for the name on the profile (« Togo » →
// « TG »), or null when it isn't one of them (another country, nothing).
export function countryCodeFromName(name: string | null | undefined) {
  if (!name) return null;
  const wanted = normalize(name);
  const found = PAYDUNYA_COUNTRY_OPTIONS.find(
    (c) => normalize(c.label) === wanted || c.value.toLowerCase() === wanted,
  );
  return found?.value ?? null;
}
