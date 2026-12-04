"use client";

import React, { useEffect, useId, useMemo, useRef, useState } from "react";
import {
  AnimatePresence,
  LayoutGroup,
  MotionConfig,
  motion,
  type Transition,
  type Variants,
} from "framer-motion";
import {
  Search,
  LayoutDashboard,
  FolderKanban,
  Users,
  Settings,
  LogOut,
  Hash,
  ChevronDown,
  ChevronRight,
  Inbox,
  Calendar,
  Activity,
  CreditCard,
  Globe,
  Terminal,
  Blocks,
  PanelLeftClose,
  PanelLeftOpen,
  Command,
  Check,
  Plus,
  CornerDownLeft,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils/cn";

export type NavItemData = {
  id: string;
  title: string;
  icon: React.ElementType;
  badge?: number | string;
  shortcut?: string;
  children?: NavItemData[];
};

export type NavGroupData = {
  heading?: string;
  items: NavItemData[];
};

const mockNavGroups: NavGroupData[] = [
  {
    items: [
      { id: "search", title: "Pretraga", icon: Search, shortcut: "⌘K" },
      { id: "home", title: "Početna", icon: LayoutDashboard },
      { id: "inbox", title: "Poruke", icon: Inbox, badge: 12 },
      { id: "analytics", title: "Analitika", icon: Activity },
    ],
  },
  {
    heading: "Radni prostor",
    items: [
      {
        id: "projects",
        title: "Projekti",
        icon: FolderKanban,
        children: [
          { id: "p-active", title: "Aktivni", icon: Hash },
          { id: "p-archived", title: "Arhivirani", icon: Hash },
        ],
      },
      { id: "calendar", title: "Kalendar", icon: Calendar },
      {
        id: "team",
        title: "Tim",
        icon: Users,
        children: [
          { id: "t-design", title: "Dizajn", icon: Hash },
          { id: "t-eng", title: "Razvoj", icon: Hash },
          { id: "t-product", title: "Proizvod", icon: Hash },
        ],
      },
      {
        id: "customers",
        title: "Klijenti",
        icon: Globe,
        children: [
          { id: "c-enterprise", title: "Veliki sistemi", icon: Hash },
          { id: "c-smb", title: "Mala preduzeća", icon: Hash },
        ],
      },
      { id: "finance", title: "Finansije", icon: CreditCard },
    ],
  },
  {
    heading: "Razvoj",
    items: [
      { id: "api", title: "API ključevi", icon: Terminal },
      { id: "webhooks", title: "Webhooks", icon: Blocks },
    ],
  },
];

const mockBottomItems: NavItemData[] = [
  { id: "settings", title: "Podešavanja", icon: Settings, shortcut: "⌘," },
  { id: "logout", title: "Odjava", icon: LogOut },
];

const WORKSPACES = ["Acme Corp", "Lični prostor", "Test okruženje"];

// Match --sidebar / --sidebar-rail in globals.css; framer needs numbers to animate width.
const SIDEBAR_WIDTH = 248;
const SIDEBAR_RAIL = 76;

const spring: Transition = { type: "spring", stiffness: 420, damping: 34, mass: 0.8 };
const softSpring: Transition = { type: "spring", stiffness: 260, damping: 30 };

const listVariants: Variants = {
  hidden: {},
  show: { transition: { staggerChildren: 0.035, delayChildren: 0.05 } },
};

const itemVariants: Variants = {
  hidden: { opacity: 0, x: -10 },
  show: { opacity: 1, x: 0, transition: softSpring },
};

const fadeLabel = {
  initial: { opacity: 0, x: -6 },
  animate: { opacity: 1, x: 0, transition: { delay: 0.08, duration: 0.18 } },
  exit: { opacity: 0, x: -6, transition: { duration: 0.1 } },
};

function containsId(item: NavItemData, id: string): boolean {
  return !!item.children?.some((c) => c.id === id || containsId(c, id));
}

function WorkspaceSwitcher({
  selected,
  onSelect,
  collapsed = false,
}: {
  selected?: string;
  onSelect?: (ws: string) => void;
  collapsed?: boolean;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [internalSelected, setInternalSelected] = useState(WORKSPACES[0]);

  const current = selected || internalSelected;
  const handleSelect = onSelect || setInternalSelected;

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setIsOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isOpen]);

  return (
    <div className="relative">
      <motion.button
        type="button"
        onClick={() => setIsOpen((o) => !o)}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-label={collapsed ? `Radni prostor: ${current}` : undefined}
        whileTap={{ scale: 0.98 }}
        className={cn(
          "group flex w-full items-center gap-3 rounded-[10px] border border-transparent p-2 text-left transition-colors",
          "hover:border-border hover:bg-surface-2",
          isOpen && "border-border bg-surface-2",
        )}
      >
        <span className="relative grid h-9 w-9 shrink-0 place-items-center overflow-hidden rounded-[8px] bg-gradient-to-br from-accent-hover via-accent to-accent-pressed text-[13px] font-semibold text-accent-ink shadow-[0_6px_20px_-6px_var(--accent)]">
          <AnimatePresence mode="wait" initial={false}>
            <motion.span
              key={current}
              initial={{ y: 14, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: -14, opacity: 0 }}
              transition={spring}
            >
              {current.charAt(0)}
            </motion.span>
          </AnimatePresence>
          <span className="pointer-events-none absolute inset-0 bg-gradient-to-b from-white/25 to-transparent" />
        </span>

        <AnimatePresence initial={false}>
          {!collapsed && (
            <motion.span {...fadeLabel} className="flex min-w-0 flex-1 items-center justify-between gap-2">
              <span className="flex min-w-0 flex-col">
                <span className="truncate text-ui-sm font-semibold leading-tight text-text">{current}</span>
                <span className="mt-1 flex items-center gap-1 text-ui-xs leading-none text-text-3">
                  <span className="relative flex h-1.5 w-1.5">
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-success opacity-60" />
                    <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-success" />
                  </span>
                  Pro plan
                </span>
              </span>
              <motion.span animate={{ rotate: isOpen ? 180 : 0 }} transition={spring} className="shrink-0">
                <ChevronDown className="h-4 w-4 text-text-3 transition-colors group-hover:text-text" strokeWidth={1.75} />
              </motion.span>
            </motion.span>
          )}
        </AnimatePresence>
      </motion.button>

      <AnimatePresence>
        {isOpen && (
          <>
            <div className="fixed inset-0 z-40" onClick={() => setIsOpen(false)} />
            <motion.div
              role="listbox"
              aria-label="Radni prostori"
              initial={{ opacity: 0, y: -6, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -4, scale: 0.98, transition: { duration: 0.12 } }}
              transition={spring}
              style={{ transformOrigin: "top left" }}
              className={cn(
                "absolute top-full z-50 mt-2 flex flex-col gap-1 rounded-[14px] border border-border bg-surface/95 p-1 shadow-menu backdrop-blur-xl",
                collapsed ? "left-0 w-56" : "inset-x-0",
              )}
            >
              <span className="px-2 pt-2 pb-1 text-ui-xs font-medium tracking-wide text-text-3">Radni prostori</span>
              <motion.div variants={listVariants} initial="hidden" animate="show" className="flex flex-col gap-1">
                {WORKSPACES.map((ws) => {
                  const active = current === ws;
                  return (
                    <motion.button
                      key={ws}
                      type="button"
                      role="option"
                      aria-selected={active}
                      variants={itemVariants}
                      onClick={() => {
                        handleSelect(ws);
                        setIsOpen(false);
                      }}
                      className={cn(
                        "flex items-center gap-2 rounded-[8px] px-2 py-2 text-left text-ui-sm transition-colors",
                        active ? "bg-accent/10 text-text" : "text-text-2 hover:bg-surface-2 hover:text-text",
                      )}
                    >
                      <span
                        className={cn(
                          "grid h-6 w-6 place-items-center rounded-[6px] text-ui-xs font-semibold",
                          active ? "bg-accent text-accent-ink" : "bg-surface-3 text-text-2",
                        )}
                      >
                        {ws.charAt(0)}
                      </span>
                      <span className="flex-1 truncate">{ws}</span>
                      {active && (
                        <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} transition={spring}>
                          <Check className="h-4 w-4 text-accent" strokeWidth={2} />
                        </motion.span>
                      )}
                    </motion.button>
                  );
                })}
              </motion.div>
              <div className="mx-2 my-1 h-px bg-border" />
              <button
                type="button"
                className="flex items-center gap-2 rounded-[8px] px-2 py-2 text-left text-ui-sm text-text-2 transition-colors hover:bg-surface-2 hover:text-text"
              >
                <span className="grid h-6 w-6 place-items-center rounded-[6px] border border-dashed border-border-strong">
                  <Plus className="h-3 w-3" strokeWidth={2} />
                </span>
                Novi radni prostor
              </button>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  );
}

function NavItem({
  item,
  activeId,
  onSelect,
  level = 0,
  collapsed = false,
}: {
  item: NavItemData;
  activeId: string;
  onSelect: (id: string) => void;
  level?: number;
  collapsed?: boolean;
}) {
  const isActive = activeId === item.id;
  const hasChildren = !!item.children?.length;
  const childActive = hasChildren && containsId(item, activeId);
  const [isOpen, setIsOpen] = useState(childActive);
  const isDanger = item.id === "logout";
  const showChildren = hasChildren && isOpen && !collapsed;

  const handleClick = () => {
    // In the icon rail there is no room for a submenu, so jump to the first child.
    if (hasChildren && collapsed) return onSelect(item.children![0].id);
    if (hasChildren) return setIsOpen((o) => !o);
    onSelect(item.id);
  };

  return (
    <motion.div variants={level === 0 ? itemVariants : undefined} className="flex w-full flex-col">
      <motion.button
        type="button"
        onClick={handleClick}
        whileTap={{ scale: 0.97 }}
        aria-current={isActive ? "page" : undefined}
        aria-expanded={hasChildren && !collapsed ? isOpen : undefined}
        aria-label={collapsed ? item.title : undefined}
        title={collapsed ? item.title : undefined}
        className={cn(
          "group relative flex h-9 w-full items-center gap-3 rounded-[8px] text-left text-ui-sm transition-colors",
          collapsed ? "justify-center px-0" : "pr-2",
          isActive
            ? "font-medium text-text"
            : isDanger
              ? "text-text-2 hover:text-danger-text"
              : childActive
                ? "text-text"
                : "text-text-2 hover:text-text",
        )}
        style={collapsed ? undefined : { paddingLeft: level * 14 + 10 }}
      >
        {/* hover wash, behind the sliding active pill */}
        <span
          className={cn(
            "absolute inset-0 rounded-[8px] opacity-0 transition-opacity duration-200 group-hover:opacity-100",
            isDanger ? "bg-danger/10" : "bg-surface-2/70",
          )}
        />
        {isActive && (
          <motion.span
            layoutId="sidebar-active-pill"
            transition={spring}
            className="absolute inset-0 rounded-[8px] border border-border bg-gradient-to-r from-accent/15 via-surface-2 to-surface-2 shadow-[inset_0_1px_0_rgba(255,255,255,0.04)]"
          >
            <span className="absolute top-1/2 left-0 h-4 w-[3px] -translate-y-1/2 rounded-r-full bg-accent shadow-[0_0_12px_var(--accent)]" />
          </motion.span>
        )}

        <span className="relative">
          <item.icon
            className={cn(
              "h-4 w-4 shrink-0 transition-all duration-200 group-hover:scale-110",
              isActive ? "text-accent" : isDanger ? "group-hover:text-danger-text" : "text-text-3 group-hover:text-text",
            )}
            strokeWidth={isActive ? 2 : 1.75}
          />
          {collapsed && item.badge != null && (
            <span className="absolute -top-1 -right-1 h-2 w-2 rounded-full bg-accent ring-2 ring-sidebar-bg" />
          )}
        </span>

        <AnimatePresence initial={false}>
          {!collapsed && (
            <motion.span {...fadeLabel} className="relative flex min-w-0 flex-1 items-center justify-between gap-2">
              <span className="truncate">{item.title}</span>
              <span className="flex items-center gap-2">
                {item.shortcut && (
                  <kbd className="inline-flex h-5 translate-x-1 items-center rounded-[5px] border border-border bg-background/60 px-1.5 font-mono text-[10px] text-text-3 opacity-0 transition-all duration-200 group-hover:translate-x-0 group-hover:opacity-100">
                    {item.shortcut}
                  </kbd>
                )}
                {item.badge != null && (
                  <motion.span
                    initial={{ scale: 0 }}
                    animate={{ scale: 1 }}
                    transition={{ ...spring, delay: 0.3 }}
                    className="relative flex h-5 min-w-5 items-center justify-center rounded-full bg-accent px-1.5 text-[10px] font-semibold tabular-nums text-accent-ink"
                  >
                    <span className="absolute inset-0 animate-ping rounded-full bg-accent opacity-25" />
                    <span className="relative">{item.badge}</span>
                  </motion.span>
                )}
                {hasChildren && (
                  <motion.span animate={{ rotate: isOpen ? 90 : 0 }} transition={spring}>
                    <ChevronRight className="h-3.5 w-3.5 text-text-3" strokeWidth={2} />
                  </motion.span>
                )}
              </span>
            </motion.span>
          )}
        </AnimatePresence>
      </motion.button>

      <AnimatePresence initial={false}>
        {showChildren && (
          <motion.div
            key="children"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ height: softSpring, opacity: { duration: 0.18 } }}
            className="relative overflow-hidden"
          >
            <motion.span
              initial={{ scaleY: 0 }}
              animate={{ scaleY: 1 }}
              transition={{ duration: 0.35, ease: "easeOut" }}
              className="absolute top-1 bottom-1 w-px origin-top bg-gradient-to-b from-border-strong to-transparent"
              style={{ left: level * 14 + 17.5 }}
            />
            <motion.div variants={listVariants} initial="hidden" animate="show" className="flex flex-col gap-1 pt-1">
              {item.children!.map((child) => (
                <motion.div key={child.id} variants={itemVariants}>
                  <NavItem item={child} activeId={activeId} onSelect={onSelect} level={level + 1} />
                </motion.div>
              ))}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}

export function SidebarNav({
  className = "",
  activeId,
  onSelect,
  activeWorkspace,
  onWorkspaceSelect,
  collapsed = false,
}: {
  className?: string;
  activeId?: string;
  onSelect?: (id: string) => void;
  activeWorkspace?: string;
  onWorkspaceSelect?: (ws: string) => void;
  collapsed?: boolean;
}) {
  const [internalId, setInternalId] = useState("home");
  const currentId = activeId !== undefined ? activeId : internalId;
  const handleSelect = onSelect || setInternalId;
  const groupId = useId();

  return (
    <MotionConfig reducedMotion="user">
      <LayoutGroup id={groupId}>
        <motion.nav
          aria-label="Glavna navigacija"
          initial={false}
          animate={{ width: collapsed ? SIDEBAR_RAIL : SIDEBAR_WIDTH }}
          transition={softSpring}
          className={cn(
            "relative flex h-full shrink-0 flex-col overflow-x-hidden border-r border-border bg-sidebar-bg p-3 font-sans",
            className,
          )}
        >
          {/* faint accent glow at the top edge */}
          <div className="pointer-events-none absolute inset-x-0 top-0 h-32 bg-gradient-to-b from-accent/[0.06] to-transparent" />

          <div className="relative">
            <WorkspaceSwitcher selected={activeWorkspace} onSelect={onWorkspaceSelect} collapsed={collapsed} />
          </div>

          <motion.div
            variants={listVariants}
            initial="hidden"
            animate="show"
            className="relative mt-4 flex flex-1 flex-col gap-4 overflow-y-auto [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          >
            {mockNavGroups.map((group, idx) => (
              <div key={idx} className="flex flex-col gap-1">
                {group.heading && (
                  <div className="relative mb-1 flex h-4 items-center px-2">
                    <AnimatePresence initial={false} mode="wait">
                      {collapsed ? (
                        <motion.span
                          key="line"
                          initial={{ scaleX: 0 }}
                          animate={{ scaleX: 1 }}
                          exit={{ scaleX: 0 }}
                          className="mx-auto h-px w-6 bg-border-strong"
                        />
                      ) : (
                        <motion.span
                          key="text"
                          {...fadeLabel}
                          className="text-[11px] font-semibold tracking-[0.08em] text-text-3 uppercase"
                        >
                          {group.heading}
                        </motion.span>
                      )}
                    </AnimatePresence>
                  </div>
                )}
                {group.items.map((item) => (
                  <NavItem
                    key={item.id}
                    item={item}
                    activeId={currentId}
                    onSelect={handleSelect}
                    collapsed={collapsed}
                  />
                ))}
              </div>
            ))}
          </motion.div>

          <motion.div
            variants={listVariants}
            initial="hidden"
            animate="show"
            className="relative mt-4 flex flex-col gap-1 border-t border-border pt-4"
          >
            {mockBottomItems.map((item) => (
              <NavItem key={item.id} item={item} activeId={currentId} onSelect={handleSelect} collapsed={collapsed} />
            ))}
          </motion.div>
        </motion.nav>
      </LayoutGroup>
    </MotionConfig>
  );
}

const allItems = [...mockNavGroups.flatMap((g) => g.items), ...mockBottomItems];
const flattenItems = (items: NavItemData[]): NavItemData[] =>
  items.reduce((acc, item) => {
    acc.push(item);
    if (item.children) acc.push(...flattenItems(item.children));
    return acc;
  }, [] as NavItemData[]);
const flatMockData = flattenItems(allItems);
// Things the command palette can jump to: leaf pages only.
const searchable = flatMockData.filter((i) => !i.children && i.id !== "search" && i.id !== "logout");

function CommandPalette({ onClose, onPick }: { onClose: () => void; onPick: (id: string) => void }) {
  const [query, setQuery] = useState("");
  const [cursor, setCursor] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? searchable.filter((i) => i.title.toLowerCase().includes(q)) : searchable;
  }, [query]);

  useEffect(() => inputRef.current?.focus(), []);

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") onClose();
    else if (e.key === "ArrowDown") {
      e.preventDefault();
      setCursor((c) => Math.min(c + 1, results.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setCursor((c) => Math.max(c - 1, 0));
    } else if (e.key === "Enter" && results[cursor]) onPick(results[cursor].id);
  };

  return (
    <motion.div
      className="absolute inset-0 z-50 flex items-start justify-center bg-[var(--overlay)] px-4 pt-24 backdrop-blur-sm"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0, transition: { duration: 0.15 } }}
      onClick={onClose}
    >
      <motion.div
        role="dialog"
        aria-modal="true"
        aria-label="Pretraga"
        initial={{ opacity: 0, y: -12, scale: 0.96 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: -8, scale: 0.97, transition: { duration: 0.12 } }}
        transition={spring}
        onClick={(e) => e.stopPropagation()}
        onKeyDown={onKeyDown}
        className="relative w-full max-w-xl overflow-hidden rounded-[20px] border border-border bg-surface shadow-modal"
      >
        <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-accent/60 to-transparent" />
        <div className="flex items-center gap-3 border-b border-border px-4 transition-colors focus-within:border-accent/60">
          <Search className="h-4 w-4 shrink-0 text-text-3" strokeWidth={1.75} />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setCursor(0);
            }}
            aria-label="Pretraži stranice"
            className="flex-1 bg-transparent py-4 text-ui-base text-text outline-none placeholder:text-text-3 focus-visible:outline-none!"
            placeholder="Pretraži stranice, projekte ili akcije…"
          />
          <kbd className="hidden h-5 items-center rounded-[5px] border border-border bg-surface-2 px-1.5 font-mono text-[10px] text-text-3 sm:inline-flex">
            ESC
          </kbd>
          <button
            type="button"
            onClick={onClose}
            aria-label="Zatvori"
            className="rounded-[6px] p-1 text-text-3 transition-colors hover:bg-surface-2 hover:text-text"
          >
            <X className="h-4 w-4" strokeWidth={1.75} />
          </button>
        </div>

        <div className="max-h-80 overflow-y-auto p-2">
          {results.length === 0 ? (
            <motion.div
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              className="flex flex-col items-center justify-center py-10"
            >
              <Command className="mb-2 h-6 w-6 text-text-3/50" strokeWidth={1.5} />
              <p className="text-ui-sm text-text-2">Nema rezultata za „{query}“</p>
            </motion.div>
          ) : (
            <LayoutGroup id="palette">
              <motion.ul variants={listVariants} initial="hidden" animate="show" className="flex flex-col gap-1">
                {results.map((r, i) => (
                  <motion.li key={r.id} variants={itemVariants} layout="position">
                    <button
                      type="button"
                      onMouseEnter={() => setCursor(i)}
                      onClick={() => onPick(r.id)}
                      className={cn(
                        "relative flex w-full items-center gap-3 rounded-[10px] px-3 py-2 text-left text-ui-sm transition-colors",
                        i === cursor ? "text-text" : "text-text-2",
                      )}
                    >
                      {i === cursor && (
                        <motion.span
                          layoutId="palette-cursor"
                          transition={spring}
                          className="absolute inset-0 rounded-[10px] bg-surface-2"
                        />
                      )}
                      <span
                        className={cn(
                          "relative grid h-7 w-7 place-items-center rounded-[8px] border border-border transition-colors",
                          i === cursor ? "bg-accent/15 text-accent" : "bg-surface-2 text-text-3",
                        )}
                      >
                        <r.icon className="h-3.5 w-3.5" strokeWidth={1.75} />
                      </span>
                      <span className="relative flex-1">{r.title}</span>
                      {i === cursor && (
                        <motion.span
                          initial={{ opacity: 0, x: -4 }}
                          animate={{ opacity: 1, x: 0 }}
                          className="relative text-text-3"
                        >
                          <CornerDownLeft className="h-3.5 w-3.5" strokeWidth={1.75} />
                        </motion.span>
                      )}
                    </button>
                  </motion.li>
                ))}
              </motion.ul>
            </LayoutGroup>
          )}
        </div>

        <div className="flex items-center gap-4 border-t border-border px-4 py-2 text-ui-xs text-text-3">
          <span className="flex items-center gap-1">
            <kbd className="rounded border border-border bg-surface-2 px-1 font-mono">↑↓</kbd> kretanje
          </span>
          <span className="flex items-center gap-1">
            <kbd className="rounded border border-border bg-surface-2 px-1 font-mono">↵</kbd> otvori
          </span>
        </div>
      </motion.div>
    </motion.div>
  );
}

export default function SidebarNavPreview() {
  const [collapsed, setCollapsed] = useState(false);
  const [activeId, setActiveId] = useState("home");
  const [activeWorkspace, setActiveWorkspace] = useState(WORKSPACES[0]);
  const [isSearchOpen, setIsSearchOpen] = useState(false);

  const activeItem = flatMockData.find((i) => i.id === activeId);
  const activeTitle = activeItem ? activeItem.title : "Početna";

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setIsSearchOpen((o) => !o);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const handleSelect = (id: string) => {
    if (id === "search") return setIsSearchOpen(true);
    setActiveId(id);
  };

  return (
    <MotionConfig reducedMotion="user">
      <div className="flex min-h-[700px] w-full flex-col items-center justify-center bg-background p-4 md:p-8">
        <motion.div
          initial={{ opacity: 0, y: 16, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
          className="relative flex h-[700px] w-full max-w-5xl overflow-hidden rounded-[20px] border border-border bg-background shadow-mockup ring-1 ring-white/5"
        >
          <SidebarNav
            collapsed={collapsed}
            activeId={activeId}
            onSelect={handleSelect}
            activeWorkspace={activeWorkspace}
            onWorkspaceSelect={setActiveWorkspace}
          />

          <div className="flex min-w-0 flex-1 flex-col">
            <header className="flex h-14 shrink-0 items-center justify-between border-b border-border bg-background/80 px-4 backdrop-blur">
              <div className="flex min-w-0 items-center gap-3">
                <motion.button
                  type="button"
                  onClick={() => setCollapsed((c) => !c)}
                  aria-label={collapsed ? "Proširi navigaciju" : "Skupi navigaciju"}
                  aria-expanded={!collapsed}
                  whileTap={{ scale: 0.9 }}
                  className="grid h-8 w-8 place-items-center rounded-[8px] text-text-2 transition-colors hover:bg-surface-2 hover:text-text"
                >
                  <AnimatePresence mode="wait" initial={false}>
                    <motion.span
                      key={collapsed ? "open" : "close"}
                      initial={{ rotate: -90, opacity: 0 }}
                      animate={{ rotate: 0, opacity: 1 }}
                      exit={{ rotate: 90, opacity: 0 }}
                      transition={{ duration: 0.15 }}
                    >
                      {collapsed ? (
                        <PanelLeftOpen className="h-[18px] w-[18px]" strokeWidth={1.75} />
                      ) : (
                        <PanelLeftClose className="h-[18px] w-[18px]" strokeWidth={1.75} />
                      )}
                    </motion.span>
                  </AnimatePresence>
                </motion.button>
                <div className="h-4 w-px bg-border" />
                <nav aria-label="Putanja" className="flex min-w-0 items-center gap-2 text-ui-sm text-text-3">
                  <span className="truncate">{activeWorkspace}</span>
                  <ChevronRight className="h-3.5 w-3.5 shrink-0" />
                  <span className="relative overflow-hidden">
                    <AnimatePresence mode="wait" initial={false}>
                      <motion.span
                        key={activeTitle}
                        initial={{ y: 12, opacity: 0 }}
                        animate={{ y: 0, opacity: 1 }}
                        exit={{ y: -12, opacity: 0 }}
                        transition={spring}
                        className="block truncate font-medium text-text"
                      >
                        {activeTitle}
                      </motion.span>
                    </AnimatePresence>
                  </span>
                </nav>
              </div>

              <div className="flex items-center gap-3">
                <motion.button
                  type="button"
                  onClick={() => setIsSearchOpen(true)}
                  whileHover={{ y: -1 }}
                  whileTap={{ scale: 0.98 }}
                  className="hidden h-8 w-64 items-center gap-2 rounded-[8px] border border-border bg-surface px-3 text-ui-sm text-text-3 transition-colors hover:border-border-strong hover:text-text-2 md:flex"
                >
                  <Search className="h-3.5 w-3.5" strokeWidth={1.75} />
                  <span className="flex-1 text-left">Pretraga…</span>
                  <kbd className="rounded-[4px] border border-border bg-surface-2 px-1.5 font-mono text-[10px]">⌘K</kbd>
                </motion.button>
                <div className="grid h-8 w-8 place-items-center rounded-full bg-gradient-to-br from-surface-3 to-surface-2 text-text-2 ring-2 ring-accent/30">
                  <Users className="h-4 w-4" strokeWidth={1.75} />
                </div>
              </div>
            </header>

            <main className="flex-1 overflow-y-auto p-6 [-ms-overflow-style:none] [scrollbar-width:none] md:p-8 [&::-webkit-scrollbar]:hidden">
              <AnimatePresence mode="wait">
                <motion.div
                  key={activeId}
                  variants={listVariants}
                  initial="hidden"
                  animate="show"
                  exit={{ opacity: 0, y: -8, transition: { duration: 0.15 } }}
                >
                  <motion.h1 variants={itemVariants} className="mb-1 text-ui-2xl font-semibold tracking-tight text-text">
                    {activeTitle}
                  </motion.h1>
                  <motion.p variants={itemVariants} className="mb-8 text-ui-sm text-text-2">
                    Pregled za {activeWorkspace}
                  </motion.p>

                  <div className="mb-6 grid grid-cols-1 gap-6 md:grid-cols-3">
                    {[0, 1, 2].map((n) => (
                      <motion.div
                        key={n}
                        variants={itemVariants}
                        whileHover={{ y: -3 }}
                        transition={softSpring}
                        className="h-32 rounded-[14px] border border-border bg-surface bg-[image:var(--card-highlight)] p-4"
                      >
                        <div className="mb-4 h-3 w-1/2 animate-pulse rounded bg-surface-3" />
                        <div className="mb-2 h-6 w-2/3 animate-pulse rounded bg-surface-2" />
                        <div className="h-2 w-1/3 animate-pulse rounded bg-accent/20" />
                      </motion.div>
                    ))}
                  </div>

                  <motion.div
                    variants={itemVariants}
                    className="rounded-[14px] border border-border bg-surface bg-[image:var(--card-highlight)] p-6"
                  >
                    <div className="mb-6 h-4 w-1/3 animate-pulse rounded bg-surface-3" />
                    <div className="mb-6 h-px w-full bg-border" />
                    <motion.div variants={listVariants} className="flex flex-col gap-3">
                      {[0, 1, 2, 3].map((n) => (
                        <motion.div
                          key={n}
                          variants={itemVariants}
                          className="h-12 w-full animate-pulse rounded-[10px] bg-surface-2"
                          style={{ animationDelay: `${n * 120}ms` }}
                        />
                      ))}
                    </motion.div>
                  </motion.div>
                </motion.div>
              </AnimatePresence>
            </main>
          </div>

          <AnimatePresence>
            {isSearchOpen && (
              <CommandPalette
                onClose={() => setIsSearchOpen(false)}
                onPick={(id) => {
                  setActiveId(id);
                  setIsSearchOpen(false);
                }}
              />
            )}
          </AnimatePresence>
        </motion.div>
      </div>
    </MotionConfig>
  );
}
