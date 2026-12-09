import type { Metadata } from "next";
import { ConfirmReservation } from "@/components/floor/ConfirmReservation";

// The token is in the URL: keep it out of search engines and Referer headers.
export const metadata: Metadata = {
  title: "Potvrdi rezervaciju",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export const dynamic = "force-dynamic";

export default async function PotvrdaPage({ searchParams }: { searchParams: Promise<{ t?: string }> }) {
  const { t } = await searchParams;
  return (
    <main className="page-gutter mx-auto flex w-full max-w-xl flex-col gap-6 pb-16 pt-10">
      <h1 className="text-balance text-[clamp(1.75rem,3vw,2.5rem)] font-semibold tracking-tight text-text">Potvrdi rezervaciju</h1>
      {t ? (
        <>
          <p className="text-text-2">Pritisni dugme da potvrdiš da je rezervacija tvoja. Tek tada je lokal dobija.</p>
          <ConfirmReservation token={t} />
        </>
      ) : (
        <p role="status" className="text-text-2">Link je istekao. Rezerviši ponovo.</p>
      )}
    </main>
  );
}
