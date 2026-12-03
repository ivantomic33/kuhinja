import { z } from "zod";
import { SupplierPriceForms } from "@/components/suppliers/SupplierPriceForms";
import { PageHeader } from "@/components/ui/PageHeader";
import { PrimaryButton } from "@/components/ui/PrimaryButton";
import { rankSupplierQuotes, type SupplierQuote } from "@/lib/suppliers/schemas";
import { createClient } from "@/lib/supabase/server";
import { formatMoney, formatPercent, formatShortDate } from "@/lib/utils/format";
import { belgradeDateString } from "@/lib/waste/period";
import { requirePageRole, resolveActiveWorkspace } from "@/lib/workspace/server";

const ingredientSchema = z.string().uuid();

export default async function SuppliersPage({
  searchParams,
}: {
  searchParams: Promise<{ ingredient?: string | string[] }>;
}) {
  // Prices are money: chef+ only (cook price isolation).
  await requirePageRole("chef");
  const [{ ingredient }, workspace, supabase] = await Promise.all([
    searchParams,
    resolveActiveWorkspace(),
    createClient(),
  ]);
  const header = (
    <PageHeader
      title="Cene dobavljača"
      description="Uporedi važeće cene dobavljača za jedan sastojak."
    />
  );
  if (!workspace) {
    return (
      <section className="grid gap-5">
        {header}
        <p role="alert">Nema aktivnog radnog prostora.</p>
      </section>
    );
  }

  const { workspaceId } = workspace;
  const [ingredients, suppliers] = await Promise.all([
    supabase.from("ingredients").select("id, name, unit").eq("workspace_id", workspaceId).order("name").limit(1000),
    supabase.from("suppliers").select("id, name").eq("workspace_id", workspaceId).order("name").limit(500),
  ]);
  if (ingredients.error || suppliers.error) {
    return (
      <section className="grid gap-5">
        {header}
        <p role="alert">Sastojci ili dobavljači nisu učitani.</p>
      </section>
    );
  }

  const ingredientRows = (ingredients.data ?? []) as Array<{ id: string; name: string; unit: string }>;
  const supplierRows = (suppliers.data ?? []) as Array<{ id: string; name: string }>;
  const selected = ingredientSchema.safeParse(ingredient);
  const current = selected.success
    ? ingredientRows.find(({ id }) => id === selected.data)
    : ingredientRows[0];
  const prices = current
    ? await supabase
        .from("current_supplier_prices")
        .select("supplier_id, supplier_name, price, valid_from")
        .eq("workspace_id", workspaceId)
        .eq("ingredient_id", current.id)
    : null;
  const ranked = prices?.data ? rankSupplierQuotes(prices.data as SupplierQuote[]) : [];

  return (
    <section className="grid gap-5">
      {header}
      {ingredientRows.length ? (
        <form action="/suppliers" className="flex flex-wrap items-end gap-3">
          <label className="grid gap-1">
            Sastojak
            <select
              name="ingredient"
              defaultValue={current?.id}
              className="min-h-11 rounded-lg border border-border-strong bg-surface px-3"
            >
              {ingredientRows.map(({ id, name }) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </select>
          </label>
          <PrimaryButton type="submit" variant="secondary">
            Prikaži cene
          </PrimaryButton>
        </form>
      ) : (
        <p>Dodaj sastojak da bi uporedio cene.</p>
      )}
      {prices?.error ? <p role="alert">Cene nisu učitane.</p> : null}
      {current && !prices?.error && !ranked.length ? <p>Nema važećih cena za ovaj sastojak.</p> : null}
      {ranked.length ? (
        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <caption className="sr-only">Važeće cene dobavljača za {current?.name}</caption>
            <thead>
              <tr className="border-b border-border">
                <th className="p-2" scope="col">Dobavljač</th>
                <th className="p-2" scope="col">Cena (RSD / {current?.unit})</th>
                <th className="p-2" scope="col">Razlika</th>
                <th className="p-2" scope="col">Važi od</th>
              </tr>
            </thead>
            <tbody>
              {ranked.map((row) => (
                <tr key={row.supplier_id} className="border-b border-border">
                  <th scope="row" className="p-2">
                    {row.supplier_name}
                    {row.cheapest ? <span className="ml-2 text-sm font-semibold">Najpovoljnije</span> : null}
                  </th>
                  <td className="p-2">{formatMoney(row.price, { fractionDigits: 2 })}</td>
                  <td className="p-2">
                    {row.cheapest
                      ? "—"
                      : `+${formatMoney(row.overCheapest, { fractionDigits: 2 })} (${formatPercent(row.overCheapestPercent, { signed: true })})`}
                  </td>
                  <td className="p-2">
                    <time dateTime={row.valid_from}>{formatShortDate(`${row.valid_from}T12:00:00Z`)}</time>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
      <SupplierPriceForms
        workspaceId={workspaceId}
        ingredientId={current?.id ?? null}
        suppliers={supplierRows}
        today={belgradeDateString()}
      />
    </section>
  );
}
