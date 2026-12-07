// Plain module: the server page needs this array, and a "use client" export would arrive as a client reference.
export const STOLOVI_TABS = [
  { value: "raspored", label: "Raspored" },
  { value: "meni", label: "Meni" },
  { value: "lokacija", label: "Lokacija" },
  { value: "rezervacije", label: "Rezervacije" },
] as const;
export type StoloviTab = (typeof STOLOVI_TABS)[number]["value"];
