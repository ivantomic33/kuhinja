import { z } from "zod";

const isoDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Datum mora biti YYYY-MM-DD")
  .refine((value) => {
    const d = new Date(`${value}T00:00:00Z`);
    // Round-trip rejects 2026-02-31; the year window keeps queries on real data.
    return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value && value >= "2000-01-01" && value <= "2100-12-31";
  }, "Neispravan datum");

/** Longest period one normativi read/export may cover. */
export const NORMATIVI_MAX_RANGE_DAYS = 370;

function checkNormativiRange(value: { from: string; to: string }, ctx: z.RefinementCtx) {
  if (value.from > value.to) {
    ctx.addIssue({
      code: "custom",
      message: "Početni datum mora biti pre završnog.",
      path: ["from"],
    });
  }
  const fromMs = Date.parse(`${value.from}T00:00:00Z`);
  const toMs = Date.parse(`${value.to}T00:00:00Z`);
  const days = Math.floor((toMs - fromMs) / 86_400_000);
  if (days > NORMATIVI_MAX_RANGE_DAYS) {
    ctx.addIssue({
      code: "custom",
      message: `Period ne sme biti duži od ${NORMATIVI_MAX_RANGE_DAYS} dana.`,
      path: ["to"],
    });
  }
}

/** Query of GET /api/normativi/data. */
export const normativiDataQuerySchema = z
  .object({
    venueId: z.string().uuid(),
    from: isoDateSchema,
    to: isoDateSchema,
    workspaceId: z.string().uuid().optional(),
  })
  .strict()
  .superRefine(checkNormativiRange);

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
  .superRefine(checkNormativiRange);

export type NormativiExportQuery = z.infer<typeof normativiExportQuerySchema>;
