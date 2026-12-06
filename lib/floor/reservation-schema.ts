import { z } from "zod";
import { RESERVATION_DAYS_AHEAD, RESERVATION_GUESTS_MAX } from "./layout.ts";

/** Guest reservation input; create_table_reservation checks time and seats again. */
export const reserveSchema = z.object({
  tableId: z.uuid(),
  email: z.email("Upiši ispravan email.").max(254),
  phone: z.string().trim().regex(/^\+?[0-9 ()/-]{6,30}$/, "Upiši ispravan broj telefona."),
  note: z.string().trim().max(500, "Napomena može imati najviše 500 znakova.").optional().default(""),
  startsAt: z.iso.datetime({ offset: true, message: "Izaberi datum i vreme." }).refine((iso) => {
    const t = Date.parse(iso);
    return t > Date.now() && t < Date.now() + RESERVATION_DAYS_AHEAD * 86_400_000;
  }, `Izaberi termin u narednih ${RESERVATION_DAYS_AHEAD} dana.`),
  guests: z.number().int().min(1, "Upiši broj gostiju.").max(RESERVATION_GUESTS_MAX, `Najviše ${RESERVATION_GUESTS_MAX} gostiju.`),
}).strict();
