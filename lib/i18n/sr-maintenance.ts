/**
 * User-facing copy for admin-panel features (maintenance page, app banners).
 * Split from sr-admin.ts so app pages do not ship the whole admin dictionary.
 */
export const srMaintenance = {
  defaultTitle: "Kratko održavanje",
  defaultMessage: "Sređujemo aplikaciju. Podaci su sačuvani. Vraćamo se uskoro, hvala na strpljenju!",
  eta: (time: string, date: string) => ["Očekujemo povratak oko ", time, `, ${date}`] as const,
  retry: "Pokušaj ponovo",
  signOut: "Odjavi se",
  suspendedTitle: "Nalog je suspendovan",
  suspendedBody: "Pristup ovom nalogu je privremeno blokiran. Za pomoć piši podršci.",
} as const;

export const srBanner = {
  look: "Pogledaj",
  dismiss: "Sakrij obaveštenje",
} as const;
