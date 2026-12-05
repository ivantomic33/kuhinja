"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { PrimaryButton } from "@/components/ui/PrimaryButton";
import { useToast } from "@/components/ui/Toast";
import { setReservationStatus, setTableAvailable } from "@/lib/floor/actions";
import { TABLE_STATUS_LABEL, type TableStatus } from "@/lib/floor/layout";
import { cn } from "@/lib/utils/cn";

export type OwnerTable = { id: string; name: string; seats: number; status: TableStatus };
export type OwnerReservation = {
  id: string;
  table_name: string;
  email: string;
  phone: string;
  note: string | null;
  status: "active" | "done" | "cancelled";
  created_at: string;
};

const STATUS_DOT: Record<TableStatus, string> = { free: "bg-[#3fa45b]", reserved: "bg-[#d9483b]", unavailable: "bg-[#7a7672]" };
const RES_LABEL: Record<OwnerReservation["status"], string> = { active: "Aktivna", done: "Završena", cancelled: "Otkazana" };
const when = (iso: string) => new Date(iso).toLocaleString("sr-Latn", { dateStyle: "medium", timeStyle: "short" });

/** Owner: table statuses and every reservation guests made (email, phone, note, table). */
export function ReservationsPanel({ tables, reservations, canEdit }: { tables: OwnerTable[]; reservations: OwnerReservation[]; canEdit: boolean }) {
  const router = useRouter();
  const { toast } = useToast();
  const [pending, start] = useTransition();

  function run(action: () => Promise<{ error?: { message: string } } | object>, ok: string) {
    start(async () => {
      const result = await action();
      if ("error" in result && result.error) {
        toast(result.error.message, "danger");
        return;
      }
      toast(ok, "success");
      router.refresh();
    });
  }

  return (
    <div className="grid gap-4">
      <section className="tb-cd fx-spot-border grid gap-3 p-4" aria-labelledby="res-tables">
        <h2 id="res-tables" className="text-base font-semibold text-text">Stolovi</h2>
        {tables.length === 0 ? (
          <p className="text-sm text-text-2">Još nema stolova. Napravi raspored u kartici Raspored.</p>
        ) : (
          <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {tables.map((t) => (
              <li key={t.id} className="flex items-center justify-between gap-2 rounded-lg border border-border px-3 py-2">
                <span className="flex items-center gap-2 text-sm">
                  <span className={cn("size-2.5 rounded-full", STATUS_DOT[t.status])} aria-hidden="true" />
                  <strong>{t.name}</strong> · {t.seats} mesta · {TABLE_STATUS_LABEL[t.status]}
                </span>
                {canEdit && t.status !== "reserved" ? (
                  <PrimaryButton
                    size="sm"
                    variant="ghost"
                    disabled={pending}
                    onClick={() => run(() => setTableAvailable({ tableId: t.id, available: t.status === "unavailable" }), "Sto je ažuriran.")}
                  >
                    {t.status === "unavailable" ? "Označi slobodnim" : "Nije slobodan"}
                  </PrimaryButton>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="tb-cd fx-spot-border grid gap-3 p-4" aria-labelledby="res-list">
        <h2 id="res-list" className="text-base font-semibold text-text">Rezervacije</h2>
        {reservations.length === 0 ? (
          <p className="text-sm text-text-2">Još nema rezervacija. Kad gost rezerviše sto, pojaviće se ovde i stići će ti email.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="text-text-2">
                <tr>
                  <th scope="col" className="py-2 pr-3 font-medium">Vreme</th>
                  <th scope="col" className="py-2 pr-3 font-medium">Sto</th>
                  <th scope="col" className="py-2 pr-3 font-medium">Email</th>
                  <th scope="col" className="py-2 pr-3 font-medium">Telefon</th>
                  <th scope="col" className="py-2 pr-3 font-medium">Napomena</th>
                  <th scope="col" className="py-2 pr-3 font-medium">Status</th>
                  {canEdit ? <th scope="col" className="py-2 font-medium"><span className="sr-only">Akcije</span></th> : null}
                </tr>
              </thead>
              <tbody>
                {reservations.map((r) => (
                  <tr key={r.id} className="border-t border-border align-top">
                    <td className="py-2 pr-3 whitespace-nowrap">{when(r.created_at)}</td>
                    <td className="py-2 pr-3 font-semibold">{r.table_name}</td>
                    <td className="py-2 pr-3"><a className="underline" href={`mailto:${r.email}`}>{r.email}</a></td>
                    <td className="py-2 pr-3 whitespace-nowrap"><a className="underline" href={`tel:${r.phone.replace(/[^+0-9]/g, "")}`}>{r.phone}</a></td>
                    <td className="py-2 pr-3 max-w-xs break-words">{r.note || "—"}</td>
                    <td className="py-2 pr-3">{RES_LABEL[r.status]}</td>
                    {canEdit ? (
                      <td className="py-2 whitespace-nowrap">
                        {r.status === "active" ? (
                          <span className="flex gap-1">
                            <PrimaryButton size="sm" variant="outline" disabled={pending} onClick={() => run(() => setReservationStatus({ reservationId: r.id, status: "done" }), "Rezervacija je završena, sto je slobodan.")}>
                              Završi
                            </PrimaryButton>
                            <PrimaryButton size="sm" variant="ghost" disabled={pending} onClick={() => run(() => setReservationStatus({ reservationId: r.id, status: "cancelled" }), "Rezervacija je otkazana, sto je slobodan.")}>
                              Otkaži
                            </PrimaryButton>
                          </span>
                        ) : null}
                      </td>
                    ) : null}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
