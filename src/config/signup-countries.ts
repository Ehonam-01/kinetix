import { PAYDUNYA_COUNTRY_OPTIONS } from "./paydunya-countries";

// The « Pays » asked at sign-up (explicit user request, 10 December 2026:
// picked from a list, never typed): the countries the payment form offers,
// then the other ones members come from. Stored as the country's name in
// profiles.country, the free text the settings page already edits.
export const SIGNUP_COUNTRY_OPTIONS = PAYDUNYA_COUNTRY_OPTIONS;
export const SIGNUP_MORE_COUNTRIES = [
  "Afrique du Sud",
  "Algérie",
  "Angola",
  "Burundi",
  "Cap-Vert",
  "Centrafrique",
  "Comores",
  "Congo",
  "Djibouti",
  "Égypte",
  "Éthiopie",
  "Gabon",
  "Gambie",
  "Ghana",
  "Guinée",
  "Guinée-Bissau",
  "Guinée équatoriale",
  "Kenya",
  "Liberia",
  "Madagascar",
  "Maroc",
  "Maurice",
  "Mauritanie",
  "Niger",
  "Nigeria",
  "Ouganda",
  "RD Congo",
  "Rwanda",
  "Sierra Leone",
  "Tanzanie",
  "Tchad",
  "Tunisie",
  "Belgique",
  "Canada",
  "États-Unis",
  "France",
  "Suisse",
  "Autre pays",
] as const;

// Every name the list can send: the only values the server accepts.
export const SIGNUP_COUNTRY_NAMES: readonly string[] = [
  ...SIGNUP_COUNTRY_OPTIONS.map((c) => c.label),
  ...SIGNUP_MORE_COUNTRIES,
];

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
