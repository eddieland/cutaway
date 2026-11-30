/**
 * E12 The Conveyor: world streaming.
 *
 * Load what you are about to need, keep what you might return to, drop the rest.
 *
 * The rules themselves are reusable, so they live in a package, and that is the page to
 * read first: packages/stream/src/policy.ts. It is short. In brief:
 *
 *   effective distance = distance * (1 - lean * cos(angle from your direction of travel))
 *
 *   effective distance <= load radius   request the chunk
 *   plain distance     <= keep radius   let it stay
 *   otherwise                           drop it, and abort its request if one is in flight
 *
 *   start requests nearest (effective) first, at most `maxConcurrent` at a time,
 *   and never hold more decoded bytes than the memory budget.
 *
 * This file is the exhibit's half: which numbers it picks, and what each of its three
 * break-it switches does to them. Each switch removes exactly one rule.
 */
import type { StreamPolicy } from "@cutaway/stream";

export interface ConveyorSettings {
  /** Break-it 1. Off: one radius instead of two. */
  readonly hysteresis: boolean;
  /** Break-it 2. Off: the load region is a circle, and order is plain distance. */
  readonly headingPriority: boolean;
  /** Break-it 3. Off: every wanted chunk is requested at once. */
  readonly concurrencyCap: boolean;
  readonly memoryBudgetMb: number;
}

/** Chunks nearer than this (by effective distance) are loaded. Fog ends well inside it. */
export const LOAD_RADIUS_M = 84;
/**
 * Chunks nearer than this are kept. 1.5 times the load radius: wide enough that the load
 * region fits inside it even at full lean (84 / (1 - 0.3) = 120).
 */
export const KEEP_RADIUS_M = 126;
/** How far the load region leans toward the direction of travel at speed. */
export const HEADING_LEAN = 0.3;
/** Requests in flight at once: the number a browser allows per host over HTTP/1.1. */
export const MAX_CONCURRENT = 6;

/** Write the exhibit's settings into the streamer's policy. Called when a control changes. */
export function applySettings(policy: StreamPolicy, settings: ConveyorSettings): void {
  policy.loadRadiusM = LOAD_RADIUS_M;

  // Break it 1, no hysteresis. With keep equal to load there is no band between "load" and
  // "drop", so a chunk on the boundary is fetched, dropped and fetched again as you move.
  policy.keepRadiusM = settings.hysteresis ? KEEP_RADIUS_M : LOAD_RADIUS_M;

  // Break it 2, no heading priority. With no lean the region is a circle around you. At
  // speed, the chunk you are flying into is asked for no earlier than the one beside you.
  policy.headingWeight = settings.headingPriority ? HEADING_LEAN : 0;

  // Break it 3, no concurrency cap. Everything wanted is requested at once and shares the
  // link. Whether that hurts depends on what is scarce: see "What the journeys showed" in
  // this exhibit's NOTES.md.
  policy.maxConcurrent = settings.concurrencyCap ? MAX_CONCURRENT : Infinity;

  policy.memoryBudgetBytes = settings.memoryBudgetMb * 1024 * 1024;
}

/**
 * Should this chunk be drawn? The exhibit's own culling, kept deliberately crude so it does
 * not distract from the lesson: a chunk is drawn when its centre is within `viewM` and
 * inside a cone around the view direction, widened by the chunk's own half-diagonal.
 * (E02 does this properly, per object, with six planes.)
 *
 * `(dxM, dzM)` is the chunk centre relative to the camera; `(dirX, dirZ)` a unit vector.
 */
export function chunkInView(
  dxM: number,
  dzM: number,
  dirX: number,
  dirZ: number,
  viewM: number,
  halfDiagonalM: number,
  cosHalfAngle: number,
  sinHalfAngle: number,
): boolean {
  const distance = Math.hypot(dxM, dzM);
  if (distance > viewM + halfDiagonalM) return false;
  if (distance <= halfDiagonalM * 2) return true;
  // Signed distance from the chunk centre to the cone's surface: outside if the centre is
  // further than its own half-diagonal beyond the edge of the cone.
  const along = dxM * dirX + dzM * dirZ;
  const across = Math.abs(dxM * dirZ - dzM * dirX);
  return across * cosHalfAngle - along * sinHalfAngle <= halfDiagonalM;
}

/** Bandwidth slider positions are steps of a factor of sqrt(2), from 4 kB/s. */
export function bandwidthBytesPerS(step: number): number {
  return Math.round(4 * 2 ** (step / 2)) * 1000;
}
