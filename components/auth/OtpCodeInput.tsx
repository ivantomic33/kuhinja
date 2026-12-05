"use client";

import { InputOTP, InputOTPGroup, InputOTPSeparator, InputOTPSlot } from "@/components/ui/InputOTP";

/** 6-digit code (TOTP app or SMS) as 3 + 3 slots. */
export function OtpCodeInput({ id, value, onChange, onComplete, invalid }: {
  id: string;
  value: string;
  onChange: (value: string) => void;
  onComplete?: (value: string) => void;
  invalid?: boolean;
}) {
  return (
    <InputOTP id={id} maxLength={6} value={value} onChange={onChange} onComplete={onComplete} aria-invalid={invalid ? true : undefined} autoFocus>
      <InputOTPGroup>
        <InputOTPSlot index={0} />
        <InputOTPSlot index={1} />
        <InputOTPSlot index={2} />
      </InputOTPGroup>
      <InputOTPSeparator />
      <InputOTPGroup>
        <InputOTPSlot index={3} />
        <InputOTPSlot index={4} />
        <InputOTPSlot index={5} />
      </InputOTPGroup>
    </InputOTP>
  );
}
