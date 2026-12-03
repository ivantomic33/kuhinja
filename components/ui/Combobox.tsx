"use client";

import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type InputHTMLAttributes,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { Check, ChevronsUpDown } from "lucide-react";
import { cn } from "@/lib/utils/cn";
import { setPopover, useFloating } from "./floating";
import "./ui-kit.css";

export type ComboboxOption = {
  value: string;
  label: string;
  /** Short trailing text, e.g. a unit or stock level. */
  hint?: ReactNode;
  disabled?: boolean;
};

export type ComboboxProps = Omit<InputHTMLAttributes<HTMLInputElement>, "value" | "defaultValue" | "onChange" | "type"> & {
  options: ComboboxOption[];
  value: string;
  onValueChange: (value: string) => void;
  /** Shown in the list when nothing matches. */
  emptyText?: string;
  /** Class for the wrapper; `className` goes on the input. */
  containerClassName?: string;
};

const MAX_RENDERED = 200;

/** Lowercase and strip diacritics so "cevapi" finds "Ćevapi" and "dj" finds "đ". */
function fold(text: string): string {
  return text
    .toLocaleLowerCase("sr")
    .replace(/đ/g, "dj")
    .normalize("NFD")
    .replace(/\p{M}/gu, "");
}

/**
 * Searchable single-select, shaped after shadcn/ui `combobox`.
 * An ARIA 1.2 combobox: a text input filters a listbox rendered in a native popover.
 * Pass `name` to submit the selected value with a form (a hidden input carries it).
 */
export function Combobox({
  options,
  value,
  onValueChange,
  emptyText = "Nema rezultata",
  placeholder,
  name,
  required,
  disabled,
  id,
  className,
  containerClassName,
  onKeyDown,
  onFocus,
  onBlur,
  ...rest
}: ComboboxProps) {
  const autoId = useId();
  const inputId = id ?? `${autoId}-input`;
  const listId = `${autoId}-list`;
  const wrapRef = useRef<HTMLSpanElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);

  const selected = options.find((option) => option.value === value);
  const filtered = useMemo(() => {
    const q = fold(query.trim());
    const list = q ? options.filter((option) => fold(option.label).includes(q)) : options;
    return list.slice(0, MAX_RENDERED);
  }, [options, query]);

  useFloating(open, wrapRef, listRef, { side: "bottom", align: "start", offset: 4, matchWidth: true });

  useEffect(() => {
    setPopover(listRef.current, open);
  }, [open]);

  // Keep the highlighted option in view while arrowing through a long list.
  useEffect(() => {
    if (!open) return;
    listRef.current?.querySelector(`[data-index="${active}"]`)?.scrollIntoView({ block: "nearest" });
  }, [active, open]);

  function show() {
    if (disabled || open) return;
    const index = filtered.findIndex((option) => option.value === value);
    setActive(index >= 0 ? index : 0);
    setOpen(true);
  }

  function hide() {
    setOpen(false);
    setQuery("");
  }

  function choose(option: ComboboxOption | undefined) {
    if (!option || option.disabled) return;
    onValueChange(option.value);
    hide();
  }

  function move(step: number) {
    if (!filtered.length) return;
    let next = active;
    for (let i = 0; i < filtered.length; i += 1) {
      next = (next + step + filtered.length) % filtered.length;
      if (!filtered[next].disabled) break;
    }
    setActive(next);
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    onKeyDown?.(event);
    if (event.defaultPrevented) return;
    switch (event.key) {
      case "ArrowDown":
        event.preventDefault();
        if (!open) show();
        else move(1);
        break;
      case "ArrowUp":
        event.preventDefault();
        if (!open) show();
        else move(-1);
        break;
      case "Home":
      case "End":
        if (!open) return;
        event.preventDefault();
        setActive(event.key === "Home" ? 0 : Math.max(0, filtered.length - 1));
        break;
      case "Enter":
        if (!open) return;
        event.preventDefault();
        choose(filtered[active]);
        break;
      case "Escape":
        if (!open) return;
        event.preventDefault();
        event.stopPropagation(); // don't close the surrounding sheet/dialog
        hide();
        break;
      case "Tab":
        if (open) hide();
        break;
    }
  }

  const activeOption = open ? filtered[active] : undefined;

  return (
    <span ref={wrapRef} data-slot="combobox" className={cn("ui-combobox", containerClassName)}>
      <input
        ref={inputRef}
        id={inputId}
        type="text"
        role="combobox"
        autoComplete="off"
        spellCheck={false}
        aria-expanded={open}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={activeOption ? `${listId}-${active}` : undefined}
        disabled={disabled}
        required={required}
        placeholder={open && selected ? selected.label : placeholder}
        value={open ? query : selected?.label ?? ""}
        className={cn("ui-combobox-input", className)}
        onChange={(event) => {
          setQuery(event.target.value);
          setActive(0);
          if (!open) setOpen(true);
        }}
        onClick={show}
        onFocus={onFocus}
        onBlur={(event) => {
          onBlur?.(event);
          hide();
        }}
        onKeyDown={handleKeyDown}
        {...rest}
      />
      {name ? <input type="hidden" name={name} value={value} /> : null}
      <button
        type="button"
        tabIndex={-1}
        aria-hidden="true"
        disabled={disabled}
        className="ui-combobox-toggle"
        // Keep focus in the input so blur doesn't fight the toggle.
        onMouseDown={(event) => event.preventDefault()}
        onClick={() => {
          if (open) hide();
          else {
            inputRef.current?.focus();
            show();
          }
        }}
      >
        <ChevronsUpDown />
      </button>
      <div
        ref={listRef}
        id={listId}
        popover="manual"
        role="listbox"
        aria-labelledby={rest["aria-labelledby"]}
        aria-label={rest["aria-labelledby"] ? undefined : rest["aria-label"]}
        className="ui-pop ui-surface ui-combobox-list"
        onMouseDown={(event) => event.preventDefault()}
      >
        {filtered.length ? (
          filtered.map((option, index) => (
            <div
              key={option.value}
              id={`${listId}-${index}`}
              role="option"
              data-index={index}
              aria-selected={option.value === value}
              aria-disabled={option.disabled || undefined}
              data-highlighted={index === active}
              className="ui-combobox-option"
              onMouseMove={() => {
                if (index !== active && !option.disabled) setActive(index);
              }}
              onClick={(event) => {
                event.preventDefault(); // the list may sit inside a <label>: don't let it re-activate the input
                choose(option);
              }}
            >
              <span className="min-w-0 truncate">{option.label}</span>
              {option.value === value ? (
                <Check className="ui-combobox-check" aria-hidden="true" />
              ) : option.hint != null ? (
                <span className="ui-combobox-hint">{option.hint}</span>
              ) : null}
            </div>
          ))
        ) : (
          <div className="ui-combobox-empty">{emptyText}</div>
        )}
      </div>
    </span>
  );
}
