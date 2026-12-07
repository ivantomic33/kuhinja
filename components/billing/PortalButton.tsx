"use client";

import { useState } from "react";
import type { ReactNode } from "react";
import { PrimaryButton, type PrimaryButtonProps } from "@/components/ui/PrimaryButton";
import { openCustomerPortal } from "@/lib/billing/invoke";
import * as sr from "@/lib/i18n/sr";

type PortalButtonProps = {
  disabled?: boolean;
  label?: string;
  variant?: PrimaryButtonProps["variant"];
  rightIcon?: ReactNode;
};

export function PortalButton({ disabled = false, label = sr.billing.management.portalDefault, variant, rightIcon }: PortalButtonProps) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | undefined>();

  async function handleClick() {
    setLoading(true);
    setError(undefined);

    const result = await openCustomerPortal();
    if ("error" in result) {
      setError(sr.billing.portalError);
      setLoading(false);
      return;
    }

    window.location.assign(result.url);
  }

  return (
    <div className="flex flex-col gap-1">
      <PrimaryButton
        type="button"
        fullWidth
        disabled={disabled}
        loading={loading}
        variant={variant}
        rightIcon={rightIcon}
        onClick={handleClick}
      >
        {label}
      </PrimaryButton>
      {error ? (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
}
