import Link from "next/link";
import { useId } from "react";
import * as sr from "@/lib/i18n/sr";
import { LEGAL_VERSIONS } from "@/lib/legal/versions";

type Props = {
  acceptTerms: boolean;
  marketingOptIn: boolean;
  onAcceptTerms: (accepted: boolean) => void;
  onMarketingOptIn: (accepted: boolean) => void;
  error?: string;
};

export function LegalConsentFields({
  acceptTerms, marketingOptIn, onAcceptTerms, onMarketingOptIn, error,
}: Props) {
  const termsId = useId();
  const marketingId = useId();
  const errorId = `${termsId}-error`;
  return (
    <div className="space-y-3 rounded-[var(--radius-input)] border border-border bg-surface-2/60 p-3.5 text-sm leading-snug text-text">
      <label htmlFor={termsId} className="flex items-start gap-2">
        <input
          id={termsId}
          type="checkbox"
          name="acceptTerms"
          required
          checked={acceptTerms}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? errorId : undefined}
          onChange={(event) => onAcceptTerms(event.target.checked)}
          className="focus-ring mt-0.5 size-4 shrink-0 accent-accent"
        />
        {sr.auth.acceptTerms}
      </label>
      <div className="-mt-1 flex flex-wrap gap-x-3 pl-6 text-text-2">
        {[LEGAL_VERSIONS.terms, LEGAL_VERSIONS.privacy].map(({ path, title }) => (
          <Link key={path} href={path} target="_blank" rel="noopener" className="focus-ring rounded-sm underline underline-offset-2 hover:text-accent">
            {title}
          </Link>
        ))}
      </div>
      {error ? <p id={errorId} role="alert" className="text-error">{error}</p> : null}
      <label htmlFor={marketingId} className="flex items-start gap-2">
        <input
          id={marketingId}
          type="checkbox"
          name="marketingOptIn"
          checked={marketingOptIn}
          onChange={(event) => onMarketingOptIn(event.target.checked)}
          className="focus-ring mt-0.5 size-4 shrink-0 accent-accent"
        />
        {sr.auth.marketingOptIn}
      </label>
    </div>
  );
}
