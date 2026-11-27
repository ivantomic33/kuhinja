import { z } from "zod";
import { money2Schema } from "@/lib/purchase-orders/schemas";

export const supplierPriceSchema = z.object({
  workspaceId: z.string().uuid(),
  ingredientId: z.string().uuid(),
  supplierId: z.string().uuid(),
  price: money2Schema,
  validFrom: z.string().date(),
}).strict();
