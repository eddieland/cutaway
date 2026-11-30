import assert from "node:assert/strict";
import { test } from "node:test";
import { createRng } from "@cutaway/core";
import { ISLAND_KINDS, ISLAND_RADIUS_M, layoutIsland } from "./layout.ts";
import { createLesson } from "./lesson.ts";
import { lessonProblems } from "@cutaway/core";
import { countInsideLens, insideLens } from "./technique.ts";

test("circle, wipe, full and off each answer the per-pixel question", () => {
  const at = { x: 100, y: 100, radius: 50 };
  assert.ok(insideLens({ ...at, mode: "circle" }, 120, 120));
  assert.ok(!insideLens({ ...at, mode: "circle" }, 160, 100));
  assert.ok(insideLens({ ...at, mode: "wipe" }, 20, 900));
  assert.ok(!insideLens({ ...at, mode: "wipe" }, 101, 0));
  assert.ok(insideLens({ ...at, mode: "full" }, 9999, 9999));
  assert.ok(!insideLens({ ...at, mode: "off" }, 100, 100));
});

test("counting skips points behind the camera", () => {
  const points = new Float32Array([100, 100, 110, 90, 400, 400, Number.NaN, Number.NaN]);
  assert.equal(countInsideLens({ mode: "circle", x: 100, y: 100, radius: 50 }, points, 4), 2);
  assert.equal(countInsideLens({ mode: "full", x: 0, y: 0, radius: 0 }, points, 4), 3);
});

test("the island is the same for the same seed and stays on its disc", () => {
  const a = layoutIsland(createRng(1));
  const b = layoutIsland(createRng(1));
  assert.deepEqual(a.x, b.x);
  assert.equal(a.kindStart[ISLAND_KINDS.length], a.count);
  for (let i = 0; i < a.count; i++) {
    assert.ok(Math.hypot(a.x[i] ?? 0, a.z[i] ?? 0) < ISLAND_RADIUS_M);
  }
});

test("the script follows the caption rules", () => {
  assert.deepEqual(
    lessonProblems(createLesson({ observing: () => false, batching: () => true })),
    [],
  );
});
