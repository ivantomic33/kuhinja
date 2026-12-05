"use client";

import { createContext, useContext, useState, type HTMLAttributes, type InputHTMLAttributes, type ReactNode, type Ref } from "react";
import { Minus } from "lucide-react";
import { cn } from "@/lib/utils/cn";
import "./ui-kit.css";

type OTPContext = { value: string; maxLength: number; focused: boolean };
const Ctx = createContext<OTPContext>({ value: "", maxLength: 6, focused: false });

export type InputOTPProps = Omit<InputHTMLAttributes<HTMLInputElement>, "value" | "onChange" | "maxLength" | "children"> & {
  value: string;
  onChange: (value: string) => void;
  maxLength: number;
  /** Called once all slots are filled (e.g. to auto-submit). */
  onComplete?: (value: string) => void;
  /** Allowed characters; defaults to digits. */
  pattern?: string;
  ref?: Ref<HTMLInputElement>;
  containerClassName?: string;
  children: ReactNode;
};

/**
 * One-time code input, API-shaped after shadcn/ui `input-otp`:
 * `<InputOTP maxLength={6}><InputOTPGroup><InputOTPSlot index={0} />…</InputOTPGroup></InputOTP>`.
 * A single real input sits over the slots, so paste, SMS/password-manager autofill
 * (`autocomplete="one-time-code"`) and screen readers work like a normal text field.
 */
export function InputOTP({
  value,
  onChange,
  maxLength,
  onComplete,
  pattern = "[0-9]",
  className,
  containerClassName,
  disabled,
  children,
  onFocus,
  onBlur,
  ref,
  ...rest
}: InputOTPProps) {
  const [focused, setFocused] = useState(false);
  const allowed = new RegExp(`^${pattern}$`);
  return (
    <Ctx.Provider value={{ value, maxLength, focused }}>
      <div
        data-slot="input-otp"
        data-disabled={disabled || undefined}
        data-invalid={rest["aria-invalid"] === true || rest["aria-invalid"] === "true" || undefined}
        className={cn("ui-otp", containerClassName)}
      >
        {children}
        <input
          ref={ref}
          className={cn("ui-otp-input", className)}
          inputMode={pattern === "[0-9]" ? "numeric" : "text"}
          autoComplete="one-time-code"
          spellCheck={false}
          maxLength={maxLength}
          disabled={disabled}
          value={value}
          onChange={(event) => {
            const next = [...event.target.value].filter((ch) => allowed.test(ch)).join("").slice(0, maxLength);
            onChange(next);
            if (next.length === maxLength && next !== value) onComplete?.(next);
          }}
          onFocus={(event) => {
            setFocused(true);
            const el = event.currentTarget;
            el.setSelectionRange(el.value.length, el.value.length);
            onFocus?.(event);
          }}
          onBlur={(event) => {
            setFocused(false);
            onBlur?.(event);
          }}
          onSelect={(event) => {
            const el = event.currentTarget;
            if (el.selectionStart !== el.value.length) el.setSelectionRange(el.value.length, el.value.length);
          }}
          {...rest}
        />
      </div>
    </Ctx.Provider>
  );
}

export function InputOTPGroup({ className, ...rest }: HTMLAttributes<HTMLDivElement>) {
  return <div data-slot="input-otp-group" className={cn("ui-otp-group", className)} {...rest} />;
}

export function InputOTPSlot({ index, className, ...rest }: HTMLAttributes<HTMLDivElement> & { index: number }) {
  const { value, maxLength, focused } = useContext(Ctx);
  const char = value[index];
  const active = focused && index === Math.min(value.length, maxLength - 1);
  return (
    <div data-slot="input-otp-slot" data-active={active} data-filled={char !== undefined} aria-hidden="true" className={cn("ui-otp-slot", className)} {...rest}>
      {/* keyed so each newly typed digit replays the pop-in animation */}
      {char !== undefined ? <span key={char} className="ui-otp-char">{char}</span> : active ? <span className="ui-otp-caret" /> : null}
    </div>
  );
}

export function InputOTPSeparator({ className, ...rest }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div data-slot="input-otp-separator" role="separator" className={cn("ui-otp-sep", className)} {...rest}>
      <Minus aria-hidden="true" />
    </div>
  );
}
