import { z } from "zod";
import { SupplierPriceForms } from "@/components/suppliers/SupplierPriceForms";
import { PageHeader } from "@/components/ui/PageHeader";
import { PrimaryButton } from "@/components/ui/PrimaryButton";
import { hasMinRole } from "@/lib/auth/permissions";
import { requireWorkspaceMember } from "@/lib/workspace/server";
import { formatMoney, formatShortDate } from "@/lib/utils/format";
import { belgradeDateString } from "@/lib/waste/period";

const ingredientSchema = z.string().uuid();

export default async function SuppliersPage({
  searchParams,
}: { searchParams: Promise<{ ingredient?: string | string[] }> }) {
  const [{ ingredient }, member] = await Promise.all([searchParams, requireWorkspaceMember("viewer")]);
  const header = <PageHeader title="Cene dobavljača" />;
  if ("error" in member) return <>{header}<p role="alert">{member.error.message}</p></>;

  const { supabase, workspaceId } = member;
  const [ingredients, suppliers] = await Promise.all([
    supabase.from("ingredients").select("id, name, unit").eq("workspace_id", workspaceId).order("name"),
    supabase.from("suppliers").select("id, name").eq("workspace_id", workspaceId).order("name"),
  ]);
  if (ingredients.error || suppliers.error) {
    return <>{header}<p role="alert">Sastojci ili dobavljači nisu učitani.</p></>;
  }
  const selected = ingredientSchema.safeParse(ingredient);
  const current = selected.success
    ? ingredients.data.find(({ id }) => id === selected.data)
    : ingredients.data[0];
  const prices = current ? await supabase.from("current_supplier_prices")
    .select("supplier_id, supplier_name, price, valid_from")
    .eq("workspace_id", workspaceId).eq("ingredient_id", current.id)
    .order("price").order("supplier_name") : null;

  return (
    <section className="grid gap-5">
      {header}
      {ingredients.data.length ? (
        <form action="/suppliers" className="flex flex-wrap items-end gap-3">
          <label className="grid gap-1">Sastojak
            <select name="ingredient" defaultValue={current?.id} className="min-h-11 rounded-lg border border-border-strong bg-surface px-3">
              {ingredients.data.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
            </select>
          </label>
          <PrimaryButton type="submit" variant="secondary">Prikaži cene</PrimaryButton>
        </form>
      ) : <p>Dodajte sastojak da biste uporedili cene.</p>}
      {prices?.error ? <p role="alert">Cene nisu učitane.</p> : null}
      {current && !prices?.error && !prices?.data?.length ? <p>Nema važećih cena za ovaj sastojak.</p> : null}
      {prices?.data?.length ? (
        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead>
              <tr className="border-b border-border">
                <th className="p-2" scope="col">Dobavljač</th>
                <th className="p-2" scope="col">Cena (RSD / {current?.unit})</th>
                <th className="p-2" scope="col">Važi od</th>
              </tr>
            </thead>
            <tbody>
              {prices.data.map((row) => (
                <tr key={row.supplier_id} className="border-b border-border">
                  <th scope="row" className="p-2">{row.supplier_name}</th>
                  <td className="p-2">{formatMoney(Number(row.price), { fractionDigits: 2 })}</td>
                  <td className="p-2"><time dateTime={row.valid_from}>{formatShortDate(row.valid_from + "T12:00:00Z")}</time></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
      {hasMinRole(member.role, "chef") ? (
        <SupplierPriceForms workspaceId={workspaceId} ingredientId={current?.id ?? null}
          suppliers={suppliers.data} today={belgradeDateString()} />
      ) : null}
    </section>
  );
}
