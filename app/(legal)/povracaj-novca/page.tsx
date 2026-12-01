import type { Metadata } from "next";
import { LegalDocument } from "@/components/legal/LegalDocument";
import { getRefundPolicy } from "@/lib/legal/documents";
import { LEGAL_VERSIONS } from "@/lib/legal/versions";
import { publicPageMetadata } from "@/lib/seo/metadata";

export const metadata: Metadata = publicPageMetadata(
  LEGAL_VERSIONS.refund.title,
  "Pročitaj politiku povraćaja za TreuPlate pretplate i saznaj kako da zatražiš pomoć oko naplate.",
  LEGAL_VERSIONS.refund.path,
  ["TreuPlate povraćaj novca", "povraćaj pretplate", "pomoć oko naplate"],
);

export default function RefundPolicyPage() {
  return <LegalDocument doc={getRefundPolicy()} />;
}
