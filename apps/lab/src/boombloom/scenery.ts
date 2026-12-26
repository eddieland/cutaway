import { c, cream, disk, gold, ink, oval, path, push, red, spark, tau } from './ink.ts'

const swamp = {
    sky: '#ffca32',
    sun: '#fff5ac',
    far: '#ff9439',
    near: '#f85942',
    ridge: '#b9365d',
    mid: '#077478',
    water: '#20d5bf',
    glint: '#aff9bc',
    edge: '#093747',
    floor: '#58d87a',
    dark: '#058576',
}
const snow = {
    sky: '#9283ff',
    sun: '#f3d6ff',
    far: '#c7acfb',
    near: '#6881ec',
    ridge: '#564aca',
    mid: '#3d2d96',
    water: '#68e0ff',
    glint: '#d5feff',
    edge: '#2a165a',
    floor: '#c8fffd',
    dark: '#369edc',
}
const fire = {
    sky: '#ff674a',
    sun: '#ffe466',
    far: '#ffad39',
    near: '#cf3553',
    ridge: '#92294a',
    mid: '#671b4f',
    water: '#ff9637',
    glint: '#fff499',
    edge: '#381433',
    floor: '#ffbd4c',
    dark: '#d44143',
}

function cloud(x: number, y: number, s: number): void {
    push(x, y, s)
    path('M-124 0 Q-121 -7 -65 -9 Q-54 -35 -28 -26 C-19 -70 38 -68 46 -33 Q85 -39 99 -9 Q164 -6 166 0Z', cream)
    oval(-115, 10, 37, 3, cream)
    oval(-40, 10, 23, 3, cream)
    c.restore()
}

function birds(t: number, y: number): void {
    const flight = (t + 1) % 2
    for (let i = 0; i < 5; i++) {
        const dir = i < 3 ? 1 : -1
        push(
            i < 3 ? 107 + i * 92 : 1406 - i * 105,
            y - 51 * Math.sin(Math.sqrt(flight / 2) * Math.PI) + 29 * Math.sin(i * 4),
            dir * (1 - (i % 3) * 0.15),
        )
        c.scale(1, 0.25 + 0.8 * Math.cos(t * tau))
        path('M0 0Q-17 -25 -31 -21Q-5 -19 1 9Q11 -15 38 -11Q18 -20 0 0Z', ink, 4)
        c.restore()
    }
}
function lotus(x: number, y: number, s: number): void {
    push(x, y, s)
    path('M-9 0Q-47 -5 -66 -48Q-24 -50 -7 -25 M7 0Q46 -3 67 -51Q20 -49 3 -22', '#ff4386', 6)
    path('M-4 0Q-43 -15 0 -74Q46 -15 5 0Z', '#ffa9bc', 6)
    path('M-5 0 Q-45 -13 -34 -55 Q-8 -44 0 -19Q10 -44 39 -52Q42 -6 0 0Z', '#ff6ea9', 5)
    oval(1, -1, 26, 6, gold, 4)
    c.restore()
}

function marsh(x: number, y: number, s: number, color: string, t: number): void {
    push(x, y, Math.abs(s))
    if (s < 0) {
        c.scale(-1, 1)
    }
    c.transform(1, 0, 0.08 * Math.sin(t * Math.PI), 1, 0, 0)
    path('M0 0 Q-12 -110 -62 -132Q-2 -120 22 -21Q20 -120 86 -156Q27 -91 40 0Z', color)
    path('M20 0Q22 -135 -12 -181 M32 0Q48 -83 103 -106', '', 7, color)
    oval(-14, -181, 12, 39, color, 0, -0.41)
    oval(103, -106, 11, 32, color, 0, 0.68)
    c.restore()
}
function island(x: number, y: number, s: number): void {
    push(x, y, s)
    oval(0, 11, 311, 59, ink, 10)
    oval(0, -6, 311, 59, '#0b9174', 8)
    path('M-309 -6 C-310 -73 145 -90 256 -37L150 -14L303 -19Q338 11 165 24Q-299 51 -309 -6', '#80e54f')
    path('M-308 -12Q-277 -49 -122 -60M196 -34L265 -39Q314 -31 308 -15', '', 6)
    oval(-49, 26, 94, 4, '#c4f957')
    c.restore()
}

function erupt(t: number): void {
    const eruption = t % 4
    if (eruption < 1.8) {
        for (let k = 0; k < 15; k++) {
            const f = k * 5
            const dx = Math.sin(f) * eruption * 114
            const dy = eruption * (126 * eruption - 178 - 21 * Math.cos(f))
            if (dy < 0) {
                disk(-30 + dx, -201 + dy, 5 + (k % 7), k % 2 ? gold : fire.ridge)
            }
        }
    }
}

export function landscape(h: number, y: number, t: number, stage: number, travel: number, frenzy: boolean): void {
    const p = stage === 0 ? swamp : stage === 1 ? snow : fire
    const horizon = y - 0.17 * h
    const bass = Math.exp(-4 * (t % 2))
    c.fillStyle = p.sky
    c.fillRect(0, 0, 1440, h)
    disk(1117, horizon - 0.245 * h, 0.205 * h + bass * 9, p.sun)
    cloud(226 - travel * 0.07, 0.26 * h, 1.24)
    cloud(1285 - travel * 0.09, 0.348 * h, 0.87)
    cloud(782 - travel * 0.16, 0.426 * h, 0.82)
    cloud(17, 0.4 * h, 0.62)
    birds(t, (travel === 0 ? 0.215 : 0.29) * h)
    push(0, horizon)
    for (let layer = 0; layer < 2; layer++) {
        const offset = (travel * (layer + 1)) % 480
        for (let i = -1; i <= 4; i++) {
            const x = 480 * i + 185 - layer * 244 - offset
            push(x, 0)
            const height =
                h *
                (0.24 + 0.12 * Math.sin((i + Math.floor((travel * (layer + 1)) / 480)) * 7 + layer * 3 + 2)) *
                (1 + 0.05 * bass)
            c.scale(1, height / 220)
            const color = layer === 0 ? p.far : p.near
            if (stage === 1) {
                path('M-389 20L-65 -231L-40 -212L-12 -251L39 -201L107 -115L356 21Z', color)
                path('M-12 -251L9 -151L-48 -96L5 -108L-63 5L198 0L107 -115L39 -201Z', p.ridge)
                path(
                    'M-171 -149L-65 -231L-40 -212L-12 -251L39 -201L94 -130L16 -166L-24 -143L-46 -183L-97-153L-93-180Z',
                    cream,
                )
            } else if (stage === 2) {
                path('M-417 21L-127 -131L-80 -198L20 -198L119 -94L360 21Z', color)
                path('M-132 -129L-80 -198L20 -198L94 -116L-16 -166L-28 -95L-45 -157Z', gold)
                erupt(t)
            } else {
                path('M-358 18Q-139 -64 -103 -169 Q-58 -309 62 -137 Q133 -44 384 18Z', color)
                if (layer === 1) {
                    path('M-68 -210Q-101 -106 22 0L-81 -56L-66 -25L-137 -72L-243 -10Q-123 -103 -100 -174Z', p.ridge)
                }
            }
            c.restore()
        }
    }
    for (let i = 0; i < 34; i++) {
        const x = 51 * i - 84 - (travel % 51)
        oval(x, 0, 60, 30 + 13 * Math.sin(1.22 * i), p.mid)
    }
    if (stage === 0) {
        for (let i = 0; i < 9; i++) {
            marsh(
                182 * i - ((2 * travel) % 182),
                0,
                0.38 + 0.19 * Math.sin(4 * (i + Math.floor((2 * travel) / 182))),
                p.mid,
                t,
            )
        }
    } else if (stage === 1) {
        for (let i = 0; i < 28; i++) {
            push(i * 65 - (travel % 65), 0, 0.6 + Math.sin((i + Math.floor(travel / 65)) * 5) * 0.37)
            path('M-43 -7L-25 -52H-38L-17 -86H-27L0 -141L26 -83H17L39 -49H21L46 -8Z', p.mid)
            path('M-29 -85L0 -148L26 -83L0 -103Z', cream)
            c.restore()
        }
    } else {
        for (let i = 0; i < 19; i++) {
            push(i * 93 - (travel % 93), 0, 0.72 + Math.sin((i + Math.floor(travel / 93)) * 6) * 0.23)
            const thrust = (t + 1) % 2
            c.translate(0, Math.exp(-6 * thrust) * 33)
            path('M-51 0V-101H-27V-174H-38V-202H13V-177H2V-101H15V-129H43V0Z', p.mid)
            path('M-27 -153H1M-27 -139H1M-37 -83H-30M-17 -83H-10', '', 7, gold)
            c.restore()
        }
    }
    c.fillStyle = p.water
    c.fillRect(0, 0, 1440, h)
    for (let i = 0; i < 65; i++) {
        const x = ((725 * i + 9000 - travel * 2) % 1660) - 60
        const yy = (0.04 + ((i * 0.317) % 1)) * h * 0.32
        oval(x, yy, 9 + 42 * (1 + Math.sin(i * 31 + t)), (i % 3) + 1, i % 4 === 0 ? p.mid : p.glint)
        if (i % 6 === 0) {
            spark(x, yy, 0.72 + 0.28 * Math.sin(i + t * Math.PI))
        }
    }
    c.restore()
    if (frenzy) {
        for (let i = 0; i < 38; i++) {
            push((i * 971 + t * 36) % 1460, (i * 261 + t * 120) % h, 1, t + i)
            c.fillStyle = i % 3 === 0 ? red : i % 3 === 1 ? cream : gold
            c.fillRect(-4, -9, 8, 18)
            c.restore()
        }
    }
}

export function shore(h: number, y: number, stage: number, travel: number, cover: boolean, t: number): void {
    if (cover) {
        island(199, y, 1.12)
        island(1228, y, 1.11)
        lotus(510, y - 13, 0.71)
        lotus(957, y - 8, 0.64)
    } else {
        const p = stage === 0 ? swamp : stage === 1 ? snow : fire
        c.fillStyle = p.dark
        c.fillRect(0, y, 1440, h - y)
        c.fillStyle = p.floor
        c.fillRect(0, y - 12, 1440, 51)
        for (let i = 0; i < 22; i++) {
            const x = i * 85 - (travel % 85)
            oval(x, y + 32, 56, 20 + 10 * Math.sin(i * 6), p.floor)
            oval(x, y + 13, 17, 4, p.dark)
        }
    }
    const edge = stage === 0 ? swamp.edge : stage === 1 ? snow.edge : fire.edge
    for (let i = 0; i < 34; i++) {
        const x = i * 49 - 74
        const height = h * (0.05 + 0.12 * Math.abs(x / 720 - 1) ** 3)
        oval(x, h + 7, 78, height * (1 + 0.2 * Math.sin(i * 8)), edge)
    }
    if (stage === 0) {
        marsh(32, h, 1.5, edge, t)
        marsh(1416, h, -1.45, edge, t)
    }
    if (cover) {
        for (let i = 0; i < 28; i++) {
            const dir = i % 2 ? 1 : -1
            const x = (i % 2 ? 0 : 1440) + dir * i * 22
            push(x, h, 0.95 - 0.021 * i, dir * (Math.sin(i * 53) * 0.58 + 0.47))
            path('M-6 15Q-91 -97 0 -169 Q80 -75 6 18Z', i % 3 ? ink : '#097472')
            path('M0 0V-128', '', 6, edge)
            c.restore()
        }
        lotus(145, h - 32, 1.25)
        lotus(1308, h - 10, 1.51)
        lotus(391, h - 17, 0.76)
    }
}

// The spray lands on the same swung eighth as the noise brush.
export function weather(h: number, t: number, stage: number, wind: number): void {
    const hat = (t + 0.43) % 1
    for (let i = 0; i < 32; i++) {
        const x = ((i * 647 + wind * hat * 84 + 1550) % 1490) - 30
        const y = h * (0.59 - (1 - hat) * 0.47 + (i % 5) * 0.016)
        if (stage === 0) {
            if (hat < 0.28) {
                oval(x, h * (0.56 + (i % 5) * 0.019), 3 + hat * 43, 3, '#0000', 2, 0, cream)
            } else {
                push(x, y, 0.76, wind * 0.21)
                path('M0 -16V0', '', 3, cream)
                c.restore()
            }
        } else if (stage === 1) {
            spark(x, y, 0.31 + 0.56 * (1 - hat))
        } else {
            disk(x, h * 0.69 - y * 0.72, 3 + 3 * (1 - hat), gold)
        }
    }
}
