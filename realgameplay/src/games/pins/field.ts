// The shape of a cave, as a grid of distances: how far every place is from the nearest rock, below zero
// inside it. A level draws rooms as polygons; here they melt together and lose their corners, like clay.
// The rules push things out of the rock with it and the picture is built from it, so what you see is
// what things bump into. Only + - * / and square roots: those give the same bits on every machine,
// and sines, powers and `hypot` do not.

export type Pt = readonly [number, number]

/** The board, in metres: from -HALF to HALF, and from 0 up to TALL. */
export const HALF = 3.72, TALL = 10.2
/** Between two places of the grid. */
export const CELL = 0.06
export const NX = Math.ceil((HALF * 2) / CELL) + 1, NY = Math.ceil(TALL / CELL) + 1
/** Further than this from a wall is simply far. */
export const FAR = 0.72
/** How round the corners are. */
const SOFT = 0.2

/** Distance to a polygon's edge, below zero outside it. */
export function inside(poly: readonly Pt[], x: number, y: number): number {
  let best = 1e9, within = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[j]!, b = poly[i]!, ax = a[0], ay = a[1], bx = b[0], by = b[1]
    const ex = bx - ax, ey = by - ay, px = x - ax, py = y - ay
    const t = Math.max(0, Math.min(1, (px * ex + py * ey) / (ex * ex + ey * ey)))
    const dx = px - ex * t, dy = py - ey * t
    best = Math.min(best, dx * dx + dy * dy)
    if (ay > y !== by > y && x < (ex * (y - ay)) / ey + ax) within = !within
  }
  return within ? Math.sqrt(best) : -Math.sqrt(best)
}

/** Distance to the box around a polygon, below zero in it: no place is deeper in the polygon than that. */
function boxed(poly: readonly Pt[]): (x: number, y: number) => number {
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9
  for (const [x, y] of poly) {
    x0 = Math.min(x0, x)
    y0 = Math.min(y0, y)
    x1 = Math.max(x1, x)
    y1 = Math.max(y1, y)
  }
  return (x, y) => Math.max(x0 - x, x - x1, y0 - y, y - y1)
}

/** The same shape (where `val` is above `level`) as true distances, right up to FAR on both sides. */
function measure(val: Float64Array, level: number): Float64Array {
  const out = new Float64Array(NX * NY).fill(FAR * FAR), reach = Math.ceil(FAR / CELL)
  const near = (ax: number, ay: number, bx: number, by: number): void => {
    const i0 = Math.max(0, Math.floor(Math.min(ax, bx)) - reach), i1 = Math.min(NX - 1, Math.ceil(Math.max(ax, bx)) + reach)
    const j0 = Math.max(0, Math.floor(Math.min(ay, by)) - reach), j1 = Math.min(NY - 1, Math.ceil(Math.max(ay, by)) + reach)
    const ex = bx - ax, ey = by - ay, l = ex * ex + ey * ey || 1e-12
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const t = Math.max(0, Math.min(1, ((i - ax) * ex + (j - ay) * ey) / l))
      const dx = i - ax - ex * t, dy = j - ay - ey * t, d = (dx * dx + dy * dy) * CELL * CELL
      const k = j * NX + i
      if (d < out[k]!) out[k] = d
    }
  }
  contour(val, level, near)
  for (let k = 0; k < out.length; k++) {
    const d = Math.sqrt(out[k]!)
    out[k] = val[k]! > level ? d : -d
  }
  return out
}

/** The line where `val` crosses `level`, in pieces, in cells. */
export function contour(val: Float64Array, level: number, line: (ax: number, ay: number, bx: number, by: number) => void): void {
  const cut = (a: number, b: number): number => (level - a) / (b - a)
  for (let j = 0; j < NY - 1; j++) for (let i = 0; i < NX - 1; i++) {
    const k = j * NX + i, a = val[k]!, b = val[k + 1]!, c = val[k + NX + 1]!, d = val[k + NX]!
    const on: number[] = []
    if (a > level !== b > level) on.push(i + cut(a, b), j)
    if (b > level !== c > level) on.push(i + 1, j + cut(b, c))
    if (d > level !== c > level) on.push(i + cut(d, c), j + 1)
    if (a > level !== d > level) on.push(i, j + cut(a, d))
    if (on.length === 4) line(on[0]!, on[1]!, on[2]!, on[3]!)
    else if (on.length === 8) {
      // A saddle: two corners touch. Either way will do, as long as it is always the same way.
      line(on[0]!, on[1]!, on[6]!, on[7]!)
      line(on[2]!, on[3]!, on[4]!, on[5]!)
    }
  }
}

export interface Field {
  /** Distance from the rock at each place of the grid. */
  readonly d: Float64Array
}

export function carve(rooms: readonly (readonly Pt[])[], rocks: readonly (readonly Pt[])[] = []): Field {
  let v: Float64Array = new Float64Array(NX * NY)
  const roomy = rooms.map(boxed), rocky = rocks.map(boxed)
  for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) {
    const x = i * CELL - HALF, y = j * CELL
    let d = -FAR
    // A room whose box says it cannot matter here is not measured: the same answer, five times as fast.
    for (let r = 0; r < rooms.length; r++) if (-roomy[r]!(x, y) > d) d = Math.max(d, inside(rooms[r]!, x, y))
    for (let r = 0; r < rocks.length; r++) if (rocky[r]!(x, y) < d) d = Math.min(d, -inside(rocks[r]!, x, y))
    v[j * NX + i] = d
  }
  // Round the corners that stick into the rooms, then the corners of the rooms themselves.
  const shift = (a: Float64Array, by: number): Float64Array => a.map((q) => q + by)
  v = shift(measure(v, -SOFT * 0.6), -SOFT * 0.6)
  v = shift(measure(v, SOFT), SOFT)
  return { d: measure(v, 0) }
}

/** The distance from the rock at a place, and which way is out of it. */
export interface Spot { d: number; nx: number; ny: number }
export function probe(f: Field, x: number, y: number, out: Spot): Spot {
  const gx = Math.max(0, Math.min(NX - 1.001, (x + HALF) / CELL)), gy = Math.max(0, Math.min(NY - 1.001, y / CELL))
  const i = Math.floor(gx), j = Math.floor(gy), u = gx - i, v = gy - j, k = j * NX + i
  const a = f.d[k]!, b = f.d[k + 1]!, c = f.d[k + NX]!, e = f.d[k + NX + 1]!
  out.d = (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + e * u) * v
  const nx = (b - a) * (1 - v) + (e - c) * v, ny = (c - a) * (1 - u) + (e - b) * u, l = Math.sqrt(nx * nx + ny * ny)
  if (l > 1e-9) {
    out.nx = nx / l
    out.ny = ny / l
  } else {
    out.nx = 0
    out.ny = 1
  }
  return out
}
