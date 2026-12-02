-- Affiliation only (explicit user decision, 2026-12): the sponsor earns
-- 30 % of the first subscription and 10 % of each renewal, both editable
-- in /admin/commission-rules afterwards. Rules are versioned, never edited
-- in place: the current default rule is closed now and a new one opens at
-- the same instant. Rates in basis points.

-- First subscription: the default DIRECT_SALE rule (no course, no
-- category) goes to 30 %, unless it already is.
WITH closed AS (
  UPDATE "commission_rules"
  SET "effective_to" = now()
  WHERE "scope" = 'DIRECT_SALE'
    AND "course_id" IS NULL
    AND "category" IS NULL
    AND "effective_from" <= now()
    AND ("effective_to" IS NULL OR "effective_to" > now())
    AND NOT ("commission_type" = 'PERCENTAGE' AND "rate" = 3000)
  RETURNING 1
)
INSERT INTO "commission_rules" ("scope", "commission_type", "rate", "effective_from")
SELECT 'DIRECT_SALE', 'PERCENTAGE', 3000, now()
WHERE EXISTS (SELECT 1 FROM closed)
   OR NOT EXISTS (
     SELECT 1 FROM "commission_rules"
     WHERE "scope" = 'DIRECT_SALE'
       AND "course_id" IS NULL
       AND "category" IS NULL
       AND "effective_from" <= now()
       AND ("effective_to" IS NULL OR "effective_to" > now())
   );
--> statement-breakpoint

-- Renewals: their own rule, the category RENOUVELLEMENT
-- (repositories/commission-rules.ts SUBSCRIPTION_RENEWAL_CATEGORY), at 10 %.
INSERT INTO "commission_rules" ("scope", "category", "commission_type", "rate")
SELECT 'DIRECT_SALE', 'RENOUVELLEMENT', 'PERCENTAGE', 1000
WHERE NOT EXISTS (
  SELECT 1 FROM "commission_rules"
  WHERE "scope" = 'DIRECT_SALE' AND "category" = 'RENOUVELLEMENT' AND "course_id" IS NULL
);
