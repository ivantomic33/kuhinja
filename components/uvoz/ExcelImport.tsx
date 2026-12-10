"use client";

import { useState } from "react";
import { ExcelIngredientImport } from "@/components/uvoz/ExcelIngredientImport";
import { ExcelRecipeImport } from "@/components/uvoz/ExcelRecipeImport";
import { ImportKindSwitch, type ImportKind } from "@/components/uvoz/ImportParts";

/** Excel tab: Sastojci | Recepti. */
export function ExcelImport({ initial = "sastojci" }: { initial?: ImportKind }) {
  const [kind, setKind] = useState<ImportKind>(initial);
  const switcher = <ImportKindSwitch value={kind} onChange={setKind} />;
  return kind === "recepti" ? <ExcelRecipeImport switcher={switcher} /> : <ExcelIngredientImport switcher={switcher} />;
}
