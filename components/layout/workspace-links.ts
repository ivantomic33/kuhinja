import {
  Boxes,
  CalendarDays,
  ClipboardList,
  FileSpreadsheet,
  Scale,
  Truck,
  Upload,
} from "lucide-react";
import { normativiSr } from "@/lib/i18n/normativi";
import { posImportSr } from "@/lib/i18n/pos-import";
import { stockSr } from "@/lib/i18n/stock";

export const workspaceLinks = [
  { href: "/raspored", label: "Raspored", icon: CalendarDays },
  { href: "/shift", label: "Smena", icon: ClipboardList },
  { href: "/trebovanje", label: stockSr.nav, icon: Boxes },
  { href: "/purchase-orders", label: "Narudžbenice", icon: Truck },
  { href: "/scaler", label: "Skaliranje", icon: Scale },
  { href: "/uvoz", label: posImportSr.nav, icon: Upload },
  { href: "/normativi", label: normativiSr.nav, icon: FileSpreadsheet },
] as const;

export function matchesNavPath(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(`${href}/`);
}
