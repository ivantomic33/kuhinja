"use client";

import { Html, OrbitControls } from "@react-three/drei";
import { Canvas, useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  BoxGeometry,
  BufferGeometry,
  CylinderGeometry,
  Float32BufferAttribute,
  MeshStandardMaterial,
  Plane,
  Vector3,
  type Group,
} from "three";
import {
  FLOOR_ITEMS,
  HALL,
  chairPositions,
  clampToHall,
  tableSize,
  type FloorItem,
  type FloorTable,
  type HallSize,
  type TableStatus,
  TABLE_STATUS_LABEL,
} from "@/lib/floor/layout";
import { cn } from "@/lib/utils/cn";

/**
 * Stolovi 3D: the same floor plan as the 2D editor, rendered with three.js.
 * Layout units are centimetres; the scene uses metres with the hall centred on the origin.
 * Tables drop in one by one when the view opens; drag a table or a room element to move it.
 */

/** status: guest page colours the table top (free / pending / reserved / unavailable). */
type Table3D = FloorTable & { key: string; status?: TableStatus };
type Item3D = FloorItem & { key: string };
type MoveFn = (key: string, at: { x: number; y: number }) => void;

const M = 100;
const TOP_Y = 0.74;
const WALL_H = 0.35;
const FLOOR_PLANE = new Plane(new Vector3(0, 1, 0), 0);
const ACCENT = "#ff6a2b";
const CAMERA_END = new Vector3(0, 7.4, 5.4);
const CAMERA_START = new Vector3(0, 13, 9.5);

// Shared geometry and materials: hundreds of chairs reuse the same few objects.
const mat = {
  oak: new MeshStandardMaterial({ color: "#b98457", roughness: 0.55 }),
  ash: new MeshStandardMaterial({ color: "#d8c4a0", roughness: 0.6 }),
  free: new MeshStandardMaterial({ color: "#3fa45b", roughness: 0.5 }),
  pending: new MeshStandardMaterial({ color: "#e0a526", roughness: 0.5 }),
  reserved: new MeshStandardMaterial({ color: "#d9483b", roughness: 0.5 }),
  unavailable: new MeshStandardMaterial({ color: "#7a7672", roughness: 0.7 }),
  selected: new MeshStandardMaterial({ color: "#e0915c", emissive: ACCENT, emissiveIntensity: 0.35, roughness: 0.5 }),
  metal: new MeshStandardMaterial({ color: "#2d2a28", roughness: 0.4, metalness: 0.6 }),
  seat: new MeshStandardMaterial({ color: "#6e5a4a", roughness: 0.7 }),
  floor: new MeshStandardMaterial({ color: "#2a2420", roughness: 0.9 }),
  wall: new MeshStandardMaterial({ color: "#4b423b", roughness: 0.85 }),
  ring: new MeshStandardMaterial({ color: ACCENT, emissive: ACCENT, emissiveIntensity: 0.8 }),
  plate: new MeshStandardMaterial({ color: ACCENT, emissive: ACCENT, emissiveIntensity: 0.6, transparent: true, opacity: 0.55 }),
  door: new MeshStandardMaterial({ color: "#8b5a2b", roughness: 0.6 }),
  glass: new MeshStandardMaterial({ color: "#9fd3f0", roughness: 0.1, metalness: 0.1, transparent: true, opacity: 0.55 }),
  barBody: new MeshStandardMaterial({ color: "#3b2a20", roughness: 0.7 }),
  counterBody: new MeshStandardMaterial({ color: "#c9ccd1", roughness: 0.5 }),
  steel: new MeshStandardMaterial({ color: "#a8adb3", roughness: 0.35, metalness: 0.7 }),
  pot: new MeshStandardMaterial({ color: "#b5562f", roughness: 0.8 }),
  leaves: new MeshStandardMaterial({ color: "#3f7a3a", roughness: 0.9 }),
  kitchen: new MeshStandardMaterial({ color: "#7d8288", roughness: 0.8 }),
  wc: new MeshStandardMaterial({ color: "#6f8a99", roughness: 0.8 }),
  terrace: new MeshStandardMaterial({ color: "#5d6b45", roughness: 0.9 }),
};
const geo = {
  seat: new BoxGeometry(0.4, 0.05, 0.4),
  back: new BoxGeometry(0.4, 0.42, 0.04),
  chairLeg: new BoxGeometry(0.03, 0.45, 0.03),
  tableLeg: new BoxGeometry(0.05, TOP_Y - 0.02, 0.05),
  pedestal: new CylinderGeometry(0.05, 0.05, TOP_Y - 0.02, 16),
  foot: new CylinderGeometry(0.24, 0.28, 0.03, 32),
};

const toWorld = (x: number, y: number, hall: HallSize) => [(x - hall.width / 2) / M, (y - hall.height / 2) / M] as const;
/** Camera distance scale: 1 for the default 10 × 6 m hall. */
const hallScale = (hall: HallSize) => Math.max(hall.width / HALL.width, hall.height / HALL.height);
const easeOutBack = (t: number) => 1 + 2.2 * (t - 1) ** 3 + 1.2 * (t - 1) ** 2;
const prefersReducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Pointer handlers that select an object and, for editors, drag it across the floor. */
function useFloorDrag(
  key: string,
  x: number,
  y: number,
  hall: HallSize,
  canEdit: boolean,
  onSelect: (key: string) => void,
  onMove: MoveFn,
) {
  const drag = useRef<{ dx: number; dz: number } | null>(null);
  const controls = useThree((state) => state.controls) as unknown as { enabled: boolean } | null;
  const canvas = useThree((state) => state.gl.domElement);
  const [wx, wz] = toWorld(x, y, hall);
  const floorPoint = (event: ThreeEvent<PointerEvent>) => event.ray.intersectPlane(FLOOR_PLANE, new Vector3());

  function end(event: ThreeEvent<PointerEvent>) {
    if (!drag.current) return;
    drag.current = null;
    (event.target as unknown as Element).releasePointerCapture(event.pointerId);
    if (controls) controls.enabled = true;
    canvas.style.cursor = canEdit ? "grab" : "pointer";
  }

  return {
    onPointerDown(event: ThreeEvent<PointerEvent>) {
      event.stopPropagation();
      onSelect(key);
      if (!canEdit) return;
      const p = floorPoint(event);
      if (!p) return;
      (event.target as unknown as Element).setPointerCapture(event.pointerId);
      drag.current = { dx: wx - p.x, dz: wz - p.z };
      if (controls) controls.enabled = false;
      canvas.style.cursor = "grabbing";
    },
    onPointerMove(event: ThreeEvent<PointerEvent>) {
      if (!drag.current) return;
      event.stopPropagation();
      const p = floorPoint(event);
      if (!p) return;
      const next = clampToHall((p.x + drag.current.dx) * M + hall.width / 2, (p.z + drag.current.dz) * M + hall.height / 2, hall);
      if (next.x !== x || next.y !== y) onMove(key, next);
    },
    onPointerUp: end,
    onPointerCancel: end,
    onPointerOver(event: ThreeEvent<PointerEvent>) {
      event.stopPropagation();
      canvas.style.cursor = canEdit ? "grab" : "pointer";
    },
    onPointerOut() {
      if (!drag.current) canvas.style.cursor = "";
    },
  };
}

function Label({ y, selected, children }: { y: number; selected: boolean; children: string }) {
  return (
    <Html position={[0, y, 0]} center zIndexRange={[10, 0]} wrapperClass="pointer-events-none select-none">
      <span
        className={cn(
          "whitespace-nowrap rounded-md px-1.5 py-0.5 text-xs font-semibold shadow",
          selected ? "bg-accent text-text-on-accent" : "bg-black/65 text-white",
        )}
      >
        {children}
      </span>
    </Html>
  );
}

function Chair({ x, z }: { x: number; z: number }) {
  // Backrest on the side away from the table.
  return (
    <group position={[x, 0, z]} rotation={[0, Math.atan2(x, z), 0]}>
      <mesh geometry={geo.seat} material={mat.seat} position={[0, 0.45, 0]} castShadow />
      <mesh geometry={geo.back} material={mat.seat} position={[0, 0.68, 0.18]} castShadow />
      {[[-0.17, -0.17], [0.17, -0.17], [-0.17, 0.17], [0.17, 0.17]].map(([lx, lz]) => (
        <mesh key={`${lx}${lz}`} geometry={geo.chairLeg} material={mat.metal} position={[lx, 0.225, lz]} />
      ))}
    </group>
  );
}

type TableProps = {
  table: Table3D;
  hall: HallSize;
  selected: boolean;
  canEdit: boolean;
  /** ms after the view opened; null = no drop-in. */
  delay: number | null;
  onSelect: (key: string) => void;
  onMove: MoveFn;
};

function Table({ table, hall, selected, canEdit, delay, onSelect, onMove }: TableProps) {
  const lift = useRef<Group>(null);
  const born = useRef<number | null>(null);
  // Label appears once the table has landed (Html ignores the parent's visibility).
  const [landed, setLanded] = useState(delay === null);
  const handlers = useFloorDrag(table.key, table.x, table.y, hall, canEdit, onSelect, onMove);

  const [wx, wz] = toWorld(table.x, table.y, hall);
  const { w, h } = tableSize(table.shape, table.seats);
  const chairs = chairPositions(table.shape, table.seats);
  const reach = Math.max(Math.hypot(w, h) / 2, ...chairs.map((c) => Math.hypot(c.x, c.y) + 28)) / M;
  const top = selected ? mat.selected : table.status ? mat[table.status] : table.zone === "terasa" ? mat.ash : mat.oak;

  useFrame(({ clock }) => {
    const g = lift.current;
    if (!g || delay === null) return;
    const now = clock.elapsedTime * 1000;
    born.current ??= now;
    const t = Math.min(1, Math.max(0, (now - born.current - delay) / 650));
    g.visible = t > 0;
    g.position.y = (1 - Math.min(1, easeOutBack(t))) * 1.8;
    g.scale.setScalar(0.7 + 0.3 * Math.min(1, t * 1.4));
    if (t >= 1 && !landed) setLanded(true);
  });

  return (
    <group position={[wx, 0, wz]} rotation={[0, (-table.rotation * Math.PI) / 180, 0]}>
      <group ref={lift} visible={delay === null} {...handlers}>
        {table.shape === "round" ? (
          <>
            <mesh material={top} position={[0, TOP_Y, 0]} castShadow receiveShadow>
              <cylinderGeometry args={[w / 2 / M, w / 2 / M, 0.04, 48]} />
            </mesh>
            <mesh geometry={geo.pedestal} material={mat.metal} position={[0, (TOP_Y - 0.02) / 2, 0]} castShadow />
            <mesh geometry={geo.foot} material={mat.metal} position={[0, 0.015, 0]} castShadow />
          </>
        ) : (
          <>
            <mesh material={top} position={[0, TOP_Y, 0]} castShadow receiveShadow>
              <boxGeometry args={[w / M, 0.04, h / M]} />
            </mesh>
            {[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([sx, sz]) => (
              <mesh
                key={`${sx}${sz}`}
                geometry={geo.tableLeg}
                material={mat.metal}
                position={[sx * (w / 2 / M - 0.07), (TOP_Y - 0.02) / 2, sz * (h / 2 / M - 0.07)]}
                castShadow
              />
            ))}
          </>
        )}
        {chairs.map((c, i) => <Chair key={i} x={c.x / M} z={c.y / M} />)}
        {selected ? (
          <mesh material={mat.ring} position={[0, 0.004, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <ringGeometry args={[reach, reach + 0.05, 64]} />
          </mesh>
        ) : null}
        {landed ? <Label y={TOP_Y + 0.35} selected={selected}>{`${table.name.trim() || "?"} · ${table.seats}${table.status ? ` · ${TABLE_STATUS_LABEL[table.status]}` : ""}`}</Label> : null}
      </group>
    </group>
  );
}

const PATCH = { kitchen: mat.kitchen, wc: mat.wc, terrace: mat.terrace } as const;
const isPatch = (kind: FloorItem["kind"]): kind is keyof typeof PATCH => kind in PATCH;
const LABELLED = new Set<FloorItem["kind"]>(["door", "bar", "counter", "kitchen", "wc", "terrace"]);

/** One room element; w × d is the footprint in metres, the height depends on the kind. */
function ItemBody({ kind, w, d }: { kind: FloorItem["kind"]; w: number; d: number }) {
  switch (kind) {
    case "wall":
      return <mesh material={mat.wall} position={[0, WALL_H / 2, 0]} castShadow receiveShadow><boxGeometry args={[w, WALL_H, d]} /></mesh>;
    case "door":
      return <mesh material={mat.door} position={[0, 0.21, 0]} castShadow><boxGeometry args={[w, 0.42, d]} /></mesh>;
    case "window":
      return <mesh material={mat.glass} position={[0, 0.21, 0]}><boxGeometry args={[w, 0.42, d]} /></mesh>;
    case "bar":
      return (
        <>
          <mesh material={mat.barBody} position={[0, 0.5, 0]} castShadow receiveShadow><boxGeometry args={[w, 1, d]} /></mesh>
          <mesh material={mat.oak} position={[0, 1.02, 0]} castShadow><boxGeometry args={[w + 0.06, 0.05, d + 0.1]} /></mesh>
        </>
      );
    case "counter":
      return (
        <>
          <mesh material={mat.counterBody} position={[0, 0.45, 0]} castShadow receiveShadow><boxGeometry args={[w, 0.9, d]} /></mesh>
          <mesh material={mat.steel} position={[0, 0.92, 0]} castShadow><boxGeometry args={[w + 0.04, 0.04, d + 0.06]} /></mesh>
          <mesh material={mat.metal} position={[Math.max(0, w / 2 - 0.3), 1.04, 0]} castShadow><boxGeometry args={[0.35, 0.2, 0.3]} /></mesh>
        </>
      );
    case "kitchen":
    case "wc":
    case "terrace":
      return (
        <>
          <mesh material={PATCH[kind]} position={[0, 0.005, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
            <planeGeometry args={[w, d]} />
          </mesh>
          {kind === "kitchen" && d > 0.8 ? (
            <mesh material={mat.steel} position={[0, 0.45, -d / 2 + 0.3]} castShadow receiveShadow><boxGeometry args={[w, 0.9, 0.6]} /></mesh>
          ) : null}
        </>
      );
    case "plant": {
      const r = Math.min(w, d) / 2;
      return (
        <>
          <mesh material={mat.pot} position={[0, 0.2, 0]} castShadow><cylinderGeometry args={[r * 0.6, r * 0.45, 0.4, 20]} /></mesh>
          <mesh material={mat.leaves} position={[0, 0.4 + r, 0]} castShadow><sphereGeometry args={[r, 20, 16]} /></mesh>
        </>
      );
    }
  }
}

type ItemProps = {
  item: Item3D;
  hall: HallSize;
  selected: boolean;
  canEdit: boolean;
  onSelect: (key: string) => void;
  onMove: MoveFn;
};

function Item({ item, hall, selected, canEdit, onSelect, onMove }: ItemProps) {
  const handlers = useFloorDrag(item.key, item.x, item.y, hall, canEdit, onSelect, onMove);
  const [wx, wz] = toWorld(item.x, item.y, hall);
  const w = item.w / M;
  const d = item.h / M;
  return (
    <group position={[wx, 0, wz]} rotation={[0, (-item.rotation * Math.PI) / 180, 0]} {...handlers}>
      <ItemBody kind={item.kind} w={w} d={d} />
      {selected ? (
        <mesh material={mat.plate} position={[0, 0.003, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[w + 0.12, d + 0.12]} />
        </mesh>
      ) : null}
      {LABELLED.has(item.kind) ? (
        <Label y={isPatch(item.kind) ? 0.1 : item.kind === "door" ? 0.7 : 1.35} selected={selected}>{FLOOR_ITEMS[item.kind].label}</Label>
      ) : null}
    </group>
  );
}

function Hall({ hall }: { hall: HallSize }) {
  const W = hall.width / M;
  const D = hall.height / M;
  const grid = useMemo(() => {
    const points: number[] = [];
    for (let x = 0; x <= W + 1e-6; x += 0.5) points.push(x - W / 2, 0.002, -D / 2, x - W / 2, 0.002, D / 2);
    for (let z = 0; z <= D + 1e-6; z += 0.5) points.push(-W / 2, 0.002, z - D / 2, W / 2, 0.002, z - D / 2);
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new Float32BufferAttribute(points, 3));
    return geometry;
  }, [W, D]);
  useEffect(() => () => grid.dispose(), [grid]);

  const wall = 0.08;
  return (
    <group>
      <mesh material={mat.floor} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[W, D]} />
      </mesh>
      <lineSegments geometry={grid}>
        <lineBasicMaterial color="#5a4d42" transparent opacity={0.45} />
      </lineSegments>
      {[
        [0, -D / 2 - wall / 2, W + wall * 2, wall],
        [0, D / 2 + wall / 2, W + wall * 2, wall],
        [-W / 2 - wall / 2, 0, wall, D],
        [W / 2 + wall / 2, 0, wall, D],
      ].map(([x, z, sw, sd]) => (
        <mesh key={`${x}${z}`} material={mat.wall} position={[x, WALL_H / 2, z]} castShadow receiveShadow>
          <boxGeometry args={[sw, WALL_H, sd]} />
        </mesh>
      ))}
    </group>
  );
}

/** Camera swoops down from above while the tables drop in, and glides to a new framing when the hall is resized. */
function CameraRig({ animate, scale }: { animate: boolean; scale: number }) {
  const from = useRef(CAMERA_START.clone().multiplyScalar(scale));
  const to = useRef(CAMERA_END.clone().multiplyScalar(scale));
  const fitted = useRef(scale);
  const duration = useRef(1.6);
  const start = useRef<number | null>(null);
  const done = useRef(!animate);
  useFrame(({ camera, clock }) => {
    if (fitted.current !== scale) {
      fitted.current = scale;
      from.current.copy(camera.position);
      to.current.copy(CAMERA_END).multiplyScalar(scale);
      duration.current = animate ? 0.8 : 0.01;
      start.current = null;
      done.current = false;
    }
    if (done.current) return;
    start.current ??= clock.elapsedTime;
    const t = Math.min(1, (clock.elapsedTime - start.current) / duration.current);
    camera.position.lerpVectors(from.current, to.current, 1 - (1 - t) ** 3);
    camera.lookAt(0, 0, 0);
    if (t >= 1) done.current = true;
  });
  return null;
}

export default function FloorPlan3D({
  hall,
  items,
  tables,
  selectedKey,
  canEdit,
  onSelect,
  onMove,
  className,
}: {
  hall: HallSize;
  items: Item3D[];
  tables: Table3D[];
  selectedKey: string | null;
  canEdit: boolean;
  onSelect: (key: string | null) => void;
  onMove: MoveFn;
  className?: string;
}) {
  // Tables present when the view opens drop in one by one; later ones appear at once.
  const animate = useMemo(() => !prefersReducedMotion(), []);
  const introOrder = useRef(new Map(tables.map((t, i) => [t.key, i])));
  const scale = hallScale(hall);
  const halfW = hall.width / 2 / M + 2;
  const halfD = hall.height / 2 / M + 2;

  return (
    <div className={cn("relative overflow-hidden rounded-xl", className)}>
      <Canvas
        shadows
        dpr={[1, 2]}
        camera={{ position: (animate ? CAMERA_START : CAMERA_END).clone().multiplyScalar(scale).toArray(), fov: 40, far: 200 }}
        onPointerMissed={() => onSelect(null)}
        fallback={<p className="p-6 text-sm text-text-2">Ovaj pregledač ne podržava 3D prikaz. Prebaci na 2D.</p>}
      >
        <ambientLight intensity={0.55} />
        <hemisphereLight args={["#fff4e6", "#2a2420", 0.5]} />
        <directionalLight
          // Remount on resize so the shadow camera picks up the new bounds.
          key={`${hall.width}x${hall.height}`}
          position={[4 * scale, 9 * scale, 5 * scale]}
          intensity={1.6}
          castShadow
          shadow-mapSize={[2048, 2048]}
          shadow-bias={-0.0005}
          shadow-camera-left={-halfW}
          shadow-camera-right={halfW}
          shadow-camera-top={halfD}
          shadow-camera-bottom={-halfD}
          shadow-camera-far={40 * scale}
        />
        <Hall hall={hall} />
        {items.map((item) => (
          <Item key={item.key} item={item} hall={hall} selected={item.key === selectedKey} canEdit={canEdit} onSelect={onSelect} onMove={onMove} />
        ))}
        {tables.map((table) => {
          const order = introOrder.current.get(table.key);
          return (
            <Table
              key={table.key}
              table={table}
              hall={hall}
              selected={table.key === selectedKey}
              canEdit={canEdit}
              delay={animate && order !== undefined ? 350 + order * 90 : null}
              onSelect={onSelect}
              onMove={onMove}
            />
          );
        })}
        <CameraRig animate={animate} scale={scale} />
        <OrbitControls
          makeDefault
          enableDamping
          target={[0, 0, 0]}
          minDistance={2}
          maxDistance={16 * scale}
          maxPolarAngle={Math.PI / 2.25}
        />
      </Canvas>
    </div>
  );
}
