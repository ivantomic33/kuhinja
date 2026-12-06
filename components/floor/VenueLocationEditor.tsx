"use client";

import { LocateFixed } from "lucide-react";
import { useId, useState, useTransition } from "react";
import { PrimaryButton } from "@/components/ui/PrimaryButton";
import { useToast } from "@/components/ui/Toast";
import { saveVenueLocation } from "@/lib/floor/actions";
import { ADDRESS_MAX, parseCoords, type VenueLocation } from "@/lib/floor/layout";
import fx from "./reservations.module.css";
import { VenueLocationCard } from "./VenueLocationCard";

const fmt = (n: number) => n.toFixed(6).replace(/0+$/, "").replace(/\.$/, "");

/** Owner: address and map pin shown to guests first when they open the venue in Rezervacije. */
export function VenueLocationEditor({ venueName, initial, canEdit }: { venueName: string; initial: VenueLocation | null; canEdit: boolean }) {
  const id = useId();
  const { toast } = useToast();
  const [address, setAddress] = useState(initial?.address ?? "");
  const [coords, setCoords] = useState(initial ? `${fmt(initial.lat)}, ${fmt(initial.lng)}` : "");
  const [locating, setLocating] = useState(false);
  const [saving, startSaving] = useTransition();
  const point = parseCoords(coords);

  function locate() {
    if (!navigator.geolocation) {
      toast("Pregledač ne podržava lokaciju. Upiši koordinate ručno.", "danger");
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        setCoords(`${fmt(pos.coords.latitude)}, ${fmt(pos.coords.longitude)}`);
      },
      () => {
        setLocating(false);
        toast("Lokacija nije dostupna. Dozvoli pristup lokaciji ili upiši koordinate ručno.", "danger");
      },
      { enableHighAccuracy: true, timeout: 10_000 },
    );
  }

  function save() {
    if (!address.trim()) {
      toast("Upiši adresu lokala.", "danger");
      return;
    }
    if (!point) {
      toast("Koordinate nisu ispravne. Primer: 44.8125, 20.4612", "danger");
      return;
    }
    startSaving(async () => {
      const result = await saveVenueLocation({ address: address.trim(), ...point });
      if ("error" in result) {
        toast(result.error.message, "danger");
        return;
      }
      toast("Lokacija je sačuvana i vidljiva gostima.", "success");
    });
  }

  return (
    <section className={`tb-cd fx-spot-border grid gap-4 p-4 ${fx.page}`} aria-labelledby={`${id}-title`}>
      <div>
        <h2 id={`${id}-title`} className="text-base font-semibold text-text">Lokacija lokala</h2>
        <p className="text-sm text-text-2">Gosti prvo vide mapu sa tvojim lokalom kad ga otvore u Rezervacijama.</p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="grid gap-1">
          <label htmlFor={`${id}-address`} className="text-sm font-medium text-text-2">Adresa</label>
          <input
            id={`${id}-address`}
            className="field-control"
            value={address}
            maxLength={ADDRESS_MAX}
            disabled={!canEdit}
            placeholder="npr. Knez Mihailova 12, Beograd"
            autoComplete="street-address"
            onChange={(e) => setAddress(e.target.value)}
          />
        </div>
        <div className="grid gap-1">
          <label htmlFor={`${id}-coords`} className="text-sm font-medium text-text-2">Koordinate (širina, dužina)</label>
          <div className="flex gap-2">
            <input
              id={`${id}-coords`}
              className="field-control min-w-0 flex-1"
              value={coords}
              disabled={!canEdit}
              inputMode="decimal"
              placeholder="44.8125, 20.4612"
              aria-describedby={`${id}-coords-hint`}
              aria-invalid={coords.trim() !== "" && !point}
              onChange={(e) => setCoords(e.target.value)}
            />
            {canEdit ? (
              <PrimaryButton variant="outline" loading={locating} onClick={locate} leftIcon={<LocateFixed className="size-4" aria-hidden="true" />}>
                Moja lokacija
              </PrimaryButton>
            ) : null}
          </div>
          <p id={`${id}-coords-hint`} className="text-xs text-text-3">
            U Google mapama desni klik na lokal → klikni na koordinate da ih kopiraš, pa ih nalepi ovde. Ili klikni „Moja lokacija“ dok si u lokalu.
          </p>
        </div>
      </div>
      {point ? (
        <VenueLocationCard name={venueName} location={{ address: address.trim() || "Adresa lokala", ...point }} className="aspect-[4/3] w-full sm:aspect-[21/9]" />
      ) : (
        <p className="rounded-2xl border border-dashed border-border p-6 text-center text-sm text-text-2">Unesi koordinate da vidiš pregled mape.</p>
      )}
      {canEdit ? (
        <PrimaryButton loading={saving} onClick={save} className="justify-self-start">Sačuvaj lokaciju</PrimaryButton>
      ) : (
        <p className="text-sm text-text-2">Lokaciju menja vlasnik ili menadžer.</p>
      )}
    </section>
  );
}
