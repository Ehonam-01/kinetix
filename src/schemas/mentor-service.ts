import { z } from "zod";

export const MENTOR_SERVICE_MAX_OPTIONS = 5;
export const MENTOR_SERVICE_PRICE_MIN = 500;
export const MENTOR_SERVICE_PRICE_MAX = 5_000_000;

const optionSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Donne un nom à chaque formule.")
    .max(80, "Nom de formule : 80 caractères maximum."),
  price: z.coerce
    .number({ message: "Indique un prix pour chaque formule." })
    .int("Le prix doit être un nombre entier de F.")
    .min(
      MENTOR_SERVICE_PRICE_MIN,
      `Prix minimum : ${MENTOR_SERVICE_PRICE_MIN} F.`,
    )
    .max(MENTOR_SERVICE_PRICE_MAX, "Prix trop élevé."),
  description: z
    .string()
    .trim()
    .max(300, "Description de formule : 300 caractères maximum.")
    .optional()
    .or(z.literal("")),
});

// A mentor's service (db/schema/mentor-services.ts).
export const mentorServiceSchema = z.object({
  title: z
    .string()
    .trim()
    .min(5, "Le titre doit faire au moins 5 caractères.")
    .max(90, "Titre : 90 caractères maximum."),
  category: z
    .string()
    .trim()
    .min(1, "Indique le domaine.")
    .max(60, "Domaine : 60 caractères maximum."),
  description: z
    .string()
    .trim()
    .min(40, "Décris ton service en au moins 40 caractères.")
    .max(3000, "Description : 3 000 caractères maximum."),
  thumbnailUrl: z.string().trim().max(500).optional().or(z.literal("")),
  options: z
    .array(optionSchema)
    .min(1, "Ajoute au moins une formule de prix.")
    .max(
      MENTOR_SERVICE_MAX_OPTIONS,
      `${MENTOR_SERVICE_MAX_OPTIONS} formules maximum.`,
    ),
});
export type MentorServiceInput = z.infer<typeof mentorServiceSchema>;
