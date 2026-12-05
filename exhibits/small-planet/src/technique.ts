/**
 * E6.19 Small Planet: a world on a ball, with no seam and no pinched pole.
 *
 * Every world before this one was a sheet: noise asked at (x, z). A sheet will not wrap a ball. Roll it up by
 * longitude and latitude and its left edge meets its right edge with different heights (a seam from pole to pole),
 * and its whole top row lands on one point (a pinch).
 *
 * The fix has two halves, and neither is difficult:
 *
 *   1. Never make a sheet. Ask three-dimensional noise at the point itself, on the ball's surface. The noise has
 *      no edges, so the world has none.
 *   2. The mesh still needs a grid. Take it from the six faces of a cube, each pushed out onto the ball
 *      (`core/cube-sphere.ts`). Two faces that share an edge compute the same points along it, to the bit, so they
 *      ask the noise the same question and get the same answer.
 *
 * This file builds both planets as plain arrays: positions on the ball, positions unfolded flat, and a color for
 * each cell that says how big it is. The scene only draws them.
 */
import {
    CUBE_FACES,
    LOD_RAMP,
    cubeCellAreas,
    cubePoint,
    cubeSpherePoint,
    fractalNoise2,
    fractalNoise3,
    gridLine,
    hashCell,
    hashToFloat,
    latLongCellAreas,
    latLongPoint,
    nextHash,
    writeKitSwatchUv,
} from '@cutaway/core'
import type { AreaSpread, KitSwatch } from '@cutaway/core'

/** Cells along one edge of a cube face: 6 x 48 x 48 = 13,824 cells on the planet. */
export const CELLS = 48
/** The flat map gets the same number of cells, twice as many round as from pole to pole and a bit: 192 x 72. */
export const MAP_COLUMNS = 192
export const MAP_ROWS = 72
export const RADIUS_M = 20
/** A whole unit of elevation raises the ground by this much of the radius. */
const RELIEF = 0.15
/** How many lumps of noise fit along one radius: about ten round the equator. */
const FREQUENCY = 1.7
/** The same lumps on the sheet: ten of them across its 192 columns. */
const MAP_FREQUENCY = (FREQUENCY * 2 * Math.PI) / MAP_COLUMNS
/** Five octaves at gain one half add up to at most 1.94 either way. */
const NOISE_RANGE = 1.94
/** A grid line is drawn every this many cells. */
const GRID_EVERY = 6
export const TOWNS = 7
const TOWN_TRIES = 200
/** Where a town's buildings stand, in cells from its middle. */
const TOWN_PLAN = [0, 0, 2, 0, 0, 2, -2, 1, 1, -2] as const
export const BUILDING_KINDS = 4

/**
 * The first half of the fix. Elevation at a point of the unit sphere: about -1 to 1, sea below 0, land above.
 * Nothing here knows about faces, cells or maps: the point is the only input.
 */
export function elevationAt(seed: number, x: number, y: number, z: number): number {
    return fractalNoise3(seed, x * FREQUENCY + 31.7, y * FREQUENCY + 17.3, z * FREQUENCY + 5.9, 5, 0.5) / NOISE_RANGE
}

/** What the fix replaces: elevation from a sheet of E6.2's noise, asked at a column and a row of the map. */
export function mapElevationAt(seed: number, column: number, row: number): number {
    return fractalNoise2(seed, column * MAP_FREQUENCY + 31.7, row * MAP_FREQUENCY + 17.3, 5, 0.5) / NOISE_RANGE
}

/** How far above the sea a point of elevation `e` stands, as a part of the radius. The sea is flat. */
export function reliefOf(e: number): number {
    return Math.max(0, e) * RELIEF
}

/** E6.2's colors by height, plus ice near the poles. `y` is the point's height on the unit sphere, -1 to 1. */
function bandOf(e: number, y: number): readonly [KitSwatch, number] {
    // Ice reaches further from the pole over land than over sea.
    if (Math.abs(y) > 0.86 - Math.max(0, e) * 0.5) {
        return ['white', e > 0 ? 0.05 : 0.3]
    }
    if (e < -0.12) {
        return ['water', 0.75]
    }
    if (e < 0) {
        return ['water', 0.35]
    }
    if (e < 0.035) {
        return ['sand', 0.2]
    }
    if (e < 0.16) {
        return ['grass', 0.3]
    }
    if (e < 0.28) {
        return ['forest', 0.4]
    }
    if (e < 0.4) {
        return ['rock', 0.4]
    }
    return ['white', 0.1]
}

/** One mesh's vertices: three to a triangle, nothing shared, so that every cell is flat-shaded and one color. */
export interface PlanetMesh {
    vertices: number
    /** On the ball. */
    readonly position: Float32Array
    readonly normal: Float32Array
    /** Unfolded: on its cube face, or on the flat sheet. */
    readonly flatPosition: Float32Array
    readonly flatNormal: Float32Array
    /** Into the kit's palette. */
    readonly uv: Float32Array
    /** The Lens's color: how big this cell is beside a fair share of the ball. */
    readonly lensColor: Float32Array
    /** Cell coordinates divided by `GRID_EVERY`: the material draws a line at each whole number. */
    readonly grid: Float32Array
}

export function createPlanetMesh(vertexCapacity: number): PlanetMesh {
    return {
        vertices: 0,
        position: new Float32Array(vertexCapacity * 3),
        normal: new Float32Array(vertexCapacity * 3),
        flatPosition: new Float32Array(vertexCapacity * 3),
        flatNormal: new Float32Array(vertexCapacity * 3),
        uv: new Float32Array(vertexCapacity * 2),
        lensColor: new Float32Array(vertexCapacity * 3),
        grid: new Float32Array(vertexCapacity * 2),
    }
}

/** Grid vertices of whichever mesh is being built: unit direction, elevation, ball position, flat position. */
const MAX_GRID = Math.max((CELLS + 1) * (CELLS + 1), (MAP_COLUMNS + 1) * (MAP_ROWS + 1))
const gridUnit = new Float64Array(MAX_GRID * 3)
const gridElevation = new Float64Array(MAX_GRID)
const gridBall = new Float32Array(MAX_GRID * 3)
const gridFlat = new Float32Array(MAX_GRID * 3)
const cellAreas = new Float32Array(Math.max(CELLS * CELLS, MAP_ROWS))
/** The two triangles of a cell, as corners (di, dj), wound to face outwards. */
const CORNERS = [0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1] as const

function toLinear(channel: number): number {
    const c = channel / 255
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
}

/**
 * The Lens's color for a cell of `area` on the unit sphere, where `fair` is the ball's area shared out equally:
 * pale for a cell with more than its share, through yellow and orange, to dark red for a cell squeezed to nothing.
 */
export function writeAreaColor(area: number, fair: number, out: Float32Array, at: number): void {
    const t = Math.min(1, Math.max(0, 1 - area / fair / 1.6)) * (LOD_RAMP.length - 1)
    const low = Math.min(LOD_RAMP.length - 2, Math.floor(t))
    const a = LOD_RAMP[low] ?? 0
    const b = LOD_RAMP[low + 1] ?? 0
    const mix = t - low
    for (let c = 0; c < 3; c++) {
        const shift = 16 - c * 8
        const from = toLinear((a >> shift) & 255)
        out[at + c] = from + (toLinear((b >> shift) & 255) - from) * mix
    }
}

/** The normal of triangle a, b, c of `p`, written to the same three vertices of `out`. */
function writeFaceNormal(p: Float32Array, out: Float32Array, first: number): void {
    const a = first * 3
    const ux = (p[a + 3] ?? 0) - (p[a] ?? 0)
    const uy = (p[a + 4] ?? 0) - (p[a + 1] ?? 0)
    const uz = (p[a + 5] ?? 0) - (p[a + 2] ?? 0)
    const vx = (p[a + 6] ?? 0) - (p[a] ?? 0)
    const vy = (p[a + 7] ?? 0) - (p[a + 1] ?? 0)
    const vz = (p[a + 8] ?? 0) - (p[a + 2] ?? 0)
    const nx = uy * vz - uz * vy
    const ny = uz * vx - ux * vz
    const nz = ux * vy - uy * vx
    const length = Math.hypot(nx, ny, nz) || 1
    for (let c = 0; c < 3; c++) {
        out[a + c * 3] = nx / length
        out[a + c * 3 + 1] = ny / length
        out[a + c * 3 + 2] = nz / length
    }
}

/**
 * The three corners of triangle `t` of cell (i, j), copied from the grid to vertices `first` onwards. Returns the
 * triangle's mean elevation and its mean height on the unit sphere, which pick its color.
 */
function writeTriangle(
    mesh: PlanetMesh,
    first: number,
    across: number,
    i: number,
    j: number,
    t: number,
    area: number,
    fair: number,
): readonly [number, number] {
    let e = 0
    let y = 0
    for (let c = 0; c < 3; c++) {
        const v = first + c
        const di = CORNERS[t * 6 + c * 2]!
        const dj = CORNERS[t * 6 + c * 2 + 1]!
        const g = (j + dj) * across + i + di
        for (let a = 0; a < 3; a++) {
            mesh.position[v * 3 + a] = gridBall[g * 3 + a]!
            mesh.flatPosition[v * 3 + a] = gridFlat[g * 3 + a]!
        }
        mesh.grid[v * 2] = (i + di) / GRID_EVERY
        mesh.grid[v * 2 + 1] = (j + dj) / GRID_EVERY
        writeAreaColor(area, fair, mesh.lensColor, v * 3)
        e += gridElevation[g]! / 3
        y += gridUnit[g * 3 + 1]! / 3
    }
    return [e, y]
}

/**
 * Turn the grid in the scratch arrays (`columns + 1` by `rows + 1` vertices) into triangles. `areaOf` gives each
 * cell's area on the unit sphere.
 */
function writeCells(
    mesh: PlanetMesh,
    columns: number,
    rows: number,
    fair: number,
    areaOf: (i: number, j: number) => number,
): void {
    const across = columns + 1
    let v = 0
    for (let j = 0; j < rows; j++) {
        for (let i = 0; i < columns; i++) {
            const area = areaOf(i, j)
            for (let t = 0; t < 2; t++) {
                const [e, y] = writeTriangle(mesh, v, across, i, j, t, area, fair)
                v += 3
                const [swatch, shade] = bandOf(e, y)
                for (let c = 0; c < 3; c++) {
                    writeKitSwatchUv(mesh.uv, (v - 3 + c) * 2, swatch, shade)
                }
                writeFaceNormal(mesh.position, mesh.normal, v - 3)
                writeFaceNormal(mesh.flatPosition, mesh.flatNormal, v - 3)
            }
        }
    }
    mesh.vertices = v
}

/**
 * One cube face of the planet. For each grid point: its place on the cube, that place pushed onto the ball, the
 * noise asked there, and the ground raised by what the noise said. `even` spaces the grid lines by angle.
 */
export function buildFace(face: number, seed: number, even: boolean, mesh: PlanetMesh): AreaSpread {
    const across = CELLS + 1
    const axis = CUBE_FACES[face]?.axis ?? 0
    const sign = CUBE_FACES[face]?.sign ?? 1
    for (let j = 0; j <= CELLS; j++) {
        for (let i = 0; i <= CELLS; i++) {
            const g = j * across + i
            cubeSpherePoint(face, i, j, CELLS, even, gridUnit, g * 3)
            const x = gridUnit[g * 3] ?? 0
            const y = gridUnit[g * 3 + 1] ?? 0
            const z = gridUnit[g * 3 + 2] ?? 0
            const e = elevationAt(seed, x, y, z)
            gridElevation[g] = e
            const radius = RADIUS_M * (1 + reliefOf(e))
            gridBall[g * 3] = x * radius
            gridBall[g * 3 + 1] = y * radius
            gridBall[g * 3 + 2] = z * radius
            // Unfolded, the same grid point lies on the cube's face, and the ground rises straight out of the face.
            const u = gridLine((2 * i - CELLS) / CELLS, even)
            const v = gridLine((2 * j - CELLS) / CELLS, even)
            cubePoint(face, u * RADIUS_M, v * RADIUS_M, gridFlat, g * 3)
            gridFlat[g * 3 + axis] = sign * RADIUS_M * (1 + reliefOf(e))
        }
    }
    const spread = cubeCellAreas(CELLS, even, cellAreas)
    writeCells(mesh, CELLS, CELLS, (4 * Math.PI) / spread.cells, (i, j) => cellAreas[j * CELLS + i] ?? 0)
    return spread
}

/**
 * The flat map, rolled up: what the cube is for avoiding. Column and row give a longitude and a latitude for the
 * place, and the height comes from the sheet. Unfolded, it is the sheet again.
 */
export function buildFlatMap(seed: number, mesh: PlanetMesh): AreaSpread {
    const across = MAP_COLUMNS + 1
    for (let j = 0; j <= MAP_ROWS; j++) {
        for (let i = 0; i <= MAP_COLUMNS; i++) {
            const g = j * across + i
            latLongPoint(i, j, MAP_COLUMNS, MAP_ROWS, gridUnit, g * 3)
            const e = mapElevationAt(seed, i, j)
            gridElevation[g] = e
            const radius = RADIUS_M * (1 + reliefOf(e))
            gridBall[g * 3] = (gridUnit[g * 3] ?? 0) * radius
            gridBall[g * 3 + 1] = (gridUnit[g * 3 + 1] ?? 0) * radius
            gridBall[g * 3 + 2] = (gridUnit[g * 3 + 2] ?? 0) * radius
            gridFlat[g * 3] = ((i / MAP_COLUMNS) * 2 - 1) * Math.PI * RADIUS_M
            gridFlat[g * 3 + 1] = (j / MAP_ROWS - 0.5) * Math.PI * RADIUS_M
            gridFlat[g * 3 + 2] = RADIUS_M * reliefOf(e)
        }
    }
    const spread = latLongCellAreas(MAP_COLUMNS, MAP_ROWS, cellAreas)
    writeCells(mesh, MAP_COLUMNS, MAP_ROWS, (4 * Math.PI) / spread.cells, (_i, j) => cellAreas[j] ?? 0)
    return spread
}

/**
 * The lesson's second number: the largest step in the ground between grid points that are in the same place, in
 * meters. Every grid point of the planet goes into a table keyed by where it is; two faces' points along a shared
 * edge land in the same entry, as do the flat map's first and last column and each of its poles' whole rows.
 * The cube's answer is 0, exactly. The flat map's is a cliff.
 */
export function seamStepM(seed: number, cube: boolean, even: boolean): number {
    const lowest = new Map<string, number>()
    const point = new Float64Array(3)
    let step = 0
    const visit = (e: number): void => {
        // A millionth of the radius apart is the same place: sin(-pi) and sin(pi) differ in their last bit.
        const key = `${Math.round(point[0]! * 1e6)},${Math.round(point[1]! * 1e6)},${Math.round(point[2]! * 1e6)}`
        const heightM = RADIUS_M * reliefOf(e)
        const seen = lowest.get(key)
        if (seen === undefined) {
            lowest.set(key, heightM)
        } else {
            step = Math.max(step, Math.abs(heightM - seen))
            lowest.set(key, Math.min(seen, heightM))
        }
    }
    if (cube) {
        for (let face = 0; face < 6; face++) {
            for (let j = 0; j <= CELLS; j++) {
                for (let i = 0; i <= CELLS; i++) {
                    cubeSpherePoint(face, i, j, CELLS, even, point, 0)
                    visit(elevationAt(seed, point[0]!, point[1]!, point[2]!))
                }
            }
        }
    } else {
        for (let j = 0; j <= MAP_ROWS; j++) {
            for (let i = 0; i <= MAP_COLUMNS; i++) {
                latLongPoint(i, j, MAP_COLUMNS, MAP_ROWS, point, 0)
                visit(mapElevationAt(seed, i, j))
            }
        }
    }
    return step
}

/** A building: which face and cell it stands in, which model it is, and how far it is turned. */
export interface Building {
    readonly face: number
    readonly i: number
    readonly j: number
    readonly kind: number
    readonly turnRad: number
}

const site = new Float64Array(3)

/** Elevation in the middle of a cell of a face. */
function cellElevation(seed: number, face: number, i: number, j: number, even: boolean): number {
    cubeSpherePoint(face, i + 0.5, j + 0.5, CELLS, even, site, 0)
    return elevationAt(seed, site[0]!, site[1]!, site[2]!)
}

/**
 * A few towns, on low land away from the ice. Hashes pick a face and a cell; a place that is sea, mountain or ice
 * is passed over. The same seed gives the same towns.
 */
export function placeTowns(seed: number, even: boolean): Building[] {
    const buildings: Building[] = []
    let towns = 0
    for (let attempt = 0; attempt < TOWN_TRIES && towns < TOWNS; attempt++) {
        let h = hashCell(seed ^ 0x70776e, attempt, 0)
        const face = h % 6
        h = nextHash(h)
        const i = 4 + (h % (CELLS - 8))
        h = nextHash(h)
        const j = 4 + (h % (CELLS - 8))
        const e = cellElevation(seed, face, i, j, even)
        if (e < 0.04 || e > 0.2 || Math.abs(site[1]!) > 0.6) {
            continue
        }
        towns += 1
        for (let b = 0; b < TOWN_PLAN.length / 2; b++) {
            const bi = i + (TOWN_PLAN[b * 2] ?? 0)
            const bj = j + (TOWN_PLAN[b * 2 + 1] ?? 0)
            const here = cellElevation(seed, face, bi, bj, even)
            if (here < 0.02 || here > 0.3) {
                continue
            }
            h = nextHash(h)
            const kind = h % BUILDING_KINDS
            h = nextHash(h)
            buildings.push({ face, i: bi, j: bj, kind, turnRad: hashToFloat(h) * Math.PI * 2 })
        }
    }
    return buildings
}

/**
 * Where a building stands and which way is up for it, twice: on the ball and on the unfolded face. Eighteen
 * numbers into `out`: base, up and sideways on the ball, then the same three on the face.
 *
 * On the ball, up is away from the middle. That is all "standing upright all the way round" takes.
 */
export function buildingFrame(seed: number, building: Building, even: boolean, out: Float64Array): void {
    const { face, i, j } = building
    const f = CUBE_FACES[face] ?? CUBE_FACES[0]
    if (f === undefined) {
        return
    }
    const e = cellElevation(seed, face, i, j, even)
    // A little into the ground, so that no corner hangs over a slope.
    const radius = RADIUS_M * (1 + reliefOf(e)) - 0.12
    // The face's own u direction, and the same with its lean towards up taken out.
    out.fill(0)
    out[15 + f.uAxis] = f.uSign
    let lean = 0
    for (let a = 0; a < 3; a++) {
        lean += out[15 + a]! * site[a]!
    }
    let length = 0
    for (let a = 0; a < 3; a++) {
        out[a] = site[a]! * radius
        out[3 + a] = site[a]!
        out[6 + a] = out[15 + a]! - lean * site[a]!
        length += out[6 + a]! ** 2
    }
    for (let a = 0; a < 3; a++) {
        out[6 + a] = out[6 + a]! / Math.sqrt(length)
    }
    const u = gridLine((2 * (i + 0.5) - CELLS) / CELLS, even)
    const v = gridLine((2 * (j + 0.5) - CELLS) / CELLS, even)
    cubePoint(face, u * RADIUS_M, v * RADIUS_M, out, 9)
    out[9 + f.axis] = f.sign * radius
    out[12 + f.axis] = f.sign
}
