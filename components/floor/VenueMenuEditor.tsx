"use client";

import { Plus, Trash2 } from "lucide-react";
import { useId, useState, useTransition } from "react";
import { PrimaryButton } from "@/components/ui/PrimaryButton";
import { useToast } from "@/components/ui/Toast";
import { saveVenueMenu } from "@/lib/floor/actions";
import { MENU_MAX_ITEMS, MENU_NAME_MAX, type MenuItem } from "@/lib/floor/layout";

type Row = { key: number; name: string; price: string };
let seq = 0;
const toRow = (item: MenuItem): Row => ({ key: ++seq, name: item.name, price: String(item.price) });
const blank = (): Row => ({ key: ++seq, name: "", price: "" });

/** Owner: dishes and prices shown to guests on the public reservations page. */
export function VenueMenuEditor({ initialItems, canEdit }: { initialItems: MenuItem[]; canEdit: boolean }) {
  const id = useId();
  const { toast } = useToast();
  const [rows, setRows] = useState<Row[]>(() => (initialItems.length ? initialItems.map(toRow) : [blank()]));
  const [saving, startSaving] = useTransition();

  const update = (key: number, patch: Partial<Row>) => setRows((all) => all.map((r) => (r.key === key ? { ...r, ...patch } : r)));

  function save() {
    const filled = rows.filter((r) => r.name.trim() || r.price.trim());
    const items = filled.map((r) => ({ name: r.name.trim(), price: Number(r.price.replace(",", ".")) }));
    if (items.some((i) => !i.name || !Number.isFinite(i.price) || i.price < 0)) {
      toast("Svako jelo mora imati naziv i ispravnu cenu.", "danger");
      return;
    }
    startSaving(async () => {
      const result = await saveVenueMenu({ items });
      if ("error" in result) {
        toast(result.error.message, "danger");
        return;
      }
      toast("Meni je sačuvan i vidljiv gostima.", "success");
    });
  }

  return (
    <section className="tb-cd fx-spot-border grid gap-4 p-4" aria-labelledby={`${id}-title`}>
      <div>
        <h2 id={`${id}-title`} className="text-base font-semibold text-text">Napravi meni za početnu stranu</h2>
        <p className="text-sm text-text-2">Jela i cene koje gosti vide kad otvore tvoj lokal u Rezervacijama.</p>
      </div>
      <ul className="grid gap-2">
        {rows.map((row, i) => (
          <li key={row.key} className="grid grid-cols-[1fr_8rem_auto] items-end gap-2">
            <div className="grid gap-1">
              {i === 0 ? <label htmlFor={`${id}-n-${row.key}`} className="text-sm font-medium text-text-2">Jelo</label> : null}
              <input
                id={`${id}-n-${row.key}`}
                aria-label={i === 0 ? undefined : `Jelo ${i + 1}`}
                className="field-control"
                value={row.name}
                maxLength={MENU_NAME_MAX}
                disabled={!canEdit}
                placeholder="npr. Pljeskavica"
                onChange={(e) => update(row.key, { name: e.target.value })}
              />
            </div>
            <div className="grid gap-1">
              {i === 0 ? <label htmlFor={`${id}-p-${row.key}`} className="text-sm font-medium text-text-2">Cena (RSD)</label> : null}
              <input
                id={`${id}-p-${row.key}`}
                aria-label={i === 0 ? undefined : `Cena ${i + 1}`}
                className="field-control"
                inputMode="decimal"
                value={row.price}
                disabled={!canEdit}
                placeholder="0"
                onChange={(e) => update(row.key, { price: e.target.value })}
              />
            </div>
            {canEdit ? (
              <PrimaryButton
                variant="ghost"
                size="sm"
                aria-label={`Ukloni ${row.name || "jelo"}`}
                onClick={() => setRows((all) => all.filter((r) => r.key !== row.key))}
              >
                <Trash2 className="size-4" aria-hidden="true" />
              </PrimaryButton>
            ) : null}
          </li>
        ))}
      </ul>
      {canEdit ? (
        <div className="flex flex-wrap gap-2">
          <PrimaryButton
            variant="outline"
            leftIcon={<Plus className="size-4" aria-hidden="true" />}
            disabled={rows.length >= MENU_MAX_ITEMS}
            onClick={() => setRows((all) => [...all, blank()])}
          >
            Dodaj jelo
          </PrimaryButton>
          <PrimaryButton loading={saving} onClick={save}>Sačuvaj meni</PrimaryButton>
        </div>
      ) : (
        <p className="text-sm text-text-2">Meni menja vlasnik ili menadžer.</p>
      )}
    </section>
  );
}
