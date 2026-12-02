"use client";

import { useRouter } from "next/navigation";
import { useSupportTicketUpdates } from "./useSupportTicketUpdates";

export function StaffTicketUpdates() {
  const router = useRouter();
  useSupportTicketUpdates("staff", () => router.refresh());
  return null;
}
