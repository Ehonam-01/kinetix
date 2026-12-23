// Typo check on the domain of an e-mail typed at sign-up. A misspelled
// domain still passes as a valid address, but the confirmation e-mail never
// arrives and the account stays stuck (caught live: « gmai.com »). Only a
// suggestion: the visitor can keep an address that really is correct.

// The providers members actually use, most common first (a tie on distance
// goes to the first).
const COMMON_DOMAINS = [
  "gmail.com",
  "yahoo.fr",
  "yahoo.com",
  "hotmail.com",
  "hotmail.fr",
  "outlook.com",
  "outlook.fr",
  "icloud.com",
  "live.fr",
  "live.com",
  "msn.com",
  "protonmail.com",
];

// Misspellings too far from the right domain for the distance check.
const KNOWN_TYPOS: Record<string, string> = {
  "gmail.co": "gmail.com",
  "gmail.cm": "gmail.com",
  "gmail.fr": "gmail.com",
  "gmail.om": "gmail.com",
  "gmaill.com": "gmail.com",
  "gmail.com.com": "gmail.com",
  "googlemail.co": "googlemail.com",
  "yahoo.cm": "yahoo.com",
  "yahoo.co": "yahoo.com",
  "hotmail.co": "hotmail.com",
  "hotmail.cm": "hotmail.com",
};

function distance(a: string, b: string): number {
  // Damerau-Levenshtein (optimal string alignment): a swap of two letters,
  // « gmial », counts as one typo.
  const d = Array.from({ length: a.length + 1 }, (_, i) =>
    Array.from({ length: b.length + 1 }, (_, j) =>
      i === 0 ? j : j === 0 ? i : 0,
    ),
  );
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(
        d[i - 1][j] + 1,
        d[i][j - 1] + 1,
        d[i - 1][j - 1] + cost,
      );
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
      }
    }
  }
  return d[a.length][b.length];
}

// The corrected address, or null when the domain looks right (or is too
// unlike any common provider to guess).
export function suggestEmailFix(email: string): string | null {
  const trimmed = email.trim();
  const at = trimmed.lastIndexOf("@");
  if (at < 1) return null;
  const local = trimmed.slice(0, at);
  const domain = trimmed.slice(at + 1).toLowerCase();
  if (!domain || COMMON_DOMAINS.includes(domain)) return null;

  const known = KNOWN_TYPOS[domain];
  if (known) return `${local}@${known}`;

  let best: { domain: string; d: number } | null = null;
  for (const candidate of COMMON_DOMAINS) {
    const d = distance(domain, candidate);
    if (!best || d < best.d) best = { domain: candidate, d };
  }
  // One typo, or two on a long enough domain (« gmial.con »).
  if (best && (best.d === 1 || (best.d === 2 && domain.length >= 8))) {
    return `${local}@${best.domain}`;
  }
  return null;
}
