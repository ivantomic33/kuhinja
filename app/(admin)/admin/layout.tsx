import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./admin.css";
import "./admin-extra.css";

export const metadata: Metadata = {
  title: "Admin · TreuPlate",
  robots: { index: false, follow: false, nocache: true },
};

export const dynamic = "force-dynamic";

/** Scope wrapper for the admin styles (all admin.css selectors are under .adm-root). */
export default function AdminRootLayout({ children }: { children: ReactNode }) {
  return <div className="adm-root">{children}</div>;
}
