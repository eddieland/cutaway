/** Rounded polygons, in meters. Each vertex gives the radius of the bend tangent to both straights. */
export const plans = [
    [
        [0, 84, 17],
        [0, 0, 21],
        [59, 0, 15],
        [72, 34, 14],
        [146, 34, 9],
        [146, 84, 16],
    ],
    [
        [0, 87, 14],
        [0, 0, 14],
        [140, 0, 22],
        [140, 86, 18],
        [86, 86, 13],
        [68, 47, 12],
        [38, 87, 9],
    ],
    [
        [0, 44, 10],
        [53, -4, 17],
        [150, 0, 14],
        [120, 44, 14],
        [151, 90, 10],
        [51, 90, 19],
    ],
    [
        [0, 0, 13],
        [52, 0, 14],
        [52, 44, 12],
        [99, 44, 13],
        [99, 0, 12],
        [150, 0, 13],
        [150, 90, 21],
        [0, 90, 19],
    ],
    [
        [0, 91, 12],
        [17, 0, 18],
        [144, 0, 13],
        [143, 89, 11],
        [100, 89, 14],
        [83, 44, 14],
    ],
    [
        [0, 0, 17],
        [150, 0, 16],
        [150, 95, 13],
        [103, 95, 12],
        [87, 46, 13],
        [0, 92, 10],
    ],
] as const

export const STEP_M = 0.25
export const GRIP = 19
export const BRAKE = 15
export const TOP = 32

export interface Point {
    x: number
    y: number
    angle: number
    bend: number
    safe: number
}

export interface Road {
    points: Point[]
    lengthM: number
    at: (m: number) => Point
}

type Vertex = readonly [number, number, number]

function corner([x, y, r]: Vertex, prev: Vertex, next: Vertex) {
    const a = Math.atan2(y - prev[1], x - prev[0])
    const delta = Math.atan2(next[1] - y, next[0] - x) - a
    const turn = Math.atan2(Math.sin(delta), Math.cos(delta))
    const tangent = r * Math.tan(Math.abs(turn) / 2)
    const entryX = x - Math.cos(a) * tangent
    const entryY = y - Math.sin(a) * tangent
    const signed = r * Math.sign(turn)
    return {
        a,
        turn,
        signed,
        entryX,
        entryY,
        exitX: x + Math.cos(a + turn) * tangent,
        exitY: y + Math.sin(a + turn) * tangent,
    }
}

/** Offset moves the timing line along the course. Braking speeds are computed backward from each bend. */
export function road(plan: number, offset: number, reverse = false): Road {
    const vertices = plans[plan] ?? plans[0]
    const turns = vertices.map((v, i, all) => corner(v, all.at(i - 1) ?? v, all[(i + 1) % all.length] ?? v))
    const points: Point[] = []
    let carry = 0
    for (const [i, c] of turns.entries()) {
        const prev = turns.at(i - 1) ?? c
        const straight = Math.hypot(c.entryX - prev.exitX, c.entryY - prev.exitY)
        const arc = c.signed * c.turn
        for (; carry < straight + arc; carry += STEP_M) {
            const d = carry - straight
            const angle = c.a + Math.max(0, d) / c.signed
            const bend = d < 0 ? 0 : 1 / c.signed
            points.push({
                x: c.entryX + (d < 0 ? d * Math.cos(c.a) : c.signed * (Math.sin(angle) - Math.sin(c.a))),
                y: c.entryY + (d < 0 ? d * Math.sin(c.a) : c.signed * (Math.cos(c.a) - Math.cos(angle))),
                angle: angle + (reverse ? Math.PI : 0),
                bend: reverse ? -bend : bend,
                safe: bend === 0 ? TOP : Math.sqrt((GRIP * 0.89) / Math.abs(bend)),
            })
        }
        carry -= straight + arc
    }
    if (reverse) {
        points.reverse()
    }
    points.push(...points.splice(0, Math.round(points.length * offset)))
    const first = points[0]
    if (!first) {
        throw new Error('Empty course')
    }
    const lengthM = points.length * STEP_M
    const at = (m: number) => points[Math.min(points.length - 1, Math.max(0, Math.floor(m / STEP_M)))] ?? first
    let speed = TOP
    for (let i = points.length * 2 - 1; i >= 0; i--) {
        const p = points[i % points.length] ?? first
        speed = Math.min(p.safe, Math.sqrt(speed * speed + 2 * BRAKE * STEP_M))
        p.safe = speed
    }
    return { points, lengthM, at }
}
