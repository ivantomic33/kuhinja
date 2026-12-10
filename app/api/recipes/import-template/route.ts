import { actionHttpStatus, requireApiUser, withApiErrors } from "@/lib/server/api";
import { requireWorkspaceMember } from "@/lib/workspace/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Recepti template (§9.10): header row + an instructions sheet. Chef+. */
async function handleGET() {
  const auth = await requireApiUser();
  if ("error" in auth) return Response.json(auth, { status: actionHttpStatus(auth.error) });
  const active = await requireWorkspaceMember("chef", undefined, auth);
  if ("error" in active) return Response.json(active, { status: actionHttpStatus(active.error) });

  const ExcelJS = await import("exceljs");
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet("Recepti");
  sheet.columns = [
    { header: "Recept", key: "recipe", width: 30 },
    { header: "Porcije", key: "portions", width: 10 },
    { header: "Sastojak", key: "ingredient", width: 30 },
    { header: "Količina", key: "quantity", width: 12 },
    { header: "JM", key: "unit", width: 8 },
    { header: "Prodajna cena", key: "price", width: 16 },
  ];
  sheet.getRow(1).font = { bold: true };
  const info = workbook.addWorksheet("Uputstvo");
  info.addRow(["Jedan red je jedan sastojak recepta. Redovi sa istim nazivom recepta čine jedan recept."]);
  info.addRow(["Porcije i Prodajna cena (din) dovoljno je upisati u prvom redu recepta. Količina je za ceo recept."]);
  info.addRow(["Sastojak mora već da postoji u Foodrino-u pod istim nazivom. JM: g, kg, ml, l, kom ili pak; prazno = jedinica sastojka."]);
  info.addRow(["Postojeći recept (isti naziv) se preskače. Ništa se ne briše."]);
  const buffer = await workbook.xlsx.writeBuffer();
  return new Response(buffer as ArrayBuffer, {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": 'attachment; filename="foodrino-recepti-sablon.xlsx"',
      "Cache-Control": "no-store",
    },
  });
}

export const GET = withApiErrors(handleGET);
