// The Phase 1 grey room: a movement and gunnery gym. One hall, 90 x 50 m under a 26 m ceiling, laid out as a ring
// so every apparatus is a stretch of one flowing lap, with the grapple field in the middle of it.
//
// Plan (north is -Z and up the page, east is +X; 2 m per column, 4 m per row):
//
//        x -45      -30           -4    4                 18  23        37    45
//   z -25 +----------PPPPPPPPPPPPP-----PPPPPPPPPPPPPPPPPPP----+----------+------+
//         | landing  <   P3    <  wall-run trench  <  P1   <  | < slide  |      |
//   z -16 |\  v  /# rrr.....PPPPPPPPPPPPP....................| < ramp   | deck |
//         | \ v / #              P2        :spine beam y20   +----------+ y 5  |
//   z  -7 |  surf #   G1 o-------o G2 o-------o G3 o-------o            #|   ^  |
//         | \ v / #      |  y10  |    |  y13  |    |  y16  |         RJ ##   ^  |
//         |  pair #      o       o    o       o    o       o      ledge ##   ^  |
//   z   7 |   v   #                                             +------+ |   ^  |
//         | /   \ #  R1 >  t8      t20                t45  |back| kill | |   ^  |
//   z  11 |/  v  \#     range                              |stop| pit  | |   ^  |
//   z  15 |   v                                                 +------+--+     |
//         |   S0 >  >  >  >  >  the straight, 66 m  >  >  >  >  >|1.4|3.7 |  ^  |
//   z  25 +------------------------------------------------------+---+----+-----+
//
// The lap, always turning left: east down the straight, up the mantle steps (1.4 m, then 2.3 m, then 1.3 m) to the
// deck, north along it, west down the slide ramp, across the trench on three alternating wall-run panels, south
// through the surf pair, and back to the start. A fall in the trench costs a tier, not the run: its west end is a
// ramp. Two trusses and the spine beam cross the hall for the grapple; the three gantries step up toward the deck.

import { boxBrush, buildCollision, prismBrush, wedgeBrush } from './collide.ts'
import type { Vec3 } from './math.ts'
import { v3 } from './math.ts'
import type { Brush, Level, SpawnPoint } from './types.ts'
import { SURF_NOWALLRUN } from './types.ts'

// The grey room's palette. The level only promises what each index means; the renderer owns the look.
export const MAT_FLOOR = 0
export const MAT_WALL = 1
export const MAT_TRIM = 2 // steps, ramps, edges: the things you run on that are not plain floor
export const MAT_ACCENT = 3 // goals and hazards: the surf pair, the rocket-jump ledge, the pit's parapet
export const MAT_PANEL = 4 // wall-run panels
export const MAT_BEAM = 5 // grapple beams

export const GYM_SPAWN_STRAIGHT = 0
export const GYM_SPAWN_RANGE = 1
export const GYM_SPAWN_RAMP = 2
export const GYM_SPAWN_FIELD = 3

export const GYM_TARGET_8M = 0
export const GYM_TARGET_20M = 1
export const GYM_TARGET_45M = 2

// ---- dimensions (meters) -----------------------------------------------------------------------------------------

const HALF_X = 45
const HALF_Z = 25
const CEILING_Y = 26
const SHELL = 1 // wall and ceiling thickness
const FLOOR_BOTTOM_Y = -4 // the floor is a thick slab, so the trench has walls without building them

// The straight: the south lane, from the start pad to the first step.
const LANE_Z = 15 // north edge of the straight
const START_X = -41
const STRAIGHT_Z = 20

// The mantle steps at the east end of the straight, and the deck they climb to. The rises are FEEL 1.4's bands: a
// mantle from a jump, the tallest mantle a single jump reaches, and the reach limit itself.
const STEP_A_X = 25
const STEP_B_X = 31
const DECK_X = 37
const STEP_A_Y = 1.4
const STEP_B_Y = STEP_A_Y + 2.3
const DECK_Y = 5
const DECK_EDGE = 0.6 // trim strip along the deck's west lip

// The slide ramp: 14 m of run for 5 m of drop is 19.7 degrees. A slide leaves the crest, lands a third of the way
// down with the slope turning its fall into speed, and comes off the foot at 15 m/s.
const NORTH_LANE_Z = -16 // south edge of the north lane
const RAMP_FOOT_X = 23

// The wall-run trench. Panel faces are 8 m apart; a kick alone crosses 5.3 m (FEEL 1.3), so each crossing is a kick
// and a double jump, and at the 16 m/s of a kick chain it comes down 15 m further along the lane: that is how far
// each panel reaches past the end of the one before. The north panels are set into the hall's own wall, flush: a
// slide that hugs the wall off the ramp meets no edge on its way to the first one. The south panel stands in the
// trench with its ends cut back at 45 degrees for the same reason.
const TRENCH_X0 = -30
const TRENCH_X1 = 18
const TRENCH_Y = -3
const PANEL_TOP_Y = 7
const PANEL_1_X0 = 4 // north side
const PANEL_1_X1 = 22 // starts 4 m before the lip, so the jump onto it can be early
const PANEL_2_X0 = -16 // south side, foot of the slab: its face is a meter shorter at each end
const PANEL_2_X1 = 10
const PANEL_2_THICK = 1
const PANEL_3_X0 = TRENCH_X0 // north side
const PANEL_3_X1 = -4
const TRENCH_RAMP_X = -22 // the way out: 8 m of ramp up to the landing

// The surf pair: two slopes of 55 degrees facing each other across a 3 m valley, along the west wall. They start
// at the north lane's edge, because the kick off the last panel arrives there 4 m up and bending south: over the
// east slope's crest and down between the two, not into the blunt end of one.
const SURF_ANGLE = (55 * Math.PI) / 180
const SURF_RISE = 6
const SURF_RUN = SURF_RISE / Math.tan(SURF_ANGLE)
const SURF_VALLEY = 3
const SURF_Z0 = NORTH_LANE_Z
const SURF_Z1 = 11
const SURF_WEST_X = -HALF_X + SURF_RUN // foot of the west slope
const SURF_EAST_X = SURF_WEST_X + SURF_VALLEY // foot of the east slope

// The grapple field: three gantries stepping up toward the deck, two trusses and a spine from wall to wall.
const GANTRY_X = [-18, 0, 18]
const GANTRY_Y = [9, 12, 15] // pillar tops; the beam sits on them
const GANTRY_Z0 = -10
const GANTRY_Z1 = 3
const PILLAR_HALF = 1
const GANTRY_OVERHANG = 2 // the beam runs on past its pillars, so its ends can be hooked from either lane
const BEAM_HALF = 0.5
const TRUSS_X = 27
const TRUSS_Y = 13
const SPINE_Z = -3.5
const SPINE_Y = 20

// The range: a strip beside the straight. Distances are from the eye of someone standing on the range spawn.
const RANGE_X = -31.5
const RANGE_Z = 11
const BACKSTOP_X = 17
const TARGET_HOVER_Y = 1.1 // bottom of the drone: its center sits at eye height

// The rocket-jump ledge: a block as tall as the deck, standing out from its face.
const LEDGE_X = 33
const LEDGE_HALF_Z = 5

// The kill pit, behind a parapet you have to mean to jump: between the backstop and the steps, clear of the drop
// off step B and the deck lip.
const PIT_X0 = 19
const PIT_X1 = 23
const PIT_Z0 = 7
const PIT_Z1 = 13
const PIT_BOTTOM_Y = -14
const PIT_RIM = 0.5
const PARAPET_Y = 0.9
const KILL_Y = -9

const EAST = -Math.PI / 2
const WEST = Math.PI / 2

function shell(b: Brush[]): void {
    const x = HALF_X
    const z = HALF_Z
    const top = CEILING_Y
    const y = FLOOR_BOTTOM_Y
    b.push(boxBrush(-x - SHELL, y, -z - SHELL, -x, top, z + SHELL, MAT_WALL))
    b.push(boxBrush(x, y, -z - SHELL, x + SHELL, top, z + SHELL, MAT_WALL))
    b.push(boxBrush(-x, y, z, x, top, z + SHELL, MAT_WALL))
    b.push(boxBrush(-x - SHELL, top, -z - SHELL, x + SHELL, top + SHELL, z + SHELL, MAT_WALL))
    // The north wall, west to east, with the two north panels set into it. The stretch between them cannot be
    // run: a run that could carry on down the bare wall would skip the alternation the trench is there to teach.
    const n0 = -z - SHELL
    b.push(boxBrush(-x, y, n0, PANEL_3_X0, top, -z, MAT_WALL))
    b.push(boxBrush(PANEL_3_X0, y, n0, PANEL_3_X1, PANEL_TOP_Y, -z, MAT_PANEL))
    b.push(boxBrush(PANEL_3_X0, PANEL_TOP_Y, n0, PANEL_3_X1, top, -z, MAT_WALL))
    b.push(boxBrush(PANEL_3_X1, y, n0, PANEL_1_X0, top, -z, MAT_WALL, SURF_NOWALLRUN))
    b.push(boxBrush(PANEL_1_X0, y, n0, PANEL_1_X1, PANEL_TOP_Y, -z, MAT_PANEL))
    b.push(boxBrush(PANEL_1_X0, PANEL_TOP_Y, n0, PANEL_1_X1, top, -z, MAT_WALL))
    b.push(boxBrush(PANEL_1_X1, y, n0, x, top, -z, MAT_WALL))
}

function floor(b: Brush[]): void {
    const x = HALF_X
    const z = HALF_Z
    const y = FLOOR_BOTTOM_Y
    // Cut around the trench and the pit. The straight lies on one piece, so a slide down it crosses no seam.
    b.push(boxBrush(-x, y, PIT_Z1, x, 0, z, MAT_FLOOR))
    b.push(boxBrush(-x, y, PIT_Z0, PIT_X0, 0, PIT_Z1, MAT_FLOOR))
    b.push(boxBrush(PIT_X1, y, PIT_Z0, x, 0, PIT_Z1, MAT_FLOOR))
    b.push(boxBrush(-x, y, NORTH_LANE_Z, x, 0, PIT_Z0, MAT_FLOOR))
    b.push(boxBrush(-x, y, -z, TRENCH_X0, 0, NORTH_LANE_Z, MAT_FLOOR))
    b.push(boxBrush(TRENCH_X1, y, -z, x, 0, NORTH_LANE_Z, MAT_FLOOR))
    b.push(boxBrush(TRENCH_X0, y, -z, TRENCH_X1, TRENCH_Y, NORTH_LANE_Z, MAT_FLOOR))
}

function climb(b: Brush[]): void {
    const z = HALF_Z
    b.push(boxBrush(STEP_A_X, 0, LANE_Z, STEP_B_X, STEP_A_Y, z, MAT_TRIM))
    b.push(boxBrush(STEP_B_X, 0, LANE_Z, DECK_X, STEP_B_Y, z, MAT_TRIM))
    b.push(boxBrush(DECK_X, 0, -z, DECK_X + DECK_EDGE, DECK_Y, z, MAT_TRIM))
    b.push(boxBrush(DECK_X + DECK_EDGE, 0, -z, HALF_X, DECK_Y, z, MAT_FLOOR))
    b.push(boxBrush(LEDGE_X, 0, -LEDGE_HALF_Z, DECK_X, DECK_Y, LEDGE_HALF_Z, MAT_ACCENT))
}

function northLane(b: Brush[]): void {
    const z = -HALF_Z
    b.push(wedgeBrush(RAMP_FOOT_X, 0, z, DECK_X, DECK_Y, NORTH_LANE_Z, 0, MAT_TRIM))
    const back = NORTH_LANE_Z
    const face = NORTH_LANE_Z - PANEL_2_THICK
    const cut = PANEL_2_THICK
    const footprint = [PANEL_2_X0, back, PANEL_2_X1, back, PANEL_2_X1 - cut, face, PANEL_2_X0 + cut, face]
    b.push(prismBrush(footprint, TRENCH_Y, PANEL_TOP_Y, MAT_PANEL))
    b.push(wedgeBrush(TRENCH_X0, TRENCH_Y, z, TRENCH_RAMP_X, 0, NORTH_LANE_Z, 1, MAT_TRIM))
}

function surfPair(b: Brush[]): void {
    b.push(wedgeBrush(-HALF_X, 0, SURF_Z0, SURF_WEST_X, SURF_RISE, SURF_Z1, 1, MAT_ACCENT))
    b.push(wedgeBrush(SURF_EAST_X, 0, SURF_Z0, SURF_EAST_X + SURF_RUN, SURF_RISE, SURF_Z1, 0, MAT_ACCENT))
}

function grappleField(b: Brush[]): void {
    for (let i = 0; i < GANTRY_X.length; i++) {
        const x = GANTRY_X[i]
        const y = GANTRY_Y[i]
        const p = PILLAR_HALF
        const o = PILLAR_HALF + GANTRY_OVERHANG
        b.push(boxBrush(x - p, 0, GANTRY_Z0 - p, x + p, y, GANTRY_Z0 + p, MAT_WALL))
        b.push(boxBrush(x - p, 0, GANTRY_Z1 - p, x + p, y, GANTRY_Z1 + p, MAT_WALL))
        b.push(boxBrush(x - BEAM_HALF, y, GANTRY_Z0 - o, x + BEAM_HALF, y + 1, GANTRY_Z1 + o, MAT_BEAM))
    }
    const z = HALF_Z
    b.push(boxBrush(-TRUSS_X - 1, TRUSS_Y, -z, -TRUSS_X, TRUSS_Y + 1, z, MAT_BEAM))
    b.push(boxBrush(TRUSS_X, TRUSS_Y, -z, TRUSS_X + 1, TRUSS_Y + 1, z, MAT_BEAM))
    b.push(boxBrush(-HALF_X, SPINE_Y, SPINE_Z - BEAM_HALF, HALF_X, SPINE_Y + 1, SPINE_Z + BEAM_HALF, MAT_BEAM))
}

function range(b: Brush[]): void {
    b.push(boxBrush(BACKSTOP_X, 0, PIT_Z0, BACKSTOP_X + 1, 6, LANE_Z, MAT_WALL))
}

function killPit(b: Brush[]): void {
    const r = PIT_RIM
    // The same ring twice: a parapet above the floor, and a shaft below it so the pit reads as bottomless.
    for (let i = 0; i < 2; i++) {
        const y0 = i === 0 ? 0 : PIT_BOTTOM_Y
        const y1 = i === 0 ? PARAPET_Y : FLOOR_BOTTOM_Y
        const mat = i === 0 ? MAT_ACCENT : MAT_WALL
        b.push(boxBrush(PIT_X0 - r, y0, PIT_Z0 - r, PIT_X0, y1, PIT_Z1 + r, mat))
        b.push(boxBrush(PIT_X1, y0, PIT_Z0 - r, PIT_X1 + r, y1, PIT_Z1 + r, mat))
        b.push(boxBrush(PIT_X0, y0, PIT_Z0 - r, PIT_X1, y1, PIT_Z0, mat))
        b.push(boxBrush(PIT_X0, y0, PIT_Z1, PIT_X1, y1, PIT_Z1 + r, mat))
    }
}

/** A range target `distM` from the range spawn's eye and `offsetZ` to the side, so the three never line up. */
function rangeTarget(distM: number, offsetZ: number): Vec3 {
    return v3(RANGE_X + Math.sqrt(distM * distM - offsetZ * offsetZ), TARGET_HOVER_Y, RANGE_Z + offsetZ)
}

/** The Phase 1 gym. Deterministic: every call builds the same level. */
export function buildGym(): Level {
    const brushes: Brush[] = []
    shell(brushes)
    floor(brushes)
    climb(brushes)
    northLane(brushes)
    surfPair(brushes)
    grappleField(brushes)
    range(brushes)
    killPit(brushes)

    const spawns: SpawnPoint[] = [
        { pos: v3(START_X, 0, STRAIGHT_Z), yaw: EAST }, // the straight ahead, the range to the left
        { pos: v3(RANGE_X, 0, RANGE_Z), yaw: EAST }, // the firing line
        { pos: v3(43.5, DECK_Y, -20.5), yaw: WEST }, // top of the slide ramp, the trench beyond it
        { pos: v3(-28, 0, -3.5), yaw: EAST }, // facing the gantries, under the west truss
    ]

    const targetSpawns: Vec3[] = [
        rangeTarget(8, -1.5),
        rangeTarget(20, 0),
        rangeTarget(45, 1.5),
        // Along the lap, each off the running line and above head height: shot on the move, never run into.
        v3(-8, 2.6, 23.2), // by the south wall, halfway down the straight
        v3(42.6, DECK_Y + 2.4, 4), // over the deck
        v3(-3, 4.6, -21), // in the middle of the trench, between the second and third panel
        v3(-HALF_X + SURF_RUN + SURF_VALLEY / 2, 4.2, 15), // past the mouth of the surf pair
        v3(9, 17.2, -7), // high in the grapple field: a Lance shot from the ground, a Kickshot from the rope
    ]

    return {
        name: 'gym',
        brushes,
        col: buildCollision(brushes),
        mins: v3(-HALF_X - SHELL, PIT_BOTTOM_Y, -HALF_Z - SHELL),
        maxs: v3(HALF_X + SHELL, CEILING_Y + SHELL, HALF_Z + SHELL),
        killY: KILL_Y,
        spawns,
        targetSpawns,
    }
}
