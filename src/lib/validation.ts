import { z } from "zod";
import { isAtLeast18, parseIsoDate, UNDERAGE_MESSAGE } from "./age";
import { normalizePhone } from "./phone";

const nameSchema = z
  .string()
  .trim()
  .min(1, "Ce champ est obligatoire.")
  .max(80, "Ce champ est trop long.")
  .regex(/^[\p{L}][\p{L}\s'’-]*$/u, "Utilisez uniquement des lettres, espaces, apostrophes ou traits d'union.");

export const registerSchema = z
  .object({
    qrToken: z.string().trim().min(8, "QR code invalide."),
    firstName: nameSchema,
    lastName: nameSchema,
    dateOfBirth: z.string().trim(),
    phone: z.string().trim().min(8, "Numéro de téléphone invalide."),
    cardToken: z.string().trim().optional(),
    scanKey: z.string().trim().min(8).max(80).optional(),
  })
  .superRefine((value, ctx) => {
    if (!parseIsoDate(value.dateOfBirth)) {
      ctx.addIssue({
        code: "custom",
        path: ["dateOfBirth"],
        message: "Indiquez une date de naissance valide.",
      });
      return;
    }
    const dob = parseIsoDate(value.dateOfBirth)!;
    if (dob.getTime() > Date.now()) {
      ctx.addIssue({
        code: "custom",
        path: ["dateOfBirth"],
        message: "La date de naissance ne peut pas être dans le futur.",
      });
    }
    if (!isAtLeast18(value.dateOfBirth)) {
      ctx.addIssue({
        code: "custom",
        path: ["dateOfBirth"],
        message: UNDERAGE_MESSAGE,
      });
    }
    if (!normalizePhone(value.phone)) {
      ctx.addIssue({
        code: "custom",
        path: ["phone"],
        message: "Indiquez un numéro de téléphone valide, par exemple 06 12 34 56 78.",
      });
    }
  });

export const scanSchema = z.object({
  qrToken: z.string().trim().min(8, "QR code invalide."),
  cardToken: z.string().trim().min(8).optional(),
  phone: z.string().trim().optional(),
  scanKey: z.string().trim().min(8).max(80).optional(),
});

export const reviewSchema = z.object({
  cardToken: z.string().trim().min(8),
});

export const cashierScanSchema = z.object({
  payload: z.string().trim().min(4, "QR code ou code carte invalide."),
  scanKey: z.string().trim().min(8).max(80).optional(),
});

export const settingsSchema = z.object({
  restaurantName: z.string().trim().min(2).max(80),
  googleReviewUrl: z
    .string()
    .trim()
    .url("Indiquez une URL Google Maps valide.")
    .refine((value) => value.startsWith("https://"), "L'URL doit commencer par https://"),
  demoMode: z.boolean(),
  cooldownHours: z.number().int().min(1).max(72),
  birthdayOfferEnabled: z.boolean().optional(),
  birthdayMessage: z.string().trim().min(8).max(240).optional(),
  logoUrl: z
    .string()
    .trim()
    .url()
    .refine((value) => value.startsWith("https://"), "L'URL du logo doit commencer par https://")
    .optional()
    .nullable(),
});

export const offerSchema = z.object({
  title: z.string().trim().min(2).max(80),
  description: z.string().trim().min(2).max(400),
  benefitCode: z.string().trim().min(2).max(40),
  expiresAt: z.string().trim().optional().nullable(),
  messageTemplate: z.string().trim().min(8).max(600),
  audienceType: z.enum(["all", "min_stamps", "near", "birthdays", "manual", "inactive", "reward"]),
  audienceMinStamps: z.number().int().min(0).max(10).optional().nullable(),
  selectedCustomerIds: z.array(z.string()).optional(),
  imageUrl: z
    .string()
    .trim()
    .url()
    .refine((value) => value.startsWith("https://"), "L'URL de l'image doit commencer par https://")
    .optional()
    .nullable(),
});

export function firstZodError(error: z.ZodError): string {
  return error.issues[0]?.message ?? "Les informations saisies sont invalides.";
}
