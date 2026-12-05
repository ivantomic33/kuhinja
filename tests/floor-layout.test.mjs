import assert from "node:assert/strict";
import test from "node:test";
import {
  FLOOR_SEATS,
  FLOOR_SHAPES,
  chairPositions,
  clampToHall,
  duplicateTableName,
  nextTableName,
  normalizeRotation,
  tableSize,
  toFloorRoom,
  toMenu,
} from "../lib/floor/layout.ts";

test("every shape gets exactly one chair per seat, outside the table", () => {
  for (const shape of FLOOR_SHAPES) {
    for (const seats of FLOOR_SEATS) {
      const chairs = chairPositions(shape, seats);
      assert.equal(chairs.length, seats, `${shape} ${seats}`);
      const { w, h } = tableSize(shape, seats);
      for (const c of chairs) {
        const inside = shape === "round"
          ? Math.hypot(c.x, c.y) < w / 2
          : Math.abs(c.x) < w / 2 && Math.abs(c.y) < h / 2;
        assert.equal(inside, false, `${shape} ${seats} chair inside table`);
      }
    }
  }
});

test("nextTableName continues the highest T number", () => {
  assert.equal(nextTableName([]), "T1");
  assert.equal(nextTableName([{ name: "T2" }, { name: "Terasa 9" }, { name: "t7" }]), "T8");
});

test("duplicateTableName ignores case and spaces", () => {
  assert.equal(duplicateTableName([{ name: "T1" }, { name: "T2" }]), null);
  assert.equal(duplicateTableName([{ name: "Terasa 1" }, { name: " terasa 1 " }]), "terasa 1");
});

test("clampToHall snaps to the grid and stays inside", () => {
  assert.deepEqual(clampToHall(-40, 9999), { x: 0, y: 600 });
  assert.deepEqual(clampToHall(124, 356), { x: 120, y: 360 });
});

test("normalizeRotation wraps into 0..359", () => {
  assert.equal(normalizeRotation(-45), 315);
  assert.equal(normalizeRotation(360), 0);
  assert.equal(normalizeRotation(405), 45);
});

test("clampToHall respects a custom hall size", () => {
  assert.deepEqual(clampToHall(2000, 2000, { width: 1500, height: 800 }), { x: 1500, y: 800 });
});

test("toFloorRoom falls back to the default hall and drops bad elements", () => {
  assert.deepEqual(toFloorRoom(null), { width: 1000, height: 600, items: [] });
  const room = toFloorRoom({
    width: 1200,
    height: 99999,
    items: [
      { kind: "bar", x: 300, y: 100, w: 300, h: 60, rotation: 90 },
      { kind: "spaceship", x: 1, y: 1, w: 50, h: 50, rotation: 0 },
      { kind: "wall", x: 5000, y: 1, w: 300, h: 12, rotation: 0 },
      { kind: "door", x: 10, y: 10, w: 1.5, h: 14, rotation: 0 },
      null,
    ],
  });
  assert.equal(room.width, 1200);
  assert.equal(room.height, 600);
  assert.deepEqual(room.items, [{ kind: "bar", x: 300, y: 100, w: 300, h: 60, rotation: 90 }]);
});

test("toMenu keeps valid dishes and drops bad ones", () => {
  assert.deepEqual(toMenu(null), []);
  assert.deepEqual(
    toMenu([
      { name: " Pljeskavica ", price: 650 },
      { name: "", price: 100 },
      { name: "Supa", price: -1 },
      { name: "Pita", price: "200" },
      { name: "Kafa", price: 0 },
    ]),
    [{ name: "Pljeskavica", price: 650 }, { name: "Kafa", price: 0 }],
  );
});
