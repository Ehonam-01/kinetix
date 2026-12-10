import { PAYDUNYA_COUNTRY_OPTIONS } from "./paydunya-countries";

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
