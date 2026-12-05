"use client";

import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState, useTransition, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import {
  AppWindow,
  Armchair,
  BrickWall,
  Circle,
  CookingPot,
  DoorOpen,
  RectangleHorizontal,
  RotateCcw,
  RotateCw,
  Save,
  Sprout,
  Square,
  Store,
  Sun,
  Toilet,
  Trash2,
  Users,
  Utensils,
  Wine,
} from "lucide-react";
import { SpotlightGroup } from "@/components/marketing/SpotlightGroup";
import { PrimaryButton } from "@/components/ui/PrimaryButton";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { useToast } from "@/components/ui/Toast";
import { WorkspaceHero, workspaceFx as fx } from "@/components/ui/WorkspaceHero";
import { saveFloorLayout } from "@/lib/floor/actions";
import {
  FLOOR_ITEMS,
  FLOOR_ITEM_KINDS,
  FLOOR_SEATS,
  GRID,
  HALL_MAX,
  HALL_MIN,
  ITEM_SIZE_MIN,
  MAX_ITEMS,
  MAX_TABLES,
  TABLE_NAME_MAX,
  chairPositions,
  clampToHall,
  duplicateTableName,
  nextTableName,
  normalizeRotation,
  tableSize,
  type FloorItem,
  type FloorItemKind,
  type FloorRoom,
  type FloorSeats,
  type FloorShape,
  type FloorTable,
  type FloorZone,
  type HallSize,
} from "@/lib/floor/layout";
import { cn } from "@/lib/utils/cn";
import floorFx from "./floor-fx.module.css";

// three.js only loads on this page, client-side (WebGL has no SSR).
const FloorPlan3D = dynamic(() => import("./FloorPlan3D"), {
  ssr: false,
  loading: () => <div className="aspect-[16/10] w-full animate-pulse rounded-xl bg-surface-2" aria-hidden="true" />,
});

const CARD = "tb-cd fx-spot-border";
type FloorView = "3d" | "2d";
const VIEW_OPTIONS: { value: FloorView; label: string }[] = [
  { value: "3d", label: "3D" },
  { value: "2d", label: "2D" },
];
const fieldLabel = "text-sm font-medium text-text-2";

const SHAPE_LABEL: Record<FloorShape, string> = { round: "Okrugli", square: "Kvadratni", rect: "Pravougaoni" };
const SHAPE_ICON: Record<FloorShape, ReactNode> = { round: <Circle />, square: <Square />, rect: <RectangleHorizontal /> };
const SHAPE_OPTIONS = (Object.keys(SHAPE_LABEL) as FloorShape[]).map((value) => ({ value, label: SHAPE_LABEL[value] }));
const SEAT_OPTIONS = FLOOR_SEATS.map((n) => ({ value: String(n) as `${FloorSeats}`, label: String(n) }));
const ZONE_OPTIONS: { value: FloorZone; label: string }[] = [
  { value: "sala", label: "Sala" },
  { value: "terasa", label: "Terasa" },
];

const ITEM_ICON: Record<FloorItemKind, ReactNode> = {
  wall: <BrickWall />,
  door: <DoorOpen />,
  window: <AppWindow />,
  bar: <Wine />,
  counter: <Store />,
  kitchen: <CookingPot />,
  wc: <Toilet />,
  terrace: <Sun />,
  plant: <Sprout />,
};
/** 2D fill per element; floor areas are drawn faint and dashed under everything else. */
const ITEM_FILL: Record<FloorItemKind, string> = {
  wall: "var(--text-2)",
  door: "#8b5a2b",
  window: "#7cc4e8",
  bar: "#5a4030",
  counter: "var(--surface-3)",
  kitchen: "#7d8288",
  wc: "#6f8a99",
  terrace: "#6b7d4f",
  plant: "#3f7a3a",
};
const AREA_KINDS = new Set<FloorItemKind>(["kitchen", "wc", "terrace"]);
const THIN_KINDS = new Set<FloorItemKind>(["wall", "door", "window"]);
const LABELLED_KINDS = new Set<FloorItemKind>(["bar", "counter", "kitchen", "wc", "terrace"]);

const metres = (cm: number) => (cm / 100).toLocaleString("sr-Latn");

export function FloorHero() {
  return (
    <WorkspaceHero
      id="floor-title"
      title="Rezervacije"
      lead="Raspored stolova, meni za goste i rezervacije"
      icon={<Armchair />}
      orbit={[<Utensils key="u" />, <Users key="g" />, <Square key="s" />]}
    />
  );
}

export function FloorShell({ children }: { children: ReactNode }) {
  return <SpotlightGroup className={cn("ws-page", fx.page)}>{children}</SpotlightGroup>;
}

type Draft = FloorTable & { key: string };
type ItemDraft = FloorItem & { key: string };
type Piece = { key: string; x: number; y: number; rotation: number };

let keySeq = 0;
const withKey = (table: FloorTable): Draft => ({ ...table, key: table.id ?? `new-${++keySeq}` });
const withItemKey = (item: FloorItem): ItemDraft => ({ ...item, key: `item-${++keySeq}` });
const isItemKey = (key: string) => key.startsWith("item-");
const strip = (draft: Draft): FloorTable => ({ id: draft.id, name: draft.name, shape: draft.shape, seats: draft.seats, x: draft.x, y: draft.y, rotation: draft.rotation, zone: draft.zone });
const stripItem = ({ kind, x, y, w, h, rotation }: ItemDraft): FloorItem => ({ kind, x, y, w, h, rotation });

/** Free spot near the hall centre so new pieces do not stack on each other. */
function freeSpot(pieces: readonly { x: number; y: number }[], hall: HallSize): { x: number; y: number } {
  for (let ring = 0; ring < 12; ring += 1) {
    for (let step = 0; step <= ring * 4; step += 1) {
      const angle = ring === 0 ? 0 : (2 * Math.PI * step) / (ring * 4);
      const spot = clampToHall(hall.width / 2 + Math.cos(angle) * ring * 120, hall.height / 2 + Math.sin(angle) * ring * 120, hall);
      if (pieces.every((t) => Math.hypot(t.x - spot.x, t.y - spot.y) >= 160)) return spot;
    }
  }
  return clampToHall(hall.width / 2, hall.height / 2, hall);
}

/** Size in metres, stored in cm; commits on blur or Enter so typing "1" on the way to "12" does not clamp. */
function MetreInput({ id, value, min, max, onCommit }: { id: string; value: number; min: number; max: number; onCommit: (cm: number) => void }) {
  function commit(input: HTMLInputElement) {
    const n = Number(input.value.replace(",", "."));
    const cm = Number.isFinite(n) && input.value.trim() !== "" ? Math.min(max, Math.max(min, Math.round(n * 100))) : value;
    input.value = String(cm / 100);
    if (cm !== value) onCommit(cm);
  }
  return (
    <input
      key={value}
      id={id}
      className="field-control"
      inputMode="decimal"
      defaultValue={String(value / 100)}
      onBlur={(event) => commit(event.currentTarget)}
      onKeyDown={(event) => { if (event.key === "Enter") commit(event.currentTarget); }}
    />
  );
}

function ItemShape({ item, selected }: { item: ItemDraft; selected: boolean }) {
  const stroke = selected ? "var(--accent)" : AREA_KINDS.has(item.kind) ? ITEM_FILL[item.kind] : "var(--border-strong)";
  const strokeWidth = selected ? 5 : 2;
  return (
    <>
      {item.kind === "plant" ? (
        <circle r={Math.min(item.w, item.h) / 2} fill={ITEM_FILL.plant} stroke={stroke} strokeWidth={strokeWidth} />
      ) : (
        <rect
          x={-item.w / 2}
          y={-item.h / 2}
          width={item.w}
          height={item.h}
          rx={THIN_KINDS.has(item.kind) ? 2 : 6}
          fill={ITEM_FILL[item.kind]}
          fillOpacity={AREA_KINDS.has(item.kind) ? 0.28 : 1}
          stroke={stroke}
          strokeWidth={strokeWidth}
          strokeDasharray={AREA_KINDS.has(item.kind) && !selected ? "12 8" : undefined}
        />
      )}
      {LABELLED_KINDS.has(item.kind) ? (
        <text transform={`rotate(${-item.rotation})`} textAnchor="middle" dominantBaseline="central" fontSize={18} fontWeight={600} fill={item.kind === "bar" ? "#fff" : "var(--text-primary)"} pointerEvents="none">
          {FLOOR_ITEMS[item.kind].label}
        </text>
      ) : null}
    </>
  );
}

export function FloorPlanEditor({ initialTables, initialRoom, canEdit }: { initialTables: FloorTable[]; initialRoom: FloorRoom; canEdit: boolean }) {
  const router = useRouter();
  const { toast } = useToast();
  const id = useId();
  const svgRef = useRef<SVGSVGElement>(null);
  const drag = useRef<{ key: string; dx: number; dy: number } | null>(null);
  const [hall, setHall] = useState<HallSize>({ width: initialRoom.width, height: initialRoom.height });
  const [items, setItems] = useState<ItemDraft[]>(() => initialRoom.items.map(withItemKey));
  const [tables, setTables] = useState<Draft[]>(() => initialTables.map(withKey));
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);
  const [saving, startSaving] = useTransition();
  const [view, setView] = useState<FloorView>("3d");
  // Staggered intro on first mount only; tables added later pop in at once.
  const [intro, setIntro] = useState(true);
  useEffect(() => {
    const timer = window.setTimeout(() => setIntro(false), 2000);
    return () => window.clearTimeout(timer);
  }, []);

  const selected = tables.find((t) => t.key === selectedKey) ?? null;
  const selectedItem = items.find((i) => i.key === selectedKey) ?? null;
  const totalSeats = tables.reduce((sum, t) => sum + t.seats, 0);
  // Floor areas first so walls, counters and tables draw on top.
  const orderedItems = [...items].sort((a, b) => Number(AREA_KINDS.has(b.kind)) - Number(AREA_KINDS.has(a.kind)));

  // Unsaved layout is lost on reload or tab close.
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  function update(key: string, patch: Partial<FloorTable>) {
    setTables((all) => all.map((t) => (t.key === key ? { ...t, ...patch } : t)));
    setDirty(true);
  }

  function updateItem(key: string, patch: Partial<FloorItem>) {
    setItems((all) => all.map((i) => (i.key === key ? { ...i, ...patch } : i)));
    setDirty(true);
  }

  const findPiece = (key: string): Piece | undefined => tables.find((t) => t.key === key) ?? items.find((i) => i.key === key);

  function move(key: string, at: { x: number; y: number }) {
    if (isItemKey(key)) updateItem(key, at);
    else update(key, at);
  }

  function addTable(shape: FloorShape) {
    if (tables.length >= MAX_TABLES) {
      toast(`Najviše ${MAX_TABLES} stolova.`, "danger");
      return;
    }
    const table = withKey({ id: null, name: nextTableName(tables), shape, seats: 4, rotation: 0, zone: "sala", ...freeSpot([...tables, ...items], hall) });
    setTables((all) => [...all, table]);
    setSelectedKey(table.key);
    setDirty(true);
  }

  function addItem(kind: FloorItemKind) {
    if (items.length >= MAX_ITEMS) {
      toast(`Najviše ${MAX_ITEMS} elemenata.`, "danger");
      return;
    }
    const size = FLOOR_ITEMS[kind];
    const item = withItemKey({
      kind,
      w: Math.min(size.w, hall.width),
      h: Math.min(size.h, hall.height),
      rotation: 0,
      ...freeSpot([...tables, ...items], hall),
    });
    setItems((all) => [...all, item]);
    setSelectedKey(item.key);
    setDirty(true);
  }

  function remove(key: string) {
    setTables((all) => all.filter((t) => t.key !== key));
    setItems((all) => all.filter((i) => i.key !== key));
    setSelectedKey(null);
    setDirty(true);
  }

  function rotate(key: string, by: number) {
    const piece = findPiece(key);
    if (!piece) return;
    const rotation = normalizeRotation(piece.rotation + by);
    if (isItemKey(key)) updateItem(key, { rotation });
    else update(key, { rotation });
  }

  /** New hall size; anything now outside is pulled back in. */
  function resizeHall(next: HallSize) {
    setHall(next);
    setTables((all) => all.map((t) => ({ ...t, ...clampToHall(t.x, t.y, next) })));
    setItems((all) => all.map((i) => ({ ...i, ...clampToHall(i.x, i.y, next) })));
    setDirty(true);
  }

  function toHall(event: PointerEvent): { x: number; y: number } {
    const ctm = svgRef.current?.getScreenCTM();
    if (!ctm) return { x: 0, y: 0 };
    const p = new DOMPoint(event.clientX, event.clientY).matrixTransform(ctm.inverse());
    return { x: p.x, y: p.y };
  }

  function onPiecePointerDown(event: PointerEvent<SVGGElement>, piece: Piece) {
    event.stopPropagation();
    setSelectedKey(piece.key);
    if (!canEdit) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    const p = toHall(event);
    drag.current = { key: piece.key, dx: piece.x - p.x, dy: piece.y - p.y };
  }

  function onPointerMove(event: PointerEvent<SVGSVGElement>) {
    const current = drag.current;
    if (!current) return;
    const p = toHall(event);
    const next = clampToHall(p.x + current.dx, p.y + current.dy, hall);
    const piece = findPiece(current.key);
    if (piece && (piece.x !== next.x || piece.y !== next.y)) move(current.key, next);
  }

  function onPieceKeyDown(event: KeyboardEvent<SVGGElement>, piece: Piece) {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      setSelectedKey(piece.key);
      return;
    }
    if (!canEdit) return;
    const step = event.shiftKey ? GRID * 5 : GRID;
    const moves: Record<string, [number, number]> = {
      ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step],
    };
    const delta = moves[event.key];
    if (delta) {
      event.preventDefault();
      setSelectedKey(piece.key);
      move(piece.key, clampToHall(piece.x + delta[0], piece.y + delta[1], hall));
    } else if (event.key === "Delete" || event.key === "Backspace") {
      event.preventDefault();
      remove(piece.key);
    } else if (event.key === "r" || event.key === "R") {
      rotate(piece.key, event.shiftKey ? -45 : 45);
    }
  }

  function save() {
    const duplicate = duplicateTableName(tables);
    if (duplicate) {
      toast(`Naziv "${duplicate}" se ponavlja.`, "danger");
      return;
    }
    if (tables.some((t) => !t.name.trim())) {
      toast("Svaki sto mora imati naziv.", "danger");
      return;
    }
    startSaving(async () => {
      const result = await saveFloorLayout({
        room: { ...hall, items: items.map(stripItem) },
        tables: tables.map((t) => ({ ...strip(t), name: t.name.trim() })),
      });
      if ("error" in result) {
        toast(result.error.message, "danger");
        if (result.error.code === "UPGRADE_REQUIRED") router.refresh();
        return;
      }
      // Saved rows come back in input order; keep keys so selection survives.
      setTables((all) => result.data.tables.map((row, i) => ({ ...row, key: all[i]?.key ?? withKey(row).key })));
      setDirty(false);
      toast("Raspored je sačuvan.", "success");
    });
  }

  const pieceClass = cn("focus-ring outline-none", canEdit ? "cursor-grab active:cursor-grabbing" : "cursor-pointer");
  const keyHint = canEdit ? ". Strelice pomeraju, R rotira, Delete briše." : "";

  return (
    <div className="grid gap-4">
      {canEdit ? (
        <section data-spotlight className={cn(CARD, "grid gap-3 p-3")} aria-label="Alati">
          <div className="flex flex-wrap items-center gap-2">
            <span className="mr-1 text-sm font-medium text-text-2">Dodaj sto:</span>
            {(Object.keys(SHAPE_LABEL) as FloorShape[]).map((shape) => (
              <PrimaryButton key={shape} variant="outline" size="sm" leftIcon={SHAPE_ICON[shape]} onClick={() => addTable(shape)}>
                {SHAPE_LABEL[shape]}
              </PrimaryButton>
            ))}
            <span className="ml-auto text-sm text-text-2" aria-live="polite">
              {dirty ? "Ima nesačuvanih izmena" : "Sve je sačuvano"}
            </span>
            <PrimaryButton size="sm" leftIcon={<Save />} loading={saving} disabled={!dirty} onClick={save}>
              Sačuvaj
            </PrimaryButton>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="mr-1 text-sm font-medium text-text-2">Dodaj u prostor:</span>
            {FLOOR_ITEM_KINDS.map((kind) => (
              <PrimaryButton key={kind} variant="outline" size="sm" leftIcon={ITEM_ICON[kind]} onClick={() => addItem(kind)}>
                {FLOOR_ITEMS[kind].label}
              </PrimaryButton>
            ))}
          </div>
        </section>
      ) : (
        <p className="text-sm text-text-2">Izgled lokala i raspored stolova menja vlasnik ili menadžer.</p>
      )}

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_18rem]">
        <section data-spotlight className={cn(CARD, "p-3")} aria-labelledby={`${id}-hall`}>
          <div className="mb-3 flex flex-wrap items-center gap-3">
            <h2 id={`${id}-hall`} className="text-sm font-medium text-text-2">Sala</h2>
            <SegmentedControl ariaLabel="Prikaz sale" size="sm" options={VIEW_OPTIONS} value={view} onChange={setView} />
          </div>
          {view === "3d" ? (
            <FloorPlan3D
              className="aspect-[16/10] w-full"
              hall={hall}
              items={items}
              tables={tables}
              selectedKey={selectedKey}
              canEdit={canEdit}
              onSelect={setSelectedKey}
              onMove={move}
            />
          ) : (
            <svg
              ref={svgRef}
              viewBox={`-40 -40 ${hall.width + 80} ${hall.height + 80}`}
              className={cn("block h-auto w-full touch-none select-none", intro && floorFx.intro)}
              role="group"
              aria-label={`Sala ${metres(hall.width)} × ${metres(hall.height)} m, ${tables.length} stolova, ${totalSeats} mesta`}
              onPointerMove={onPointerMove}
              onPointerUp={() => { drag.current = null; }}
              onPointerCancel={() => { drag.current = null; }}
              onPointerDown={(event) => { if (event.target === event.currentTarget || (event.target as SVGElement).dataset.floor) setSelectedKey(null); }}
            >
              <defs>
                <pattern id={`${id}-grid`} width={50} height={50} patternUnits="userSpaceOnUse">
                  <path d="M 50 0 L 0 0 0 50" fill="none" stroke="var(--border)" strokeWidth={1} />
                </pattern>
              </defs>
              <rect data-floor="1" className={floorFx.hall} pathLength={1} x={0} y={0} width={hall.width} height={hall.height} rx={8} fill={`url(#${id}-grid)`} stroke="var(--border-strong)" strokeWidth={3} />
              {tables.length === 0 && items.length === 0 ? (
                <text x={hall.width / 2} y={hall.height / 2} textAnchor="middle" fill="var(--text-2)" fontSize={24} pointerEvents="none" className={floorFx.hint}>
                  {canEdit ? "Dodaj zidove, šank i stolove iz trake iznad" : "Još nema stolova"}
                </text>
              ) : null}
              <g className={floorFx.items}>
                {orderedItems.map((item) => (
                  <g
                    key={item.key}
                    transform={`translate(${item.x} ${item.y}) rotate(${item.rotation})`}
                    role="button"
                    tabIndex={0}
                    aria-pressed={item.key === selectedKey}
                    aria-label={`${FLOOR_ITEMS[item.kind].label}, ${metres(item.w)} × ${metres(item.h)} m${keyHint}`}
                    className={pieceClass}
                    onPointerDown={(event) => onPiecePointerDown(event, item)}
                    onKeyDown={(event) => onPieceKeyDown(event, item)}
                  >
                    <ItemShape item={item} selected={item.key === selectedKey} />
                  </g>
                ))}
              </g>
              <g className={floorFx.tables}>
                {tables.map((table) => {
                  const { w, h } = tableSize(table.shape, table.seats);
                  const isSelected = table.key === selectedKey;
                  return (
                    <g
                      key={table.key}
                      transform={`translate(${table.x} ${table.y}) rotate(${table.rotation})`}
                      role="button"
                      tabIndex={0}
                      aria-pressed={isSelected}
                      aria-label={`${table.name}, ${SHAPE_LABEL[table.shape].toLowerCase()}, ${table.seats} mesta${keyHint}`}
                      className={pieceClass}
                      onPointerDown={(event) => onPiecePointerDown(event, table)}
                      onKeyDown={(event) => onPieceKeyDown(event, table)}
                    >
                      <g className={floorFx.table}>
                        {chairPositions(table.shape, table.seats).map((c, i) => (
                          <rect key={i} className={floorFx.chair} x={c.x - 16} y={c.y - 16} width={32} height={32} rx={8} fill="var(--surface-3)" stroke="var(--border-strong)" strokeWidth={2} />
                        ))}
                        {table.shape === "round" ? (
                          <circle r={w / 2} fill={table.zone === "terasa" ? "var(--surface-2)" : "var(--surface)"} stroke={isSelected ? "var(--accent)" : "var(--border-strong)"} strokeWidth={isSelected ? 5 : 2} />
                        ) : (
                          <rect x={-w / 2} y={-h / 2} width={w} height={h} rx={8} fill={table.zone === "terasa" ? "var(--surface-2)" : "var(--surface)"} stroke={isSelected ? "var(--accent)" : "var(--border-strong)"} strokeWidth={isSelected ? 5 : 2} />
                        )}
                        <text transform={`rotate(${-table.rotation})`} textAnchor="middle" dominantBaseline="central" fontSize={20} fontWeight={600} fill="var(--text-primary)" pointerEvents="none">
                          {table.name.trim() || "?"}
                        </text>
                      </g>
                    </g>
                  );
                })}
              </g>
            </svg>
          )}
          <p className="mt-2 text-xs text-text-2">
            Sala {metres(hall.width)} × {metres(hall.height)} m · {tables.length} stolova · {totalSeats} mesta
            {view === "3d"
              ? ` · ${canEdit ? "prevuci sto ili element da ga pomeriš, " : ""}prevuci pod da okreneš pogled, točkić zumira`
              : canEdit ? " · strelice pomeraju izabrano, R rotira" : ""}
          </p>
        </section>

        <aside data-spotlight className={cn(CARD, "grid content-start gap-4 p-4")} aria-label={selected ? "Izabrani sto" : selectedItem ? "Izabrani element" : "Prostor"}>
          {selected ? (
            <>
              <div className="grid gap-1.5">
                <label htmlFor={`${id}-name`} className={fieldLabel}>Naziv</label>
                <input
                  id={`${id}-name`}
                  className="field-control"
                  value={selected.name}
                  maxLength={TABLE_NAME_MAX}
                  disabled={!canEdit}
                  placeholder="npr. T5 ili Terasa 2"
                  onChange={(event) => update(selected.key, { name: event.target.value })}
                />
              </div>
              <div className="grid gap-1.5">
                <span className={fieldLabel}>Broj stolica</span>
                {canEdit ? (
                  <SegmentedControl
                    ariaLabel="Broj stolica"
                    options={SEAT_OPTIONS}
                    value={String(selected.seats) as `${FloorSeats}`}
                    onChange={(value) => update(selected.key, { seats: Number(value) as FloorSeats })}
                  />
                ) : <span>{selected.seats}</span>}
              </div>
              <div className="grid gap-1.5">
                <span className={fieldLabel}>Oblik</span>
                {canEdit ? (
                  <SegmentedControl ariaLabel="Oblik stola" size="sm" options={SHAPE_OPTIONS} value={selected.shape} onChange={(shape) => update(selected.key, { shape })} />
                ) : <span>{SHAPE_LABEL[selected.shape]}</span>}
              </div>
              <div className="grid gap-1.5">
                <span className={fieldLabel}>Zona</span>
                {canEdit ? (
                  <SegmentedControl ariaLabel="Zona" options={ZONE_OPTIONS} value={selected.zone} onChange={(zone) => update(selected.key, { zone })} />
                ) : <span>{selected.zone === "terasa" ? "Terasa" : "Sala"}</span>}
              </div>
              {canEdit ? <RotateAndDelete rotation={selected.rotation} onRotate={(by) => rotate(selected.key, by)} onDelete={() => remove(selected.key)} deleteLabel="Obriši sto" /> : null}
            </>
          ) : selectedItem ? (
            <>
              <h2 className="flex items-center gap-2 font-medium [&_svg]:size-4">{ITEM_ICON[selectedItem.kind]}{FLOOR_ITEMS[selectedItem.kind].label}</h2>
              {canEdit ? (
                <>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="grid gap-1.5">
                      <label htmlFor={`${id}-iw`} className={fieldLabel}>{selectedItem.kind === "plant" ? "Prečnik (m)" : "Dužina (m)"}</label>
                      <MetreInput
                        id={`${id}-iw`}
                        value={selectedItem.w}
                        min={ITEM_SIZE_MIN}
                        max={HALL_MAX}
                        onCommit={(w) => updateItem(selectedItem.key, selectedItem.kind === "plant" ? { w, h: w } : { w })}
                      />
                    </div>
                    {selectedItem.kind === "plant" ? null : (
                      <div className="grid gap-1.5">
                        <label htmlFor={`${id}-ih`} className={fieldLabel}>{THIN_KINDS.has(selectedItem.kind) ? "Debljina (m)" : "Širina (m)"}</label>
                        <MetreInput id={`${id}-ih`} value={selectedItem.h} min={ITEM_SIZE_MIN} max={HALL_MAX} onCommit={(h) => updateItem(selectedItem.key, { h })} />
                      </div>
                    )}
                  </div>
                  <RotateAndDelete rotation={selectedItem.rotation} onRotate={(by) => rotate(selectedItem.key, by)} onDelete={() => remove(selectedItem.key)} deleteLabel="Obriši element" />
                </>
              ) : (
                <p className="text-sm text-text-2">{metres(selectedItem.w)} × {metres(selectedItem.h)} m</p>
              )}
            </>
          ) : (
            <>
              <h2 className="font-medium">Prostor</h2>
              {canEdit ? (
                <>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="grid gap-1.5">
                      <label htmlFor={`${id}-hw`} className={fieldLabel}>Širina sale (m)</label>
                      <MetreInput id={`${id}-hw`} value={hall.width} min={HALL_MIN} max={HALL_MAX} onCommit={(width) => resizeHall({ ...hall, width })} />
                    </div>
                    <div className="grid gap-1.5">
                      <label htmlFor={`${id}-hd`} className={fieldLabel}>Dužina sale (m)</label>
                      <MetreInput id={`${id}-hd`} value={hall.height} min={HALL_MIN} max={HALL_MAX} onCommit={(height) => resizeHall({ ...hall, height })} />
                    </div>
                  </div>
                  <p className="text-sm text-text-2">
                    Podesi veličinu lokala, pa iz trake iznad dodaj zidove, vrata, šank, pult, kuhinju i stolove. Klikni na bilo šta u sali da ga urediš ili ga prevuci na novo mesto.
                  </p>
                </>
              ) : (
                <p className="text-sm text-text-2">Sala {metres(hall.width)} × {metres(hall.height)} m. Klikni na sto da vidiš detalje.</p>
              )}
            </>
          )}
        </aside>
      </div>
    </div>
  );
}

function RotateAndDelete({ rotation, onRotate, onDelete, deleteLabel }: { rotation: number; onRotate: (by: number) => void; onDelete: () => void; deleteLabel: string }) {
  return (
    <>
      <div className="grid gap-1.5">
        <span className={fieldLabel}>Rotacija: {rotation}°</span>
        <div className="flex gap-2">
          <PrimaryButton variant="outline" size="sm" leftIcon={<RotateCcw />} onClick={() => onRotate(-45)} aria-label="Rotiraj levo 45°">45°</PrimaryButton>
          <PrimaryButton variant="outline" size="sm" leftIcon={<RotateCw />} onClick={() => onRotate(45)} aria-label="Rotiraj desno 45°">45°</PrimaryButton>
        </div>
      </div>
      <PrimaryButton variant="outline-danger" size="sm" leftIcon={<Trash2 />} onClick={onDelete}>
        {deleteLabel}
      </PrimaryButton>
    </>
  );
}
