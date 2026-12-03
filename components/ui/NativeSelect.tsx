import type { Ref, SelectHTMLAttributes } from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils/cn";
import "./ui-kit.css";

export type NativeSelectProps = Omit<SelectHTMLAttributes<HTMLSelectElement>, "size"> & {
  ref?: Ref<HTMLSelectElement>;
  size?: "sm" | "default";
  /** Class for the wrapper (width, margins); `className` goes on the <select>. */
  containerClassName?: string;
};

/**
 * Styled native <select>, shaped after shadcn/ui `native-select`.
 * Keeps the platform picker (best on touch and with screen readers) and adds the app's field look.
 */
export function NativeSelect({ size = "default", containerClassName, className, ...rest }: NativeSelectProps) {
  return (
    <span data-slot="native-select-wrapper" data-size={size} className={cn("ui-select", containerClassName)}>
      <select data-slot="native-select" className={className} {...rest} />
      <ChevronDown className="ui-select-icon" aria-hidden="true" />
    </span>
  );
}
