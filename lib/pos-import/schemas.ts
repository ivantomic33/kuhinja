import { z } from "zod";

export const posFormatModeSchema = z.enum(["auto", "columns"]);

export const posImportRowSchema = z.object({
  name: z.string().min(1),
  quantity: z.number().positive(),
  amount: z.number().nullable(),
  sourceRows: z.number().int().positive(),
});

export const posImportTotalsSchema = z.object({
  rowCount: z.number().int().nonnegative(),
  quantity: z.number().nonnegative(),
  amount: z.number().nullable(),
  skippedRows: z.number().int().nonnegative(),
});

export const posImportParseResponseSchema = z.object({
  fileName: z.string().min(1),
  sha256: z.string().length(64),
  rows: z.array(posImportRowSchema),
  totals: posImportTotalsSchema,
  detectedSaleDate: z.string().nullable().optional(),
  meta: z
    .object({
      format: z.enum(["csv", "xlsx"]),
      delimiter: z.string().optional(),
      sheetName: z.string().optional(),
      headers: z.array(z.string()),
      mapping: z.object({
        name: z.number().int().nonnegative(),
        quantity: z.number().int().nonnegative(),
        amount: z.number().int().nonnegative().nullable(),
        date: z.number().int().nonnegative().nullable(),
      }),
    })
    .optional(),
});

export type PosImportParseResponse = z.infer<typeof posImportParseResponseSchema>;

const uuidSchema = z.string().uuid();
const sha256Schema = z
  .string()
  .length(64)
  .regex(/^[a-f0-9]{64}$/i, "Neispravan otisak fajla.");

const saleDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Neispravan datum prodaje.");

const portionsSchema = z
  .number({ error: (issue) => (issue.input === undefined ? undefined : "Količina mora biti broj") })
  .finite()
  .positive({ message: "Količina mora biti pozitivna" })
  .max(1_000_000, { message: "Količina je prevelika" })
  .refine((value) => Math.round(value * 10000) / 10000 === value, {
    message: "Količina sme imati najviše 4 decimale",
  });

/** Matched POS lines sent to apply_pos_import (no ingredient qty). */
export const applyPosImportLineSchema = z
  .object({
    posName: z.string().trim().min(1).max(200),
    recipeId: uuidSchema,
    portions: portionsSchema,
  })
  .strict();

export const applyPosImportRememberSchema = z
  .object({
    posName: z.string().trim().min(1).max(200),
    action: z.enum(["recipe", "skip"]),
    recipeId: uuidSchema.nullable(),
  })
  .strict()
  .superRefine((value, ctx) => {
    if (value.action === "recipe" && !value.recipeId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Recept je obavezan za zapamćeno uparivanje.",
        path: ["recipeId"],
      });
    }
    if (value.action === "skip" && value.recipeId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Preskočeno mapiranje ne sme imati recept.",
        path: ["recipeId"],
      });
    }
  });

export const applyPosImportSchema = z
  .object({
    workspaceId: uuidSchema,
    venueId: uuidSchema,
    saleDate: saleDateSchema,
    fileName: z.string().trim().min(1).max(260),
    fileSha256: sha256Schema,
    lines: z.array(applyPosImportLineSchema).min(1).max(500),
    remember: z.array(applyPosImportRememberSchema).max(500).default([]),
  })
  .strict();

export const undoPosImportSchema = z
  .object({
    workspaceId: uuidSchema,
    importId: uuidSchema.optional(),
    saleId: uuidSchema.optional(),
  })
  .strict()
  .superRefine((value, ctx) => {
    if (!value.importId && !value.saleId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Potreban je importId ili saleId.",
        path: ["importId"],
      });
    }
  });

export const listPosImportsSchema = z
  .object({
    workspaceId: uuidSchema,
    venueId: uuidSchema.optional(),
    limit: z.number().int().min(1).max(50).default(10),
  })
  .strict();

export const listPosMappingsSchema = z
  .object({
    workspaceId: uuidSchema,
    venueId: uuidSchema,
  })
  .strict();

export type ApplyPosImportInput = z.infer<typeof applyPosImportSchema>;
export type UndoPosImportInput = z.infer<typeof undoPosImportSchema>;
