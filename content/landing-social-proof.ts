export type LandingTestimonial = {
  quote: string;
  attribution: string;
  approvedAt?: string;
};

// [BROJ RESTORANA u pilot fazi]
export const pilotRestaurantCount: number | null = null;

// [CITAT + ime i restoran] — dodati uz datum odobrenja za objavu.
export const landingTestimonials: readonly LandingTestimonial[] = [];

// [LOGOTIPI, ako postoje] — putanje do slika u public/ i nazivi partnera.
export const partnerLogos: readonly { src: string; name: string }[] = [];
