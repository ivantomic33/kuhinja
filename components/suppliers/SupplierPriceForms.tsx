"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { PrimaryButton } from "@/components/ui/PrimaryButton";
import { upsertSupplier } from "@/lib/purchase-orders/actions";
import { saveSupplierPrice } from "@/lib/suppliers/actions";

const fieldClass = "min-h-11 rounded-lg border border-border-strong bg-surface px-3 text-text";

export function SupplierPriceForms({
  workspaceId,
  ingredientId,
  suppliers,
  today,
}: {
  workspaceId: string;
  ingredientId: string | null;
  suppliers: { id: string; name: string }[];
  today: string;
}) {
  const router = useRouter();
  const [pending, setPending] = useState<"supplier" | "price" | null>(null);
  const [status, setStatus] = useState<{ message: string; error: boolean } | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>, kind: "supplier" | "price") {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    setPending(kind);
    setStatus(null);
    try {
      const result =
        kind === "supplier"
          ? await upsertSupplier({ workspaceId, name: String(data.get("name") ?? "") })
          : await saveSupplierPrice({
              workspaceId,
              ingredientId,
              supplierId: data.get("supplier"),
              price: Number(data.get("price")),
              validFrom: data.get("validFrom"),
            });
      if ("error" in result) {
        setStatus({ message: result.error.message, error: true });
        return;
      }
      form.reset();
      setStatus({ message: kind === "supplier" ? "Dobavljač je dodat." : "Cena je sačuvana.", error: false });
      router.refresh();
    } catch {
      setStatus({ message: "Upis nije uspeo. Pokušaj ponovo.", error: true });
    } finally {
      setPending(null);
    }
  }

  return (
    <div className="grid gap-4">
      {ingredientId && suppliers.length > 0 ? (
        <form className="flex flex-wrap items-end gap-3" onSubmit={(event) => void submit(event, "price")}>
          <label className="grid gap-1">
            Dobavljač
            <select className={fieldClass} name="supplier" required>
              {suppliers.map(({ id, name }) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </select>
          </label>
          <label className="grid gap-1">
            Cena po jedinici (RSD)
            <input className={fieldClass} type="number" name="price" min="0.01" step="0.01" inputMode="decimal" required />
          </label>
          <label className="grid gap-1">
            Važi od
            <input className={fieldClass} name="validFrom" type="date" defaultValue={today} required />
          </label>
          <PrimaryButton type="submit" disabled={pending !== null} loading={pending === "price"}>
            Sačuvaj cenu
          </PrimaryButton>
        </form>
      ) : null}
      <form className="flex flex-wrap items-end gap-3" onSubmit={(event) => void submit(event, "supplier")}>
        <label className="grid gap-1">
          Novi dobavljač
          <input className={fieldClass} required maxLength={120} name="name" autoComplete="organization" />
        </label>
        <PrimaryButton type="submit" variant="secondary" disabled={pending !== null} loading={pending === "supplier"}>
          Dodaj dobavljača
        </PrimaryButton>
      </form>
      {status ? <p role={status.error ? "alert" : "status"}>{status.message}</p> : null}
    </div>
  );
}
