import { z } from "zod";

const isoDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Datum mora biti YYYY-MM-DD")
  .refine((value) => {
    const d = new Date(`${value}T00:00:00Z`);
    return !Number.isNaN(d.getTime());
  }, "Neispravan datum");

export const normativiExportFormatSchema = z.enum(["pdf", "xlsx"]);
export type NormativiExportFormat = z.infer<typeof normativiExportFormatSchema>;

export const normativiExportQuerySchema = z
  .object({
    format: normativiExportFormatSchema,
    from: isoDateSchema,
    to: isoDateSchema,
    venueId: z.string().uuid(),
    recipeIds: z
      .array(z.string().uuid())
      .min(1, "Izaberi bar jedno jelo.")
      .max(200, "Najviše 200 jela po izvozu."),
    includeSales: z.boolean(),
    workspaceId: z.string().uuid().optional(),
  })
  .strict()
  .superRefine((value, ctx) => {
    if (value.from > value.to) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Početni datum mora biti pre završnog.",
        path: ["from"],
      });
    }
    const fromMs = Date.parse(`${value.from}T00:00:00Z`);
    const toMs = Date.parse(`${value.to}T00:00:00Z`);
    const days = Math.floor((toMs - fromMs) / 86_400_000);
    if (days > 370) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Period ne sme biti duži od 370 dana.",
        path: ["to"],
      });
    }
  });

export type NormativiExportQuery = z.infer<typeof normativiExportQuerySchema>;
