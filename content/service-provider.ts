import { z } from "zod";

export const serviceProvider = {
  name: process.env.TREUPLATE_COMPANY_NAME?.trim(),
  pib: process.env.TREUPLATE_COMPANY_PIB?.trim(),
  registrationNumber: process.env.TREUPLATE_COMPANY_REGISTRATION_NUMBER?.trim(),
  address: process.env.TREUPLATE_COMPANY_ADDRESS?.trim(),
  email: z.string().email().safeParse(process.env.TREUPLATE_CONTACT_EMAIL?.trim()).data,
  phone: process.env.TREUPLATE_COMPANY_PHONE?.trim(),
};
