"use client";

import { useCallback, useEffect, useId, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { useRouter } from "next/navigation";
import { CornerDownLeft, GraduationCap, LifeBuoy, Search, Trash2, X, type LucideIcon } from "lucide-react";
import { useDialogFocus } from "@/components/ui/useDialogFocus";
import { appShellSr } from "@/lib/i18n/app-shell";
import { sr } from "@/lib/i18n/sr";
import { SUPPORT_PATH } from "@/lib/support/tickets";
import { TUTORIAL_PATH } from "@/lib/tutorial/paths";
import { cn } from "@/lib/utils/cn";
import { groupedNavRoutes, isCookRole, navHref, navLabel } from "./nav-routes";
import type { ShellContext } from "./shell-types";

const C = sr.ui.commandPalette;

/** Fire from anywhere (e.g. a search button) to open the palette. */
export const OPEN_COMMAND_PALETTE_EVENT = "tp:open-command-palette";

export function openCommandPalette() {
  window.dispatchEvent(new Event(OPEN_COMMAND_PALETTE_EVENT));
}

type Command = {
  id: string;
  label: string;
  group: string;
  href: string;
  icon: LucideIcon;
};

/** Accent-insensitive match: "sastoj" finds "Sastojci", "cevap" finds "Ćevapi". */
function normalize(value: string) {
  return value.toLocaleLowerCase("sr-Latn").normalize("NFD").replace(/\p{Diacritic}/gu, "").replace(/đ/g, "dj");
}

function buildCommands(shell: ShellContext): Command[] {
  const commands: Command[] = groupedNavRoutes(shell.role).flatMap(({ group, routes }) =>
    routes.map((route) => ({
      id: route.key,
      label: navLabel(route, shell.role),
      group: appShellSr.groups[group],
      href: navHref(route, shell.role),
      icon: route.icon,
    })),
  );
  if (!isCookRole(shell.role)) {
    commands.push({ id: "otpad", label: C.waste, group: C.groupMore, href: "/otpad", icon: Trash2 });
  }
  commands.push(
    { id: "podrska", label: C.support, group: C.groupMore, href: SUPPORT_PATH, icon: LifeBuoy },
    { id: "tutorijal", label: C.tutorial, group: C.groupMore, href: TUTORIAL_PATH, icon: GraduationCap },
  );
  return commands;
}

export function CommandPalette({ shell }: { shell: ShellContext }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const panelRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listId = useId();

  const close = useCallback(() => {
    setOpen(false);
    setQuery("");
    setActive(0);
  }, []);

  useDialogFocus({ open, onClose: close, panelRef, initialFocusRef: inputRef });

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && !event.altKey && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setOpen((value) => !value);
      }
    }
    function onOpen() {
      setOpen(true);
    }
    window.addEventListener("keydown", onKey);
    window.addEventListener(OPEN_COMMAND_PALETTE_EVENT, onOpen);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener(OPEN_COMMAND_PALETTE_EVENT, onOpen);
    };
  }, []);

  const commands = useMemo(() => buildCommands(shell), [shell]);

  const results = useMemo(() => {
    const q = normalize(query.trim());
    const matches = q ? commands.filter((c) => normalize(c.label).includes(q)) : commands;
    const trimmed = query.trim();
    if (!trimmed) return matches;
    const search: Command = {
      id: "search-recipes",
      label: C.searchRecipes.replace("{q}", trimmed),
      group: C.groupSearch,
      href: `/recipes?q=${encodeURIComponent(trimmed)}`,
      icon: Search,
    };
    return [...matches, search];
  }, [commands, query]);

  useEffect(() => {
    setActive(0);
  }, [query]);

  useEffect(() => {
    if (!open) return;
    const el = document.getElementById(`${listId}-${active}`);
    el?.scrollIntoView({ block: "nearest" });
  }, [active, listId, open]);

  function run(command: Command | undefined) {
    if (!command) return;
    close();
    router.push(command.href);
  }

  function onInputKey(event: ReactKeyboardEvent<HTMLInputElement>) {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActive((i) => (results.length ? (i + 1) % results.length : 0));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActive((i) => (results.length ? (i - 1 + results.length) % results.length : 0));
    } else if (event.key === "Enter") {
      event.preventDefault();
      run(results[active]);
    }
  }

  if (!open) return null;

  let lastGroup = "";

  return (
    <div className="tp-cmdk-overlay" onMouseDown={(event) => event.target === event.currentTarget && close()}>
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label={C.title}
        tabIndex={-1}
        className="tp-cmdk"
        data-motion-surface
      >
        <div className="tp-cmdk-input">
          <Search className="size-4 shrink-0 text-text-3" aria-hidden="true" />
          <input
            ref={inputRef}
            role="combobox"
            aria-expanded="true"
            aria-controls={listId}
            aria-activedescendant={results.length ? `${listId}-${active}` : undefined}
            aria-autocomplete="list"
            autoComplete="off"
            spellCheck={false}
            placeholder={C.placeholder}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={onInputKey}
          />
          <button type="button" onClick={close} aria-label={C.closeAria} className="tp-cmdk-close focus-ring">
            <X className="size-4" aria-hidden="true" />
          </button>
        </div>

        <ul id={listId} role="listbox" aria-label={C.groupPages} className="tp-cmdk-list">
          {results.length === 0 ? <li className="tp-cmdk-empty">{C.noResults}</li> : null}
          {results.map((command, index) => {
            const header = command.group !== lastGroup ? command.group : null;
            lastGroup = command.group;
            const Icon = command.icon;
            return (
              <li key={command.id} role="presentation">
                {header ? <p className="tp-cmdk-group" aria-hidden="true">{header}</p> : null}
                <div
                  id={`${listId}-${index}`}
                  role="option"
                  aria-selected={index === active}
                  className={cn("tp-cmdk-item", index === active && "is-active")}
                  onMouseMove={() => setActive(index)}
                  onClick={() => run(command)}
                >
                  <span className="tp-cmdk-icon" aria-hidden="true"><Icon className="size-4" /></span>
                  <span className="min-w-0 flex-1 truncate">{command.label}</span>
                  {index === active ? <CornerDownLeft className="size-3.5 shrink-0 text-text-3" aria-hidden="true" /> : null}
                </div>
              </li>
            );
          })}
        </ul>

        <div className="tp-cmdk-foot" aria-hidden="true">
          <span><kbd>↑</kbd><kbd>↓</kbd> {C.footerNavigate}</span>
          <span><kbd>Enter</kbd> {C.footerOpen}</span>
          <span><kbd>Esc</kbd> {C.footerClose}</span>
        </div>
      </div>
    </div>
  );
}
