import { requireActionUser } from "@/lib/server/action";
import { resolveActiveWorkspace } from "@/lib/workspace/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** "Preuzmi šablon (XLSX)" (§9.10): header row only (no sample data) + an instructions sheet. Chef+. */
export async function GET() {
  const auth = await requireActionUser();
  if ("error" in auth) return Response.json(auth, { status: 401 });
  const active = await resolveActiveWorkspace();
  if (!active) return Response.json({ error: { code: "FORBIDDEN", message: "Nema aktivnog lokala." } }, { status: 403 });
  const { data: isChef } = await auth.supabase.rpc("is_member", { p_workspace_id: active.workspaceId, p_min_role: "chef" });
  if (!isChef) return Response.json({ error: { code: "FORBIDDEN", message: "Nemaš pristup." } }, { status: 403 });

  const ExcelJS = await import("exceljs");
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet("Sastojci");
  sheet.columns = [
    { header: "Naziv", key: "name", width: 32 },
    { header: "JM", key: "unit", width: 8 },
    { header: "Cena", key: "price", width: 14 },
    { header: "Dobavljač", key: "supplier", width: 28 },
  ];
  sheet.getRow(1).font = { bold: true };
  const info = workbook.addWorksheet("Uputstvo");
  info.addRow(["JM: g, kg, ml, l, kom ili pak. Cena je nabavna cena po jedinici (din), decimale sa zarezom su u redu."]);
  info.addRow(["Postojeći sastojak (isti naziv) dobija novu cenu. Ništa se ne briše."]);
  const buffer = await workbook.xlsx.writeBuffer();
  return new Response(buffer as ArrayBuffer, {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": 'attachment; filename="treuplate-sastojci-sablon.xlsx"',
      "Cache-Control": "no-store",
    },
  });
}
