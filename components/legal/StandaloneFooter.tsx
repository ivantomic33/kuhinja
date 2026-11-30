"use client";

import { usePathname } from "next/navigation";
import { classifyRoute } from "@/lib/auth/routes";
import { LEGAL_VERSIONS } from "@/lib/legal/versions";

const standalonePaths = new Set(["/checkout", "/welcome", "/~offline", "/premium/success"]);
const legalLinks = [LEGAL_VERSIONS.terms, LEGAL_VERSIONS.privacy, LEGAL_VERSIONS.refund];

export function StandaloneFooter() {
  const pathname = usePathname();
  if (!standalonePaths.has(pathname) && !pathname.startsWith("/r/") && classifyRoute(pathname) !== null) {
    return null;
  }

  return (
    <footer className="border-t py-8 text-center text-xs text-muted">
      {legalLinks.map(({ path, title }, index) => (
        <span key={path}>
          {index > 0 && " · "}
          <a href={path} className="hover:underline">{title}</a>
        </span>
      ))}
    </footer>
  );
}
