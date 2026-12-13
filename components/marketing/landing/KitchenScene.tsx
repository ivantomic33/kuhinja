"use client";

import { useEffect, useMemo, useRef, type MutableRefObject } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { ContactShadows, Environment, Lightformer } from "@react-three/drei";
import {
  CanvasTexture,
  Color,
  MathUtils,
  MeshStandardMaterial,
  RepeatWrapping,
  SRGBColorSpace,
  Vector3,
  type Mesh,
  type PointLight,
  type Sprite,
  type SpriteMaterial,
} from "three";

export type PointerState = { x: number; y: number };

type SceneProps = {
  pointer: MutableRefObject<PointerState>;
  active: boolean;
  onReady: () => void;
};

const ORANGE = "#ff7518";
const PI = Math.PI;

/* ------------------------------------------------------------------ */
/* Procedural textures (no network)                                    */
/* ------------------------------------------------------------------ */

function tileTexture() {
  const size = 512;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#121418";
  ctx.fillRect(0, 0, size, size);
  const cols = 4;
  const rows = 8;
  const w = size / cols;
  const h = size / rows;
  for (let r = 0; r < rows; r++) {
    const offset = r % 2 ? w / 2 : 0;
    for (let c = -1; c <= cols; c++) {
      const x = c * w + offset;
      const y = r * h;
      const g = ctx.createLinearGradient(0, y, 0, y + h);
      const base = 38 + Math.random() * 6;
      g.addColorStop(0, `rgb(${base + 10},${base + 11},${base + 14})`);
      g.addColorStop(1, `rgb(${base - 6},${base - 5},${base - 2})`);
      ctx.fillStyle = g;
      ctx.fillRect(x + 3, y + 3, w - 6, h - 6);
    }
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.repeat.set(5, 3.2);
  texture.anisotropy = 4;
  return texture;
}

function brushedTexture() {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#808080";
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 900; i++) {
    const v = 100 + Math.random() * 70;
    ctx.fillStyle = `rgba(${v},${v},${v},0.35)`;
    ctx.fillRect(Math.random() * size, Math.random() * size, 20 + Math.random() * 120, 1);
  }
  const texture = new CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.repeat.set(2, 2);
  return texture;
}

function steamTexture() {
  const size = 64;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, "rgba(255,255,255,0.55)");
  g.addColorStop(0.5, "rgba(255,255,255,0.18)");
  g.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  return new CanvasTexture(canvas);
}

/* ------------------------------------------------------------------ */
/* Materials                                                           */
/* ------------------------------------------------------------------ */

function useMaterials() {
  const mats = useMemo(() => {
    const brushed = brushedTexture();
    const std = (color: string, metalness: number, roughness: number, extra: Partial<MeshStandardMaterial> = {}) =>
      Object.assign(new MeshStandardMaterial({ color, metalness, roughness }), extra);
    return {
      brushed,
      tiles: tileTexture(),
      steel: std("#b9bec6", 0.85, 0.32, { roughnessMap: brushed }),
      steelDark: std("#5d626a", 0.8, 0.38, { roughnessMap: brushed }),
      steelTop: std("#c9ced6", 0.9, 0.26, { roughnessMap: brushed }),
      iron: std("#17191d", 0.55, 0.6),
      grate: std("#0c0d10", 0.6, 0.55),
      copper: std("#c27a45", 1, 0.3),
      wood: std("#8a5a34", 0, 0.7),
      ceramic: std("#f1efea", 0, 0.35),
      tomato: std("#c8321f", 0.05, 0.35),
      greens: std("#4f7d34", 0, 0.6),
      crust: std("#b36a28", 0, 0.55),
      sauce: std("#d8a54a", 0.05, 0.4),
      floor: std("#0d0f13", 0.35, 0.55),
      paper: std("#e9e6df", 0, 0.8),
      black: std("#0a0b0d", 0.3, 0.6),
      jarAmber: std("#c8792b", 0.1, 0.25),
      jarRed: std("#a63a2a", 0.1, 0.25),
      jarGreen: std("#5b7a3a", 0.1, 0.3),
      jarCream: std("#d9c9a3", 0.1, 0.3),
      flame: std("#ff6a00", 0, 0.4, { emissive: new Color(ORANGE), emissiveIntensity: 2.2, toneMapped: false }),
      burnerOff: std("#2a2c31", 0.6, 0.5),
      bulb: std("#ffb070", 0, 0.3, { emissive: new Color("#ffad5c"), emissiveIntensity: 3, toneMapped: false }),
      led: std("#ffe2c2", 0, 0.3, { emissive: new Color("#ffd7ad"), emissiveIntensity: 2.4, toneMapped: false }),
      ovenGlow: std("#0b0605", 0.3, 0.08, { emissive: new Color("#8a2f08"), emissiveIntensity: 0.14 }),
      fridgeGlass: std("#0f1620", 0.2, 0.08, { emissive: new Color("#a8c4ff"), emissiveIntensity: 0.06 }),
    };
  }, []);

  useEffect(
    () => () => {
      Object.values(mats).forEach((item) => item.dispose());
    },
    [mats],
  );
  return mats;
}

type Mats = ReturnType<typeof useMaterials>;
type V3 = [number, number, number];

function Box({ args, position, material, rotation }: { args: V3; position: V3; material: MeshStandardMaterial; rotation?: V3 }) {
  return (
    <mesh position={position} rotation={rotation} material={material}>
      <boxGeometry args={args} />
    </mesh>
  );
}

/* ------------------------------------------------------------------ */
/* Fixtures                                                            */
/* ------------------------------------------------------------------ */

const DEPTH = 0.72;
const Z = -0.92; // counter centre (depth)
const FRONT = Z + DEPTH / 2;

function Counter({ x, width, m, doors = 3 }: { x: number; width: number; m: Mats; doors?: number }) {
  const doorW = (width - 0.06) / doors;
  return (
    <group>
      <Box args={[width, 0.76, DEPTH]} position={[x, 0.48, Z]} material={m.steelDark} />
      <Box args={[width - 0.04, 0.1, DEPTH - 0.06]} position={[x, 0.05, Z - 0.03]} material={m.black} />
      <Box args={[width + 0.03, 0.04, DEPTH + 0.05]} position={[x, 0.88, Z + 0.01]} material={m.steelTop} />
      {Array.from({ length: doors }, (_, i) => {
        const dx = x - width / 2 + 0.03 + doorW * (i + 0.5);
        return (
          <group key={i}>
            <Box args={[doorW - 0.02, 0.66, 0.015]} position={[dx, 0.47, FRONT + 0.008]} material={m.steel} />
            <mesh position={[dx, 0.74, FRONT + 0.04]} rotation={[0, 0, PI / 2]} material={m.steelTop}>
              <cylinderGeometry args={[0.009, 0.009, doorW * 0.55, 8]} />
            </mesh>
          </group>
        );
      })}
    </group>
  );
}

const BURNERS: { x: number; z: number; lit: boolean }[] = [
  { x: -0.5, z: -1.08, lit: true },
  { x: 0, z: -1.08, lit: true },
  { x: 0.5, z: -1.08, lit: false },
  { x: -0.5, z: -0.76, lit: true },
  { x: 0, z: -0.76, lit: false },
  { x: 0.5, z: -0.76, lit: true },
];

function Range({ m }: { m: Mats }) {
  const flames = useRef<(Mesh | null)[]>([]);
  // One material per lit burner so each flickers on its own.
  const flameMats = useMemo(() => BURNERS.map((b) => (b.lit ? m.flame.clone() : m.burnerOff)), [m]);
  useEffect(() => () => flameMats.forEach((mat) => mat !== m.burnerOff && mat.dispose()), [flameMats, m]);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    flames.current.forEach((mesh, i) => {
      if (!mesh) return;
      const mat = mesh.material as MeshStandardMaterial;
      mat.emissiveIntensity = 2 + Math.sin(t * 11 + i * 1.7) * 0.35 + Math.sin(t * 23 + i) * 0.2;
      mesh.scale.setScalar(1 + Math.sin(t * 9 + i * 2.3) * 0.03);
    });
  });

  return (
    <group>
      <Box args={[1.7, 0.76, DEPTH]} position={[0, 0.48, Z]} material={m.steel} />
      <Box args={[1.66, 0.1, DEPTH - 0.06]} position={[0, 0.05, Z - 0.03]} material={m.black} />
      {/* Oven door with warm window */}
      <Box args={[1.56, 0.5, 0.02]} position={[0, 0.42, FRONT + 0.01]} material={m.steelTop} />
      <Box args={[1.1, 0.24, 0.01]} position={[0, 0.44, FRONT + 0.022]} material={m.ovenGlow} />
      <mesh position={[0, 0.7, FRONT + 0.05]} rotation={[0, 0, PI / 2]} material={m.steelTop}>
        <cylinderGeometry args={[0.012, 0.012, 1.2, 10]} />
      </mesh>
      {/* Control strip */}
      <Box args={[1.7, 0.1, 0.06]} position={[0, 0.81, FRONT + 0.02]} material={m.iron} />
      {[-0.62, -0.37, -0.12, 0.12, 0.37, 0.62].map((kx) => (
        <mesh key={kx} position={[kx, 0.81, FRONT + 0.065]} rotation={[PI / 2, 0, 0]} material={m.black}>
          <cylinderGeometry args={[0.028, 0.03, 0.035, 16]} />
        </mesh>
      ))}
      {/* Cooktop */}
      <Box args={[1.72, 0.04, DEPTH + 0.04]} position={[0, 0.88, Z + 0.01]} material={m.iron} />
      {BURNERS.map((b, i) => (
        <group key={i} position={[b.x, 0.905, b.z]}>
          <mesh
            ref={(node) => {
              if (b.lit) flames.current[i] = node;
            }}
            rotation={[-PI / 2, 0, 0]}
            material={flameMats[i]}
          >
            <torusGeometry args={[0.075, 0.012, 8, 32]} />
          </mesh>
          <Box args={[0.3, 0.018, 0.022]} position={[0, 0.03, 0]} material={m.grate} />
          <Box args={[0.022, 0.018, 0.3]} position={[0, 0.03, 0]} material={m.grate} />
        </group>
      ))}
      {/* Stockpot (back centre) */}
      <group position={[0, 0.95, -1.08]}>
        <mesh position={[0, 0.17, 0]} material={m.steel}>
          <cylinderGeometry args={[0.2, 0.19, 0.34, 40, 1, true]} />
        </mesh>
        <mesh position={[0, 0.3, 0]} rotation={[-PI / 2, 0, 0]} material={m.sauce}>
          <circleGeometry args={[0.195, 32]} />
        </mesh>
        <mesh position={[0, 0.34, 0]} rotation={[PI / 2, 0, 0]} material={m.steelTop}>
          <torusGeometry args={[0.2, 0.008, 8, 40]} />
        </mesh>
        {[-1, 1].map((s) => (
          <mesh key={s} position={[s * 0.215, 0.27, 0]} rotation={[0, 0, PI / 2]} material={m.steelTop}>
            <torusGeometry args={[0.035, 0.008, 8, 16, PI]} />
          </mesh>
        ))}
      </group>
      {/* Sauté pan (front left) */}
      <group position={[-0.5, 0.95, -0.76]}>
        <mesh position={[0, 0.03, 0]} material={m.iron}>
          <cylinderGeometry args={[0.16, 0.14, 0.06, 32, 1, true]} />
        </mesh>
        <mesh position={[0, 0.005, 0]} rotation={[-PI / 2, 0, 0]} material={m.iron}>
          <circleGeometry args={[0.14, 32]} />
        </mesh>
        {[
          [0.04, 0.03],
          [-0.05, 0.01],
          [0.0, -0.06],
          [-0.03, 0.07],
        ].map(([px, pz], i) => (
          <mesh key={i} position={[px, 0.025, pz]} scale={[1, 0.45, 1]} material={i % 2 ? m.crust : m.tomato}>
            <sphereGeometry args={[0.035, 12, 10]} />
          </mesh>
        ))}
        <mesh position={[-0.26, 0.05, 0.1]} rotation={[0, -0.55, PI / 2 - 0.12]} material={m.black}>
          <cylinderGeometry args={[0.014, 0.016, 0.24, 10]} />
        </mesh>
      </group>
      {/* Saucepan (front right) */}
      <group position={[0.5, 0.95, -0.76]}>
        <mesh position={[0, 0.07, 0]} material={m.copper}>
          <cylinderGeometry args={[0.11, 0.11, 0.14, 32, 1, true]} />
        </mesh>
        <mesh position={[0, 0.1, 0]} rotation={[-PI / 2, 0, 0]} material={m.tomato}>
          <circleGeometry args={[0.105, 32]} />
        </mesh>
        <mesh position={[0.22, 0.12, 0.04]} rotation={[0, 0.3, PI / 2 - 0.08]} material={m.copper}>
          <cylinderGeometry args={[0.012, 0.012, 0.22, 8]} />
        </mesh>
      </group>
    </group>
  );
}

function Hood({ m }: { m: Mats }) {
  return (
    <group position={[0, 0, -0.88]}>
      <group position={[0, 2.37, 0]} scale={[1.46, 1, 0.64]}>
        <mesh rotation={[0, PI / 4, 0]} material={m.steelDark}>
          <cylinderGeometry args={[0.52, 0.96, 0.42, 4, 1, true]} />
        </mesh>
      </group>
      <Box args={[2.0, 0.07, 0.88]} position={[0, 2.13, 0]} material={m.steelTop} />
      <Box args={[0.55, 1.4, 0.36]} position={[0, 3.25, -0.1]} material={m.steelDark} />
      {/* LED strip under the hood */}
      <mesh position={[0, 2.093, 0.3]} rotation={[PI / 2, 0, 0]} material={m.led}>
        <planeGeometry args={[1.7, 0.05]} />
      </mesh>
    </group>
  );
}

function Shelf({ x, y, width, m }: { x: number; y: number; width: number; m: Mats }) {
  return (
    <group>
      <Box args={[width, 0.03, 0.3]} position={[x, y, -1.14]} material={m.steelTop} />
      {[-1, 1].map((s) => (
        <Box key={s} args={[0.02, 0.16, 0.24]} position={[x + s * (width / 2 - 0.12), y - 0.09, -1.17]} material={m.steelDark} />
      ))}
    </group>
  );
}

function Jar({ position, fill, m }: { position: V3; fill: MeshStandardMaterial; m: Mats }) {
  return (
    <group position={position}>
      <mesh position={[0, 0.075, 0]} material={fill}>
        <cylinderGeometry args={[0.05, 0.05, 0.15, 20]} />
      </mesh>
      <mesh position={[0, 0.165, 0]} material={m.steelTop}>
        <cylinderGeometry args={[0.052, 0.052, 0.03, 20]} />
      </mesh>
    </group>
  );
}

function PrepStation({ m }: { m: Mats }) {
  return (
    <group>
      <Counter x={-1.78} width={1.84} m={m} />
      {/* Cutting board, tomatoes, knife */}
      <Box args={[0.62, 0.035, 0.4]} position={[-1.55, 0.918, -0.85]} material={m.wood} rotation={[0, 0.08, 0]} />
      {[
        [-1.42, -0.92],
        [-1.34, -0.82],
        [-1.47, -0.78],
      ].map(([tx, tz], i) => (
        <mesh key={i} position={[tx, 0.975, tz]} material={m.tomato}>
          <sphereGeometry args={[0.045, 16, 12]} />
        </mesh>
      ))}
      <mesh position={[-1.66, 0.94, -0.84]} scale={[1, 0.35, 1]} rotation={[0, 0.2, 0]} material={m.tomato}>
        <sphereGeometry args={[0.045, 16, 12, 0, PI]} />
      </mesh>
      <Box args={[0.26, 0.006, 0.04]} position={[-1.73, 0.94, -0.74]} rotation={[0, -0.35, 0]} material={m.steelTop} />
      <Box args={[0.12, 0.022, 0.028]} position={[-1.9, 0.945, -0.66]} rotation={[0, -0.35, 0]} material={m.black} />
      {/* Bowl of greens */}
      <group position={[-2.2, 0.9, -0.95]}>
        <mesh position={[0, 0.07, 0]} rotation={[PI, 0, 0]} material={m.steelTop}>
          <sphereGeometry args={[0.16, 28, 14, 0, PI * 2, 0, PI / 2]} />
        </mesh>
        {Array.from({ length: 9 }, (_, i) => (
          <mesh
            key={i}
            position={[Math.cos(i * 2.4) * 0.08, 0.08 + (i % 3) * 0.015, Math.sin(i * 2.4) * 0.08]}
            material={m.greens}
          >
            <icosahedronGeometry args={[0.045, 0]} />
          </mesh>
        ))}
      </group>
      {/* Hotel pans */}
      {[-2.45, -2.0].map((px) => (
        <group key={px} position={[px, 0.9, -0.66]}>
          <Box args={[0.3, 0.05, 0.2]} position={[0, 0.025, 0]} material={m.steel} />
        </group>
      ))}
      {/* Wall shelves */}
      <Shelf x={-1.78} y={1.5} width={1.6} m={m} />
      <Shelf x={-1.78} y={1.95} width={1.6} m={m} />
      {[m.jarAmber, m.jarRed, m.jarGreen, m.jarCream, m.jarAmber, m.jarGreen].map((fill, i) => (
        <Jar key={i} position={[-2.38 + i * 0.2, 1.515, -1.12]} fill={fill} m={m} />
      ))}
      {[0, 1, 2, 3].map((i) => (
        <mesh key={i} position={[-1.15, 1.53 + i * 0.022, -1.12]} material={m.ceramic}>
          <cylinderGeometry args={[0.12, 0.1, 0.02, 28]} />
        </mesh>
      ))}
      <mesh position={[-2.25, 2.11, -1.12]} material={m.steel}>
        <cylinderGeometry args={[0.14, 0.14, 0.3, 28]} />
      </mesh>
      <Box args={[0.34, 0.12, 0.22]} position={[-1.75, 2.025, -1.12]} material={m.steel} />
      <Box args={[0.34, 0.12, 0.22]} position={[-1.35, 2.025, -1.12]} material={m.steel} />
      {/* Copper pans on a rail */}
      <mesh position={[-1.78, 2.42, -1.2]} rotation={[0, 0, PI / 2]} material={m.steelTop}>
        <cylinderGeometry args={[0.012, 0.012, 1.5, 10]} />
      </mesh>
      {[0.15, 0.13, 0.11, 0.09].map((r, i) => (
        <group key={r} position={[-2.35 + i * 0.36, 2.42, -1.17]}>
          <Box args={[0.02, 0.16, 0.012]} position={[0, -0.09, 0]} material={m.copper} />
          <mesh position={[0, -0.17 - r, 0]} rotation={[PI / 2, 0, 0]} material={m.copper}>
            <cylinderGeometry args={[r, r, 0.03, 32]} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

function HeatLamp({ x, m }: { x: number; m: Mats }) {
  const light = useRef<PointLight>(null);
  useFrame(({ clock }) => {
    if (light.current) light.current.intensity = 2.4 + Math.sin(clock.elapsedTime * 1.3 + x) * 0.25;
  });
  return (
    <group position={[x, 0, -0.82]}>
      <mesh position={[0, 2.25, 0]} material={m.steelDark}>
        <cylinderGeometry args={[0.008, 0.008, 0.9, 8]} />
      </mesh>
      <mesh position={[0, 1.72, 0]} material={m.steelTop}>
        <coneGeometry args={[0.16, 0.2, 32, 1, true]} />
      </mesh>
      <mesh position={[0, 1.67, 0]} material={m.bulb}>
        <sphereGeometry args={[0.05, 16, 12]} />
      </mesh>
      <pointLight ref={light} position={[0, 1.6, 0]} color="#ff8a33" intensity={2.4} distance={1.8} decay={2} />
    </group>
  );
}

function Plate({ x, variant, m }: { x: number; variant: number; m: Mats }) {
  return (
    <group position={[x, 0.9, -0.8]}>
      <mesh position={[0, 0.012, 0]} material={m.ceramic}>
        <cylinderGeometry args={[0.13, 0.1, 0.024, 32]} />
      </mesh>
      {variant === 0 ? (
        <>
          <mesh position={[0, 0.045, 0]} rotation={[0, 0.4, PI / 2]} material={m.crust}>
            <capsuleGeometry args={[0.03, 0.11, 6, 12]} />
          </mesh>
          <mesh position={[0.06, 0.035, 0.05]} material={m.greens}>
            <icosahedronGeometry args={[0.025, 0]} />
          </mesh>
          <mesh position={[-0.05, 0.03, 0.06]} scale={[1, 0.5, 1]} material={m.jarCream}>
            <sphereGeometry args={[0.03, 12, 8]} />
          </mesh>
        </>
      ) : (
        <>
          {[0, 1, 2].map((i) => (
            <mesh key={i} position={[Math.cos(i * 2.1) * 0.04, 0.04, Math.sin(i * 2.1) * 0.04]} material={i ? m.tomato : m.sauce}>
              <sphereGeometry args={[0.03, 12, 10]} />
            </mesh>
          ))}
          <mesh position={[0, 0.06, 0]} material={m.greens}>
            <icosahedronGeometry args={[0.02, 0]} />
          </mesh>
        </>
      )}
    </group>
  );
}

function Pass({ m }: { m: Mats }) {
  return (
    <group>
      <Counter x={1.78} width={1.84} m={m} />
      <Plate x={1.3} variant={0} m={m} />
      <Plate x={1.72} variant={1} m={m} />
      <Plate x={2.14} variant={0} m={m} />
      <HeatLamp x={1.45} m={m} />
      <HeatLamp x={2.05} m={m} />
      {/* Ticket rail */}
      <Box args={[1.6, 0.03, 0.04]} position={[1.78, 1.38, -1.26]} material={m.steelTop} />
      {[1.12, 1.36, 1.58, 1.84, 2.1].map((tx, i) => (
        <mesh key={tx} position={[tx, 1.29, -1.235]} rotation={[0, 0, (i % 2 ? 1 : -1) * 0.04]} material={m.paper}>
          <planeGeometry args={[0.1, 0.16]} />
        </mesh>
      ))}
      {/* Shelf with plate stacks */}
      <Shelf x={1.78} y={1.95} width={1.6} m={m} />
      {[1.25, 1.55].map((px) =>
        [0, 1, 2, 3, 4].map((i) => (
          <mesh key={`${px}-${i}`} position={[px, 1.975 + i * 0.022, -1.12]} material={m.ceramic}>
            <cylinderGeometry args={[0.12, 0.1, 0.02, 28]} />
          </mesh>
        )),
      )}
      <Box args={[0.36, 0.14, 0.22]} position={[2.05, 2.035, -1.12]} material={m.steel} />
      <Box args={[0.36, 0.14, 0.22]} position={[2.05, 2.18, -1.12]} material={m.steel} />
    </group>
  );
}

function Fridge({ m }: { m: Mats }) {
  return (
    <group position={[-3.15, 0, -0.9]}>
      <Box args={[0.78, 2.1, 0.76]} position={[0, 1.05, 0]} material={m.steel} />
      <Box args={[0.64, 1.7, 0.02]} position={[0, 1.15, 0.385]} material={m.fridgeGlass} />
      <mesh position={[0.27, 1.15, 0.43]} material={m.steelTop}>
        <cylinderGeometry args={[0.012, 0.012, 0.6, 8]} />
      </mesh>
    </group>
  );
}

/* ------------------------------------------------------------------ */
/* Atmosphere                                                          */
/* ------------------------------------------------------------------ */

const STEAM_COUNT = 10;

function Steam() {
  const texture = useMemo(() => steamTexture(), []);
  const sprites = useRef<(Sprite | null)[]>([]);
  const seeds = useMemo(() => Array.from({ length: STEAM_COUNT }, (_, i) => ({ phase: i / STEAM_COUNT, drift: Math.random() * PI * 2 })), []);
  useEffect(() => () => texture.dispose(), [texture]);

  useFrame(({ clock }) => {
    const t = clock.elapsedTime * 0.16;
    sprites.current.forEach((sprite, i) => {
      if (!sprite) return;
      const { phase, drift } = seeds[i];
      const p = (t + phase) % 1;
      sprite.position.set(Math.sin(p * 4 + drift) * 0.08, 1.32 + p * 0.95, -1.08 + Math.cos(p * 3 + drift) * 0.05);
      sprite.scale.setScalar(0.18 + p * 0.5);
      (sprite.material as SpriteMaterial).opacity = Math.sin(p * PI) * 0.32;
    });
  });

  return (
    <group>
      {seeds.map((_, i) => (
        <sprite key={i} ref={(node) => void (sprites.current[i] = node)}>
          <spriteMaterial map={texture} transparent depthWrite={false} color="#e8e4de" opacity={0} />
        </sprite>
      ))}
    </group>
  );
}

function FireGlow() {
  const light = useRef<PointLight>(null);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    if (light.current) light.current.intensity = 3.2 + Math.sin(t * 7) * 0.35 + Math.sin(t * 17) * 0.2;
  });
  return <pointLight ref={light} position={[0, 1.15, -0.85]} color={ORANGE} intensity={3.2} distance={3.2} decay={1.6} />;
}

/* ------------------------------------------------------------------ */
/* Camera rig: dolly-in entrance, pointer parallax, slow sway          */
/* ------------------------------------------------------------------ */

const BASE = new Vector3(1.35, 2.05, 4.35);
const TARGET = new Vector3(-0.05, 1.12, -0.75);

function CameraRig({ pointer }: { pointer: MutableRefObject<PointerState> }) {
  const camera = useThree((state) => state.camera);
  const start = useRef<number | null>(null);
  const goal = useMemo(() => new Vector3(), []);

  useFrame(({ clock }, delta) => {
    const t = clock.elapsedTime;
    if (start.current === null) start.current = t;
    const intro = MathUtils.clamp((t - start.current) / 2.6, 0, 1);
    const ease = 1 - Math.pow(1 - intro, 3);
    goal.set(
      BASE.x + pointer.current.x * 0.32 + Math.sin(t * 0.17) * 0.1 + (1 - ease) * 0.9,
      BASE.y - pointer.current.y * 0.14 + Math.sin(t * 0.23) * 0.04 + (1 - ease) * 0.35,
      BASE.z + (1 - ease) * 1.6,
    );
    const k = intro < 1 ? 1 : 1 - Math.exp(-delta * 2.2);
    camera.position.lerp(goal, k);
    camera.lookAt(TARGET);
  });
  return null;
}

function ReadySignal({ onReady }: { onReady: () => void }) {
  const frames = useRef(0);
  useFrame(() => {
    frames.current += 1;
    if (frames.current === 4) onReady();
  });
  return null;
}

/* ------------------------------------------------------------------ */

function Kitchen({ pointer, onReady }: Omit<SceneProps, "active">) {
  const m = useMaterials();
  return (
    <>
      <color attach="background" args={["#08090c"]} />
      <fog attach="fog" args={["#08090c", 6.5, 12]} />

      <ambientLight intensity={0.12} />
      <hemisphereLight args={["#ffdcc0", "#08090c", 0.35]} />
      <spotLight position={[2.5, 4.6, 3.2]} angle={0.55} penumbra={0.9} intensity={30} color="#fff1e2" decay={2} />
      <spotLight position={[0, 2.05, -0.62]} angle={0.95} penumbra={0.85} intensity={9} color="#ffe3c4" decay={2} />
      <directionalLight position={[-4, 3, 1.5]} intensity={0.45} color="#9fb4d8" />
      <FireGlow />

      {/* Room */}
      <mesh position={[0, 0, 0]} rotation={[-PI / 2, 0, 0]} material={m.floor}>
        <planeGeometry args={[16, 10]} />
      </mesh>
      <mesh position={[0, 2.1, -1.3]}>
        <planeGeometry args={[10, 4.2]} />
        <meshStandardMaterial map={m.tiles} roughness={0.35} metalness={0.15} />
      </mesh>

      <PrepStation m={m} />
      <Range m={m} />
      <Hood m={m} />
      <Pass m={m} />
      <Fridge m={m} />
      <Steam />

      <ContactShadows position={[0, 0.002, -0.4]} scale={9} far={1.6} blur={2.4} opacity={0.65} resolution={512} frames={1} />
      <Environment resolution={256} frames={1}>
        <Lightformer form="rect" intensity={1.3} position={[0, 5, 0]} rotation-x={PI / 2} scale={[8, 3, 1]} />
        <Lightformer form="rect" intensity={1.2} color="#ffd2ad" position={[5, 2, 2]} rotation-y={-PI / 2} scale={[4, 2, 1]} />
        <Lightformer form="rect" intensity={1.6} color={ORANGE} position={[-5, 1.5, 1]} rotation-y={PI / 2} scale={[3, 1, 1]} />
        <Lightformer form="ring" intensity={0.8} color="#ffffff" position={[0, 2, 6]} scale={2} />
      </Environment>

      <CameraRig pointer={pointer} />
      <ReadySignal onReady={onReady} />
    </>
  );
}

export default function KitchenScene({ pointer, active, onReady }: SceneProps) {
  return (
    <Canvas
      frameloop={active ? "always" : "never"}
      dpr={[1, 1.5]}
      camera={{ position: [BASE.x + 0.9, BASE.y + 0.35, BASE.z + 1.6], fov: 36, near: 0.1, far: 30 }}
      gl={{ antialias: true, powerPreference: "high-performance", alpha: false }}
    >
      <Kitchen pointer={pointer} onReady={onReady} />
    </Canvas>
  );
}
