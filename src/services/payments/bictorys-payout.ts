import "server-only";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import {
  getBictorysPayoutApiKey,
  getBictorysPayoutSecretCode,
} from "@/config/env.bictorys";
import type { mobileMoneyOperatorEnum } from "@/db/schema/withdrawals";
import { OPERATOR_TO_BICTORYS_PAYMENT_TYPE } from "./bictorys-operators";
import { toInternationalPhoneNumber } from "./paydunya";
import { PayoutRejectedError } from "./payout-errors";

// https://docs.bictorys.com/reference/createpayout — single (non-batch)
// payout, distinct from PaymentProvider (services/payments/provider.ts,
// inbound charges only). Withdrawal automation is Bictorys-only: Moneroo
// has no payout integration configured (see the withdrawal_requests schema
// comment), so this isn't behind the same provider-selector.ts toggle as
// charges — approveWithdrawal (services/admin/approve-withdrawal.ts) calls
// it directly.
const BASE_URL =
  process.env.NODE_ENV === "production"
    ? "https://api.bictorys.com"
    : "https://api.test.bictorys.com";

const payoutResponseSchema = z.object({ id: z.string() });

// Bictorys' error codes an admin can act on (docs.bictorys.com, createPayout
// responses), turned into a plain instruction shown above the raw answer.
const BICTORYS_PAYOUT_ERROR_HINTS: [string[], string][] = [
  [
    ["E400-38"],
    "Solde Bictorys insuffisant : rechargez votre solde marchand Bictorys puis relancez le virement.",
  ],
  [
    ["E400-28", "E400-25", "E400-33"],
    "Les transferts vers cet opérateur ne sont pas activés sur votre compte Bictorys : demandez leur activation à Bictorys.",
  ],
  [
    [
      "E400-34",
      "E400-35",
      "E400-36",
      "E400-37",
      "E400-51",
      "E400-52",
      "E400-53",
      "E400-54",
    ],
    "Code secret de transfert Bictorys refusé, manquant ou verrouillé : vérifiez BICTORYS_MERCHANT_SECRET_CODE et votre tableau de bord Bictorys.",
  ],
  [
    ["E400-55", "E400-9"],
    "Numéro de téléphone refusé par Bictorys : vérifiez le numéro du membre.",
  ],
  [
    ["Invalid api key"],
    "Clé refusée pour les virements : créez dans le tableau de bord Bictorys une clé API avec le droit de transfert (payout), puis mettez-la dans la variable BICTORYS_PAYOUT_API_KEY sur Vercel et redéployez.",
  ],
  [
    ["E401-5", "E401-6"],
    "Compte Bictorys restreint ou non activé : contactez Bictorys.",
  ],
];

export type CreatePayoutInput = {
  amount: number;
  phone: string;
  operator: (typeof mobileMoneyOperatorEnum.enumValues)[number];
  // ISO 3166-1 alpha-2 — chosen by the member on the withdrawal form
  // (config/bictorys-countries.ts), same as the payment side.
  country: string;
  recipientName: string;
};

export type PayoutResult = { payoutProviderReference: string };

// Shared with paydunya-payout.ts — see payout-errors.ts. Re-exported so
// existing imports keep working.
export { PayoutRejectedError };

// Returns once Bictorys has *accepted* the payout request (201) — this is
// not confirmation the money arrived. approveWithdrawal stores
// payoutProviderReference and leaves the request in PROCESSING;
// handle-payout-webhook.ts moves it to PAID only once Bictorys' webhook
// confirms the transfer actually succeeded.
export async function createBictorysPayout(
  input: CreatePayoutInput,
): Promise<PayoutResult> {
  const paymentType = OPERATOR_TO_BICTORYS_PAYMENT_TYPE[input.operator];
  if (!paymentType) {
    throw new PayoutRejectedError(
      `Bictorys ne supporte pas l'opérateur ${input.operator}.`,
    );
  }
  // Read before anything is sent: a missing key or transfer PIN means no
  // transfer can have started, so the request may safely go back to review
  // (PayoutRejectedError) instead of being left "uncertain".
  let apiKey: string;
  let secretCode: string;
  try {
    apiKey = getBictorysPayoutApiKey();
    secretCode = getBictorysPayoutSecretCode();
  } catch {
    throw new PayoutRejectedError(
      "Configuration Bictorys incomplète : la clé API de virement (BICTORYS_PAYOUT_API_KEY, ou à défaut BICTORYS_SECRET_KEY) ou le code secret de transfert à 4 chiffres (BICTORYS_MERCHANT_SECRET_CODE) manque dans les variables d'environnement. Aucun virement n'a été envoyé.",
    );
  }
  // One id per attempt: sent as Bictorys' idempotency-key (a retried
  // request is executed only once) and as merchantReference, and quoted in
  // the failure reason so Bictorys' support can trace the attempt.
  const attemptId = randomUUID();
  // Exactly the documented createPayout shape (docs.bictorys.com/reference/
  // createpayout): payment_type is the only query parameter (country_code
  // belongs to the batch endpoint), customerObject.country is required, and
  // the phone is in E.164 (+<code><number>): without the "+", Bictorys
  // can't read the country from it and answers "Phone country does not
  // match provided country" (caught live on 23/12, after a first attempt
  // with country_code and no customerObject.country got "E500-0").
  const response = await fetch(
    `${BASE_URL}/pay/v1/payouts?payment_type=${paymentType}`,
    {
      method: "POST",
      headers: {
        "X-API-Key": apiKey,
        "idempotency-key": attemptId,
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({
        amount: input.amount,
        currency: "XOF",
        country: input.country,
        transactionType: "transfer",
        // Not in Bictorys' createPayout reference, but required by the
        // operator behind it: without it, « E400-49: [description must be a
        // string] » (caught live, 23/12, T-Money Togo). paymentReason is the
        // documented one, shown on the recipient's receipt.
        description: "Retrait Kinetix Africa",
        paymentReason: "Retrait Kinetix Africa",
        // A bare UUID, not a compound string — see bictorys.ts's
        // createPayment for the same fix and why (Bictorys rejects
        // anything else with "E400-46: Invalid merchantReference format",
        // caught live against the charges endpoint). Purely informational
        // on our side either way: approveWithdrawal matches the webhook
        // back to this payout via payoutProviderReference (Bictorys' own
        // returned id), never via merchantReference.
        merchantReference: attemptId,
        customerObject: {
          name: input.recipientName,
          phone: toInternationalPhoneNumber(input.phone, input.country),
          country: input.country,
        },
        merchant: { secretCode },
      }),
    },
  );

  if (!response.ok) {
    const body = await response.text();
    const hint = BICTORYS_PAYOUT_ERROR_HINTS.find(([codes]) =>
      codes.some((code) => body.includes(code)),
    )?.[1];
    const trace = response.headers.get("x-amzn-trace-id");
    const message = `${hint ? `${hint} ` : ""}(Bictorys /pay/v1/payouts a répondu ${response.status} : ${body} — référence de la tentative : ${attemptId}${trace ? `, trace : ${trace}` : ""})`;
    throw response.status >= 400 && response.status < 500
      ? new PayoutRejectedError(message)
      : new Error(message);
  }

  const result = payoutResponseSchema.parse(await response.json());
  return { payoutProviderReference: result.id };
}
