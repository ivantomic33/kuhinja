/**
 * HACCP critical limits and the standard plan for a small kitchen.
 * One source for the entry form, the out-of-range check and the PDF.
 */

export const HACCP_POINT_TYPES = ["hladnjak", "zamrzivac", "toplo", "termicka"] as const;
export type HaccpPointType = (typeof HACCP_POINT_TYPES)[number];

export type HaccpLimit = { min?: number; max?: number };

export type HaccpCcp = {
  type: HaccpPointType;
  label: string;
  hazard: string;
  limit: HaccpLimit;
  limitText: string;
  monitoring: string;
  corrective: string;
};

export const HACCP_PLAN: readonly HaccpCcp[] = [
  {
    type: "hladnjak",
    label: "Hladno čuvanje",
    hazard: "Rast bakterija u namirnicama koje se kvare",
    limit: { min: 0, max: 5 },
    limitText: "0 °C do +5 °C",
    monitoring: "Merenje temperature, najmanje 2× dnevno",
    corrective: "Prebaciti robu u ispravan uređaj, proveriti robu, pozvati servis",
  },
  {
    type: "zamrzivac",
    label: "Zamrzavanje",
    hazard: "Rast bakterija pri odmrzavanju",
    limit: { max: -18 },
    limitText: "−18 °C ili niže",
    monitoring: "Merenje temperature, najmanje 1× dnevno",
    corrective: "Odmrznutu robu ne zamrzavati ponovo; iskoristiti odmah ili baciti",
  },
  {
    type: "toplo",
    label: "Toplo držanje",
    hazard: "Rast bakterija u pripremljenoj hrani",
    limit: { min: 63 },
    limitText: "+63 °C ili više",
    monitoring: "Merenje temperature pri izlaganju i svaka 2 h",
    corrective: "Podgrejati na +75 °C ili baciti ako je ispod +63 °C duže od 2 h",
  },
  {
    type: "termicka",
    label: "Termička obrada",
    hazard: "Preživljavanje patogena (Salmonella, Listeria, E. coli)",
    limit: { min: 75 },
    limitText: "+75 °C u jezgru",
    monitoring: "Ubodni termometar u jezgro proizvoda",
    corrective: "Nastaviti obradu dok jezgro ne dostigne +75 °C",
  },
];

export function haccpCcp(type: HaccpPointType): HaccpCcp {
  return HACCP_PLAN.find((row) => row.type === type)!;
}

export function isOutOfRange(type: HaccpPointType, temperatureC: number): boolean {
  const { min, max } = haccpCcp(type).limit;
  return (min !== undefined && temperatureC < min) || (max !== undefined && temperatureC > max);
}

/** Areas offered as quick picks in the cleaning log; free text is allowed too. */
export const HACCP_CLEANING_AREAS = [
  "Radne površine",
  "Daske i noževi",
  "Hladnjaci",
  "Podovi",
  "Sudopere",
  "Toaleti",
] as const;
