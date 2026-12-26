import { box, ink, oval, paper, pen, place, red, shape, sun } from './art.ts'
import type { Pen, View } from './art.ts'
import { clamp, HZ } from './drive.ts'
import type { Frame, Run, Stage } from './drive.ts'

export function portrait(canvas: HTMLCanvasElement, i: number) {
    const c = pen(canvas)
    const hat = [red, '#e95793', '#459fe8', '#61ceae', '#b394fd', sun][i % 6] ?? red
    const skin = ['#faac69', '#81442e', '#ed8655', '#ba6644', '#ffca8b'][i % 5] ?? '#ffa86f'
    c.save()
    c.scale(2, 2)
    box(c, 0, 0, 100, 100, i % 2 ? '#8de1ec' : sun)
    c.translate(50, 52)
    c.rotate(((i % 3) - 1) * 0.1)
    oval(c, 0, 54, 42, 26, ink)
    oval(c, 0, 55, 37, 23, hat)
    oval(c, 0, 0, 43, 48, ink)
    oval(c, 0, -1, 39, 44, hat)
    oval(c, -4, -6, 34, 37, '#ffffff29')
    oval(c, -21, -28, 8, 4, '#ffffffaf')
    box(c, 3, -45, 10, 29, paper)
    box(c, 6, -45, 3, 29, hat)
    box(c, -29, -23, 72, 55, ink, 21)
    box(c, -24, -18, 64, 47, skin, 17)
    oval(c, -33, 10, 11, 15, ink)
    oval(c, -33, 10, 7, 10, hat)
    oval(c, -33, 10, 3, 4, paper)
    for (const x of [-5, 22]) {
        const y = x < 0 ? -4 : -5
        const w = i % 4 === 1 ? 12 : 10
        oval(c, x, y, w + 2, 13, ink)
        oval(c, x, y, w, 11, 'white')
        oval(c, x + 4 - (i % 3) * 3, y + 1, 3.7, 6, ink)
        oval(c, x + 5 - (i % 3) * 3, y - 1, 1.2, 1.7, 'white')
        c.save()
        c.translate(x, y - 11)
        c.rotate((x < 0 ? 1 : -1) * (0.32 - (i % 5) * 0.15))
        box(c, -10, -3, 20, 5, ink, 2)
        c.restore()
    }
    oval(c, 11, 18, 8, 7, ink)
    oval(c, 12, 21, 4, 2, '#ef645a')
    if (i % 3 === 0) {
        shape(c, ink, 9, 7, 19, 7, 31, 15, 38, 12, 33, 21, 21, 22, 10, 16, 2, 21, -9, 21, -17, 13, -10, 15, 1, 7)
    }
    if (i % 3 === 1) {
        box(c, 1, 12, 22, 10, ink, 4)
        box(c, 3, 13, 18, 6, paper, 2)
    }
    if (i % 5 === 4) {
        box(c, -23, -10, 61, 5, ink)
        for (const x of [-6, 22]) {
            oval(c, x, -6, 13, 10, ink)
            shape(c, '#9defff', x - 10, -8, x - 6, -13, x + 3, -13, x - 9, 0)
        }
    }
    if (i % 5 === 2) {
        for (const x of [-6, 22]) {
            c.strokeStyle = ink
            c.lineWidth = 2
            c.beginPath()
            c.arc(x, -3, 13, 0, Math.PI * 2)
            c.stroke()
        }
    }
    oval(c, 11, 6, 7, 6, ink)
    oval(c, 10, 5, 6, 5, '#ea7b50')
    c.restore()
}

function car(c: Pen, color: string, braking: boolean) {
    box(c, -3.8, -2.1, 8.5, 5.6, '#15233666', 1.7)
    box(c, -4.3, -2.55, 8.4, 5.1, ink, 1.3)
    box(c, -3.95, -2.15, 7.6, 4.3, color, 1)
    box(c, -3.85, -0.62, 7.5, 1.24, paper)
    box(c, -2.75, -1.93, 4.7, 3.86, ink, 0.6)
    shape(c, '#70c9e7', 0.6, -1.4, 1.48, -1.7, 1.48, 1.7, 0.6, 1.4)
    box(c, -1.95, -1.55, 2.4, 3.1, color, 0.4)
    box(c, -1.95, -0.62, 2.4, 1.24, paper)
    box(c, -4.5, -2.3, 0.72, 4.6, ink, 0.2)
    for (let k = -1; k <= 1; k += 2) {
        oval(c, 3.14, k * 1.37, 0.45, 0.49, '#fffac0')
        box(c, -4.3, k * 1.45 - 0.48, 0.8, 0.96, braking ? '#ffeed7' : red, 0.2)
        box(c, 0.1, k * 2.45 - 0.4, 0.65, 0.8, ink, 0.3)
        if (braking) {
            oval(c, -4.95, k * 1.45, 1.35, 0.92, '#ff321aba')
            oval(c, -4.6, k * 1.45, 0.68, 0.58, '#ffe971')
        }
    }
}

const shriek = {
    crest: 'GULP!',
    shade: 'Eek!',
    tires: 'SKREE!',
    speed: 'TOO FAST!',
    leader: 'ME TOO!',
    brake: 'YIKES!',
    wall: 'WALL!',
    reverse: 'WHICH?!',
    coast: 'SHHH!',
}

export function burst(c: Pen, text: string, color: string, size: number) {
    c.save()
    c.rotate(-0.11)
    c.font = 'italic 1000 4.6px Arial, sans-serif'
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.scale(size, size)
    c.lineJoin = 'round'
    c.strokeStyle = ink
    c.lineWidth = 1.6
    c.strokeText(text, 0, 0)
    c.fillStyle = color
    c.fillText(text, 0, 0)
    c.restore()
}

function bubble(c: Pen, f: Frame, s: Stage, v: View) {
    const scare = f.scare > HZ
    const bang = f.spin > HZ * 0.4
    const drift = f.slip && Math.abs(f.n) > 1.8 && Math.abs(f.side) > 1.5 && !f.focus
    if (!scare && !bang && !drift) {
        return
    }
    const word = s.driver.habit.panic
    const text = bang ? 'BONK!' : word && scare ? shriek[word] : 'SKRR!'
    c.save()
    c.rotate(-v.angle - s.track.at(f.m).angle)
    const size = Math.max(1, 4 / v.scale)
    c.translate(0, -9 * size)
    if (bang) {
        const r = 1 + (f.spin / HZ - 0.4) * 0.3
        c.scale(r, r)
        shape(
            c,
            red,
            -10,
            0,
            -14,
            -6,
            -5,
            -4,
            -3,
            -8,
            1,
            -5,
            9,
            -7,
            7,
            -2,
            14,
            -1,
            8,
            2,
            10,
            5,
            4,
            4,
            2,
            7,
            -2,
            4,
            -10,
            6,
            -8,
            2,
            -14,
            1,
        )
    }
    burst(c, text, bang ? sun : paper, size)
    c.restore()
}

export function frame(run: Run, t: number) {
    const f = run.frames[clamp(Math.floor(t), 0, run.frames.length - 1)]
    if (!f) {
        throw new Error('Missing frame')
    }
    return f
}

export function racer(c: Pen, v: View, s: Stage, run: Run, t: number, ghost: boolean, glow: boolean) {
    const f = frame(run, t)
    const factor = Math.max(1, 3.7 / v.scale)
    c.save()
    if (ghost) {
        c.globalAlpha = 0.84
    }
    for (let j = 1; j <= 16; j++) {
        const tail = frame(run, t - j)
        if (t < j) {
            break
        }
        c.save()
        place(c, s.track.at(tail.m), tail.n)
        if (tail.slip || tail.brake || tail.spin) {
            const r = 0.5 + j * 0.13
            oval(c, -3, j % 2 === 0 ? 1.35 : -1.35, r, r, ghost ? '#def8ff55' : '#fff4da55')
        } else {
            oval(c, -3, 0, 1.3, (17 - j) * 0.08, ghost ? '#d8fffe9a' : glow ? '#fff93f' : '#ff694289')
        }
        c.restore()
    }
    if (!ghost && s.driver.habit.panic === 'leader' && f.m + 20 < s.track.lengthM) {
        c.save()
        place(c, s.track.at(f.m + 20))
        c.scale(0.84, 0.84)
        car(c, '#649eee', s.track.at(f.m + 20).safe < s.track.at(f.m + 19).safe)
        c.restore()
    }
    place(c, s.track.at(f.m), f.n)
    c.save()
    c.rotate(Math.atan2(f.side, f.v) + (f.spin * Math.PI * 2) / (HZ * 1.5))
    c.scale(factor, factor)
    if (glow || ghost) {
        c.strokeStyle = ghost ? '#c9faff' : sun
        c.lineWidth = 0.6
        c.beginPath()
        c.arc(0, 0, ghost ? 6.2 : 5.1, 0, Math.PI * 2)
        c.stroke()
    }
    car(c, ghost ? '#abf2ff' : red, f.brake)
    c.restore()
    if (!glow) {
        bubble(c, f, s, v)
    }
    c.restore()
}

export function warning(c: Pen, v: View, s: Stage, f: Frame) {
    c.save()
    place(c, s.track.at(f.m), f.n)
    c.rotate(-s.track.at(f.m).angle - v.angle)
    const z = Math.max(1, 4 / v.scale)
    c.scale(z, z)
    shape(c, ink, 0, -5, 4, 2, -4, 2)
    shape(c, red, 0, -4, 3, 1.5, -3, 1.5)
    box(c, -0.39, -2, 0.78, 1.85, paper)
    oval(c, 0, 0.68, 0.43, 0.43, paper)
    c.restore()
}

export function ribbon(c: Pen, s: Stage, start: Frame, end: Frame) {
    c.save()
    c.beginPath()
    for (let m = start.m; m <= end.m; m += 0.25) {
        const p = s.track.at(m)
        c.lineTo(p.x, p.y)
    }
    c.lineWidth = 9
    c.strokeStyle = '#ffdf4888'
    c.stroke()
    c.lineWidth = 1
    c.strokeStyle = sun
    c.stroke()
    place(c, s.track.at(end.m))
    shape(c, sun, -1, -4, 2.5, 0, -1, 4, -3, 4, 0.5, 0, -3, -4)
    c.restore()
}
