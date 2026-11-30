import assert from "node:assert/strict";
import { test } from "node:test";
import {
  HitchLog,
  STREAM_BUDGET_MS,
  compileShareMs,
  isHitch,
  otherMs,
  streamMs,
} from "./technique.ts";

const calm = { frameMs: 16.7, decodeMs: 0, uploadMs: 1.5, compileMs: 0 };

test("a hitch is streaming work over budget, however long the frame was", () => {
  assert.equal(isHitch(calm), false);
  assert.equal(
    isHitch({ ...calm, frameMs: 200 }),
    false,
    "a slow frame with little streaming work",
  );
  assert.equal(isHitch({ ...calm, decodeMs: 6 }), true);
  assert.equal(isHitch({ ...calm, uploadMs: STREAM_BUDGET_MS }), false, "exactly on budget passes");
  assert.equal(
    isHitch({ ...calm, uploadMs: 2, decodeMs: 1.5, compileMs: 1 }),
    true,
    "causes add up",
  );
});

test("the parts of a frame add up to the frame", () => {
  const cost = { frameMs: 40, decodeMs: 12, uploadMs: 5, compileMs: 9 };
  assert.equal(streamMs(cost), 26);
  assert.equal(otherMs(cost), 14);
  assert.equal(otherMs({ ...cost, frameMs: 10 }), 0, "never negative");
});

test("compile cost is the render call's excess, and only on a first use", () => {
  assert.equal(compileShareMs(48, 6, 0), 0, "no new material: a slow render is not compile");
  assert.equal(compileShareMs(48, 6, 2), 42);
  assert.equal(compileShareMs(5, 6, 1), 0);
});

test("the log numbers its flags and forgets the oldest when full", () => {
  const log = new HitchLog(3);
  assert.equal(log.record(calm, 0, 0), 0);
  assert.equal(log.count, 0);
  for (let i = 1; i <= 5; i++) {
    assert.equal(log.record({ ...calm, decodeMs: 4 + i }, i * 10, -i), i);
  }
  assert.equal(log.total, 5);
  assert.equal(log.count, 3);
  assert.equal(log.firstNumber, 3);
  assert.equal(log.indexOf(2), -1, "overwritten");
  assert.equal(log.indexOf(6), -1, "not planted yet");
  const at = log.indexOf(4);
  assert.equal(log.x[at], 40);
  assert.equal(log.z[at], -4);
  assert.equal(log.decodeMs[at], 8);
  assert.ok(Math.abs(log.worstStreamMs - 10.5) < 1e-6);
  log.clear();
  assert.equal(log.count, 0);
  assert.equal(log.indexOf(4), -1);
});
