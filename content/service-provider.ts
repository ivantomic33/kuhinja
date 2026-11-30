import { z } from "zod";

export const serviceProvider = {
  name: "[UNESI NAZIV FIRME]",
  pib: "[UNESI PIB]",
  registrationNumber: "[UNESI MATIČNI BROJ]",
  address: "[UNESI ADRESU]",
  email: z.string().email().safeParse(process.env.TREUPLATE_CONTACT_EMAIL?.trim()).data,
  phone: "[UNESI TELEFON, AKO POSTOJI]",
};
