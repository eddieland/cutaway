import assert from "node:assert/strict";
import { test } from "node:test";
import { defaultPolicy, runJourney } from "@cutaway/stream";
import {
  HEADING_LEAN,
  KEEP_RADIUS_M,
  LOAD_RADIUS_M,
  applySettings,
  bandwidthBytesPerS,
  chunkInView,
} from "./technique.ts";

const healthy = {
  hysteresis: true,
  headingPriority: true,
  concurrencyCap: true,
  memoryBudgetMb: 64,
};

test("each break-it switch removes exactly one rule", () => {
  const policy = defaultPolicy();
  applySettings(policy, healthy);
  assert.equal(policy.loadRadiusM, LOAD_RADIUS_M);
  assert.equal(policy.keepRadiusM, KEEP_RADIUS_M);
  assert.equal(policy.headingWeight, HEADING_LEAN);
  assert.equal(policy.maxConcurrent, 6);
  assert.equal(policy.memoryBudgetBytes, 64 * 1024 * 1024);

  applySettings(policy, { ...healthy, hysteresis: false });
  assert.equal(policy.keepRadiusM, policy.loadRadiusM);
  assert.equal(policy.headingWeight, HEADING_LEAN);

  applySettings(policy, { ...healthy, headingPriority: false });
  assert.equal(policy.headingWeight, 0);
  assert.equal(policy.keepRadiusM, KEEP_RADIUS_M);

  applySettings(policy, { ...healthy, concurrencyCap: false });
  assert.equal(policy.maxConcurrent, Infinity);
});

test("the keep circle holds the whole load region at full lean", () => {
  assert.ok(KEEP_RADIUS_M >= LOAD_RADIUS_M / (1 - HEADING_LEAN));
});

test("the exhibit's own settings pass the journey the package promises", async () => {
  const policy = defaultPolicy();
  applySettings(policy, healthy);
  const result = await runJourney({
    path: "weave",
    seconds: 120,
    speedMPerS: 8,
    network: "4g",
    policy,
  });
  assert.equal(result.holeTicks, 0);
  assert.equal(result.stats.reloads, 0);
  assert.equal(result.stats.maxOverBudgetBytes, 0);
});

test("chunk culling keeps what is ahead and near, and drops what is behind and far", () => {
  const cos = Math.cos(0.7);
  const sin = Math.sin(0.7);
  const view = (dx: number, dz: number): boolean => chunkInView(dx, dz, 0, -1, 60, 17, cos, sin);
  assert.ok(view(0, -40), "straight ahead");
  assert.ok(view(5, 5), "underfoot, even though it is behind");
  assert.ok(!view(0, 50), "behind");
  assert.ok(!view(0, -90), "beyond the view distance");
  assert.ok(view(30, -40), "inside the cone");
  assert.ok(!view(60, -10), "well outside the cone");
  // A chunk whose centre is just outside the cone still overlaps it.
  assert.ok(view(40, -40));
});

test("the bandwidth slider doubles every two steps", () => {
  assert.equal(bandwidthBytesPerS(0), 4000);
  assert.equal(bandwidthBytesPerS(2), 8000);
  assert.equal(bandwidthBytesPerS(16), 1_024_000);
});
