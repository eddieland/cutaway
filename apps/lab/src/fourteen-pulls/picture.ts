import { createRng } from '../../../../packages/core/src/rng.ts'
import { BURN_S, danger, SHAPE, WARNING_S } from './raid.ts'
import type { Move, Raid, Raider, Role } from './raid.ts'

const WIDTH = 560
const HEIGHT = 440
const CX = 280
const CY = 221
const SX = 2.02
const SY = 1.64
const RADIUS = 99
const TAU = Math.PI * 2
const SIDES = [-1, 1] as const
const ROLE_COLOR: Record<Role, string> = { ward: '#ffd18b', knife: '#ff9292', mender: '#9ff2d5', bolt: '#b4c6ff' }
const FIRE: Record<Move, string> = { pyre: '#ff945c', crown: '#ef8260', fault: '#ffce81', pinch: '#f98a88' }

type Pen = CanvasRenderingContext2D

function pen(canvas: HTMLCanvasElement): Pen {
    const context = canvas.getContext('2d')
    if (!context) {
        throw new Error('Canvas 2D is required')
    }
    return context
}

function circle(g: Pen, x: number, y: number, radius: number) {
    g.beginPath()
    g.arc(x, y, radius, 0, TAU)
}

function line(g: Pen, x: number, y: number, endX: number, endY: number) {
    g.beginPath()
    g.moveTo(x, y)
    g.lineTo(endX, endY)
    g.stroke()
}

function ellipse(g: Pen, x: number, y: number, rx: number, ry: number) {
    g.beginPath()
    g.ellipse(x, y, rx, ry, 0, 0, TAU)
}

function floorSpace(g: Pen) {
    g.translate(CX, CY)
    g.scale(SX, SY)
}

function centered(g: Pen, value: string, x: number, y: number, font: string, color: string) {
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.font = font
    g.fillStyle = color
    g.fillText(value, x, y)
}

function masonry(g: Pen, seed: number) {
    const rng = createRng(seed).fork('theater')
    const backdrop = g.createRadialGradient(CX, CY, 48, CX, CY, 310)
    backdrop.addColorStop(0, '#3c292e')
    backdrop.addColorStop(0.57, '#251b23')
    backdrop.addColorStop(1, '#150f16')
    g.fillStyle = backdrop
    g.fillRect(0, 0, WIDTH, HEIGHT)

    for (let y = -10; y < HEIGHT; y += 22) {
        for (let x = (Math.floor(y / 22) % 2) * 19 - 30; x < WIDTH; x += 40) {
            g.fillStyle = rng.chance(0.46) ? '#2b2027' : '#231a22'
            g.globalAlpha = rng.range(0.15, 0.48)
            g.fillRect(x, y, 38, 20)
        }
    }
    g.globalAlpha = 1
    g.save()
    floorSpace(g)
    for (let radius = 119; radius >= RADIUS; radius -= 5) {
        circle(g, 0, 4, radius)
        g.fillStyle = radius % 2 === 0 ? '#261e27' : '#392831'
        g.fill()
        g.strokeStyle = '#4b3439'
        g.lineWidth = 0.55
        g.stroke()
    }
    for (let i = 0; i < 8; i += 1) {
        g.save()
        g.rotate(((i + 0.5) * TAU) / 8)
        g.fillStyle = '#160f17'
        g.fillRect(103, -7, 16, 15)
        g.fillStyle = '#4b3238'
        g.fillRect(102, -8.5, 13, 13)
        g.strokeStyle = '#815348'
        g.strokeRect(103, -7.5, 11, 11)
        g.fillStyle = '#b17857'
        g.fillRect(106, -4, 4, 4)
        g.restore()
    }
    const stone = g.createRadialGradient(-7, -11, 3, 5, 10, 106)
    stone.addColorStop(0, '#584042')
    stone.addColorStop(0.43, '#463339')
    stone.addColorStop(1, '#2a232e')
    circle(g, 0, 0, RADIUS)
    g.fillStyle = stone
    g.fill()
    g.clip()

    for (let radius = 21; radius < 117; radius += 16) {
        const slices = Math.floor(radius / 2.9)
        for (let i = 0; i < slices; i += 1) {
            const start = ((i + radius * 0.017) * TAU) / slices
            const end = start + TAU / slices - 0.017
            g.beginPath()
            g.arc(0, 0, radius, start, end)
            g.arc(0, 0, radius - 15, end, start, true)
            g.closePath()
            g.fillStyle = rng.chance(0.48) ? '#281c27' : '#966956'
            g.globalAlpha = rng.range(0.035, 0.15)
            g.fill()
        }
        g.globalAlpha = 1
        circle(g, 0, 0, radius)
        g.strokeStyle = '#231a23a8'
        g.lineWidth = 0.5
        g.stroke()
    }
    for (let i = 0; i < 460; i += 1) {
        g.fillStyle = rng.chance(0.45) ? '#c29b7b1e' : '#120d1639'
        g.fillRect(rng.range(-101, 101), rng.range(-101, 101), rng.range(0.25, 1.6), rng.range(0.2, 1))
    }
    circle(g, 0, 0, 95)
    g.strokeStyle = '#b27c5778'
    g.lineWidth = 0.9
    g.stroke()
    for (let i = 0; i < 96; i += 1) {
        const a = (i * TAU) / 96
        g.strokeStyle = i % 8 === 0 ? '#d29b68a8' : '#bb85605e'
        const start = i % 8 === 0 ? 89 : 92
        line(g, Math.cos(a) * start, Math.sin(a) * start, Math.cos(a) * 94, Math.sin(a) * 94)
    }
    g.restore()

    g.strokeStyle = '#705043'
    for (const x of [25, WIDTH - 25]) {
        for (const y of [22, HEIGHT - 22]) {
            g.save()
            g.translate(x, y)
            g.scale(x < CX ? 1 : -1, y < CY ? 1 : -1)
            line(g, 0, 0, 24, 0)
            line(g, 0, 0, 0, 24)
            g.rotate(Math.PI / 4)
            g.fillStyle = '#9c6551'
            g.fillRect(-2, -2, 4, 4)
            g.restore()
        }
    }
}

function movePath(g: Pen, move: Move) {
    g.beginPath()
    switch (move) {
        case 'pyre': {
            g.arc(0, 0, SHAPE.pyreRadius, 0, TAU)
            break
        }
        case 'crown': {
            g.arc(0, 0, RADIUS + 10, 0, TAU)
            g.moveTo(SHAPE.crownRadius, 0)
            g.arc(0, 0, SHAPE.crownRadius, 0, TAU)
            break
        }
        case 'fault': {
            g.rect(-SHAPE.faultHalfWidth, -108, SHAPE.faultHalfWidth * 2, 216)
            break
        }
        case 'pinch': {
            g.rect(-108, -108, 108 - SHAPE.pinchGap, 216)
            g.rect(SHAPE.pinchGap, -108, 108 - SHAPE.pinchGap, 216)
            break
        }
    }
}

function hazard(g: Pen, move: Move, progress: number, impact: boolean, preview: boolean) {
    g.save()
    floorSpace(g)
    circle(g, 0, 0, RADIUS)
    g.clip()
    movePath(g, move)
    g.globalAlpha = preview ? 0.21 : impact ? Math.max(0, 0.85 - progress) : 0.27 + progress * 0.28
    g.fillStyle = impact ? '#ff9b59' : '#d23d39'
    g.fill('evenodd')
    g.globalAlpha = preview ? 0.8 : impact ? 1 - progress : 0.82
    g.strokeStyle = FIRE[move]
    g.lineWidth = impact ? 2 : 1.1
    g.setLineDash(preview ? [3, 2] : [])
    g.stroke()
    g.setLineDash([])
    g.clip('evenodd')
    g.lineWidth = 0.53
    g.globalAlpha *= 0.48
    if (move === 'pyre' || move === 'crown') {
        for (let r = 10 + progress * 8; r < 100; r += 8) {
            circle(g, 0, 0, r)
            g.stroke()
        }
    } else {
        const tilt = move === 'fault' ? 102 : -73
        for (let x = -205 + progress * 9; x < 210; x += 10) {
            line(g, x, 102, x + tilt, -102)
        }
    }
    if (!impact && !preview) {
        g.globalAlpha = 0.75
        g.lineWidth = 1.2
        if (move === 'pyre' || move === 'crown') {
            const edge =
                move === 'pyre' ? SHAPE.pyreRadius * (0.46 + progress * 0.52) : 96 - progress * (96 - SHAPE.crownRadius)
            circle(g, 0, 0, edge)
            g.stroke()
        } else {
            for (const side of SIDES) {
                const edge =
                    move === 'fault'
                        ? SHAPE.faultHalfWidth * (0.35 + progress * 0.63)
                        : 99 - progress * (99 - SHAPE.pinchGap)
                line(g, side * edge, -100, side * edge, 100)
            }
        }
    }
    g.restore()
}

function core(g: Pen, timeS: number, hp: number, burn: boolean, casting: boolean) {
    const fallen = hp <= 0
    const glowRadius = fallen ? 45 : 44 + Math.sin(timeS * 3.5) * 4 + Number(casting) * 19
    const glow = g.createRadialGradient(CX, CY, 6, CX, CY, glowRadius * 1.44)
    glow.addColorStop(0, fallen ? '#b7e4ca70' : '#ff533b9b')
    glow.addColorStop(1, '#fa673400')
    g.fillStyle = glow
    g.fillRect(CX - 105, CY - 105, 210, 210)
    g.save()
    g.translate(CX, CY - 4)
    ellipse(g, 0, 19, 48, 21)
    g.fillStyle = '#190f1a'
    g.fill()
    g.strokeStyle = '#957052'
    g.lineWidth = 1.25
    g.stroke()
    ellipse(g, 0, 13, 36, 24)
    g.fillStyle = '#502d34'
    g.fill()
    g.strokeStyle = '#bc7951'
    g.stroke()

    // The shell is two hinged plates around the furnace.
    const split = fallen ? 17 : burn ? 8 : Number(casting) * 3
    for (const side of SIDES) {
        g.save()
        g.scale(side, 1)
        g.translate(split, 0)
        g.rotate(fallen ? 0.31 : 0)
        g.beginPath()
        g.moveTo(0, 26)
        g.lineTo(16, 25)
        g.lineTo(31, 13)
        g.lineTo(38, -4)
        g.lineTo(33, -23)
        g.lineTo(34, -44)
        g.lineTo(18, -33)
        g.lineTo(8, -37)
        g.lineTo(0, -29)
        g.closePath()
        const iron = g.createLinearGradient(4, -39, 26, 29)
        iron.addColorStop(0, '#a7705f')
        iron.addColorStop(0.42, '#57343c')
        iron.addColorStop(1, '#271c29')
        g.fillStyle = iron
        g.fill()
        g.lineWidth = 1.7
        g.strokeStyle = '#df9d69'
        g.stroke()
        g.beginPath()
        g.moveTo(9, -23)
        g.lineTo(27, -27)
        g.lineTo(30, -12)
        g.lineTo(25, 2)
        g.lineTo(8, 12)
        g.lineTo(15, -3)
        g.closePath()
        g.fillStyle = '#2b1b25'
        g.fill()
        g.strokeStyle = '#ba7666'
        g.lineWidth = 1
        g.stroke()
        g.beginPath()
        g.moveTo(8, -9)
        g.lineTo(23, -14)
        g.lineTo(19, -5)
        g.lineTo(7, -2)
        g.closePath()
        g.fillStyle = fallen ? '#52695d' : '#ffd388'
        g.fill()
        g.restore()
    }
    g.beginPath()
    g.moveTo(0, -24)
    g.lineTo(8, -5)
    g.lineTo(1, 15)
    g.lineTo(-7, -4)
    g.closePath()
    g.fillStyle = fallen ? '#b4e5ce' : '#ffaf61'
    g.fill()
    g.strokeStyle = '#fce6b1'
    g.stroke()
    g.restore()
}

function badge(g: Pen, role: Role, x: number, y: number, size: number) {
    g.save()
    g.translate(x, y)
    g.scale(size, size)
    g.beginPath()
    switch (role) {
        case 'ward': {
            g.moveTo(-0.87, -0.7)
            g.lineTo(0.87, -0.7)
            g.lineTo(0.72, 0.35)
            g.lineTo(0, 0.96)
            g.lineTo(-0.72, 0.35)
            break
        }
        case 'knife': {
            g.moveTo(0, -1)
            g.lineTo(0.97, 0.79)
            g.lineTo(0, 0.44)
            g.lineTo(-0.97, 0.79)
            break
        }
        case 'mender': {
            g.arc(0, 0, 0.86, 0, TAU)
            break
        }
        case 'bolt': {
            g.moveTo(0, -1)
            g.lineTo(0.84, 0)
            g.lineTo(0, 1)
            g.lineTo(-0.84, 0)
            break
        }
    }
    g.closePath()
    g.fillStyle = ROLE_COLOR[role]
    g.fill()
    g.lineWidth = 0.16
    g.strokeStyle = '#fff0d3'
    g.stroke()
    g.strokeStyle = '#332433'
    g.lineWidth = role === 'mender' ? 0.19 : 0.16
    if (role === 'mender') {
        line(g, -0.48, 0, 0.48, 0)
    }
    line(g, 0, -0.46, 0, 0.48)
    g.restore()
}

function figurine(g: Pen, raider: Raider, timeS: number, highlighted: boolean) {
    const x = CX + raider.x * SX
    const y = CY + raider.y * SY
    if (raider.hp <= 0) {
        g.strokeStyle = '#df857d'
        g.lineWidth = 1.5
        line(g, x - 3, y - 3, x + 3, y + 3)
        line(g, x + 3, y - 3, x - 3, y + 3)
        if (highlighted) {
            centered(g, raider.name, x, y + 13, '700 10px system-ui', '#f6c4a8')
        }
        return
    }
    const hit = timeS - raider.hitAtS < 0.4
    const clear = timeS - raider.dodgedAtS < 0.63
    ellipse(g, x, y + 4, 9, 5)
    g.fillStyle = '#130d17b8'
    g.fill()
    if (highlighted || hit || clear || raider.read) {
        ellipse(g, x, y + 2, 11, 8)
        g.strokeStyle = hit ? '#ffe0b5' : clear || raider.read ? '#a0edd3' : '#f7d0a6'
        g.lineWidth = hit ? 2 : 1
        g.stroke()
    }
    const dx = raider.target.x - raider.x
    const dy = raider.target.y - raider.y
    const stride = Math.hypot(dx, dy)
    if (timeS > raider.moveAtS && stride > 3) {
        g.strokeStyle = ROLE_COLOR[raider.role]
        g.lineWidth = 1.4
        for (let foot = 1; foot <= 3; foot += 1) {
            const distance = foot * 3.5
            const side = foot % 2 === 0 ? -1 : 1
            const fx = x - (dx * distance + dy * side * 2) / stride
            const fy = y - (dy * distance - dx * side * 2) / stride + 4
            g.globalAlpha = (4 - foot) * 0.2
            line(g, fx, fy, fx + (dx * 1.9) / stride, fy + (dy * 1.9) / stride)
        }
        g.globalAlpha = 1
    }
    badge(g, raider.role, x, y - 2, raider.role === 'ward' ? 8.3 : 7.4)
    if (raider.hp < raider.maxHp) {
        g.fillStyle = '#20141e'
        g.fillRect(x - 6, y + 7, 12, 2)
        g.fillStyle = ROLE_COLOR[raider.role]
        g.fillRect(x - 6, y + 7, (12 * raider.hp) / raider.maxHp, 2)
    }
    if (highlighted) {
        g.fillStyle = '#1e171c'
        g.fillRect(x - 22, y + 11, 44, 13)
        centered(g, raider.name, x, y + 17, '700 10px system-ui', '#ffedcb')
    }
}

function windupPaths(g: Pen, raid: Raid, focus: Raider | undefined) {
    for (const raider of raid.guild) {
        if (raider.hp <= 0 || (!raider.read && raider !== focus)) {
            continue
        }
        const x = CX + raider.x * SX
        const y = CY + raider.y * SY
        const to = raider.read ? raider.escape[raider.read] : raider.target
        const endX = CX + to.x * SX
        const endY = CY + to.y * SY
        if (Math.hypot(x - endX, y - endY) < 3) {
            continue
        }
        g.strokeStyle = '#a3eed5a9'
        g.lineWidth = 1.3
        g.setLineDash([2, 4])
        line(g, x, y, endX, endY)
        g.setLineDash([])
        ellipse(g, endX, endY, 5, 3)
        g.stroke()
    }
}

function sparks(g: Pen, raid: Raid, motion: boolean) {
    const impact = raid.lastImpact
    if (impact && motion) {
        const ageS = raid.timeS - impact.atS
        if (ageS < 0.53) {
            g.fillStyle = FIRE[impact.move]
            g.globalAlpha = Math.max(0, 1 - ageS * 1.9)
            for (let i = 0; i < 52; i += 1) {
                const a = i * 2.39996
                const r = ((i * 13) % 97) * (0.67 + ageS)
                const x = Math.cos(a) * r
                const y = Math.sin(a) * r
                if (danger(impact.move, x, y)) {
                    g.fillRect(CX + x * SX, CY + y * SY - ageS * ((i % 4) + 1) * 14, 1 + (i % 3), 2)
                }
            }
            g.globalAlpha = 1
        }
    }
    const burn = raid.timeS >= BURN_S && raid.phase === 'raid'
    if (!burn && raid.phase !== 'raid') {
        return
    }
    if (!motion && !burn) {
        return
    }
    let index = 0
    for (const raider of raid.guild) {
        index += 1
        if (raider.hp <= 0 || (!burn && raider.role !== 'bolt' && raider.role !== 'knife')) {
            continue
        }
        const progress = (raid.timeS * (burn ? 3.8 : 1.21) + index * 0.309) % 1
        if (progress > 0.6) {
            continue
        }
        const x = raider.x * SX
        const y = raider.y * SY
        const near = 1 - progress * 1.41
        const far = Math.min(1, near + 0.17)
        g.strokeStyle = burn ? '#bdfce5' : ROLE_COLOR[raider.role]
        g.lineWidth = burn ? 1.8 : 1
        g.globalAlpha = motion ? 0.83 : 0.43
        line(g, CX + x * near, CY + y * near, CX + x * far, CY + y * far)
    }
    g.globalAlpha = 1
}

function stamp(g: Pen, move: Move, x: number, y: number) {
    g.save()
    g.translate(x, y)
    circle(g, 0, 0, 11)
    g.fillStyle = '#331e25'
    g.fill()
    g.strokeStyle = FIRE[move]
    g.lineWidth = 1
    g.stroke()
    g.clip()
    g.scale(0.11, 0.11)
    movePath(g, move)
    g.fillStyle = FIRE[move]
    g.fill('evenodd')
    g.restore()
}

function council(g: Pen, raid: Raid) {
    g.fillStyle = '#20161ceb'
    g.strokeStyle = '#805748'
    g.lineWidth = 1
    g.beginPath()
    g.roundRect(44, 35, 472, 371, 8)
    g.fill()
    g.stroke()
    g.strokeStyle = '#5f413c'
    g.strokeRect(53, 44, 454, 353)
    centered(g, raid.pull === 13 ? 'They stop guessing.' : 'The guild regroups', CX, 74, '31px Georgia', '#ffdeba')
    centered(g, 'LAST PULL', 91, 111, '700 9px system-ui', '#cfa990')
    centered(g, 'NEXT DODGE', 466, 111, '700 9px system-ui', '#a4e3d0')
    for (const [index, raider] of raid.guild.entries()) {
        const x = 62 + (index % 4) * 110
        const y = 126 + Math.floor(index / 4) * 86
        g.beginPath()
        g.roundRect(x, y, 105, 75, 4)
        g.fillStyle = '#2d2129'
        g.fill()
        g.strokeStyle = '#5b3f44'
        g.stroke()
        badge(g, raider.role, x + 19, y + 18, 6)
        g.textAlign = 'left'
        g.textBaseline = 'middle'
        g.fillStyle = '#f0d2ba'
        g.font = '700 10px system-ui'
        g.fillText(raider.name, x + 33, y + 18)
        if (raider.learned) {
            stamp(g, raider.learned, x + 30, y + 48)
            g.strokeStyle = '#a5e3cb'
            g.lineWidth = 1.3
            g.setLineDash([2, 3])
            line(g, x + 34, y + 48, x + 74, y + 48)
            g.setLineDash([])
            badge(g, raider.role, x + 78, y + 48, 5)
        } else {
            g.strokeStyle = '#68525a'
            line(g, x + 43, y + 48, x + 62, y + 48)
        }
        if (raider.death) {
            g.strokeStyle = '#fff0ca'
            line(g, x + 27, y + 45, x + 33, y + 51)
            line(g, x + 33, y + 45, x + 27, y + 51)
        }
    }
}

export class Picture {
    private readonly canvas: HTMLCanvasElement
    private readonly g: Pen
    private readonly background = document.createElement('canvas')
    private readonly reduced = matchMedia('(prefers-reduced-motion: reduce)')
    inspected: Raider | undefined

    constructor(canvas: HTMLCanvasElement, seed: number) {
        this.canvas = canvas
        this.g = pen(canvas)
        this.background.width = WIDTH * 2
        this.background.height = HEIGHT * 2
        const background = pen(this.background)
        background.scale(2, 2)
        masonry(background, seed)
        new ResizeObserver(() => this.resize()).observe(canvas)
        this.resize()
    }

    private resize() {
        const ratio = Math.min(devicePixelRatio, 2)
        this.canvas.width = Math.round(this.canvas.clientWidth * ratio)
        this.canvas.height = Math.round(this.canvas.clientHeight * ratio)
    }

    inspect(event: PointerEvent, raid: Raid) {
        const x = (event.offsetX / this.canvas.clientWidth) * WIDTH - CX
        const y = (event.offsetY / this.canvas.clientHeight) * HEIGHT - CY
        let distance = 23
        this.inspected = undefined
        for (const raider of raid.guild) {
            const approach = Math.hypot(raider.x * SX - x, raider.y * SY - y)
            if (approach < distance) {
                distance = approach
                this.inspected = raider
            }
        }
    }

    draw(raid: Raid, ambientS: number, preview: Move | null) {
        const g = this.g
        const motion = !this.reduced.matches
        g.setTransform(this.canvas.width / WIDTH, 0, 0, this.canvas.height / HEIGHT, 0, 0)
        g.drawImage(this.background, 0, 0, WIDTH, HEIGHT)
        if (raid.phase === 'council') {
            council(g, raid)
            return
        }
        g.save()
        const impact = raid.lastImpact
        const ageS = impact ? raid.timeS - impact.atS : 100
        if (motion && ageS < 0.24) {
            const strength = (0.24 - ageS) * 18 * ((impact?.hits ?? 0) > 0 ? 1.5 : 0.8)
            g.translate(Math.sin(ambientS * 108) * strength, Math.cos(ambientS * 139) * strength * 0.6)
        }
        if (raid.cast) {
            const progress = 1 - (raid.cast.impactS - raid.timeS) / WARNING_S[raid.cast.move]
            hazard(g, raid.cast.move, progress, false, false)
        } else if (impact && ageS < 0.47) {
            hazard(g, impact.move, ageS / 0.47, true, false)
        } else if (preview) {
            hazard(g, preview, 0, false, true)
        }
        let focus = this.inspected
        if (!focus && raid.phase === 'raid') {
            const move = raid.cast?.move ?? impact?.move
            if (move) {
                for (const raider of raid.guild) {
                    if (raider.pastDeath === move) {
                        focus = raider
                        break
                    }
                }
            }
        }
        windupPaths(g, raid, focus)
        sparks(g, raid, motion)
        for (const raider of raid.guild) {
            if (raider.y < 0) {
                figurine(g, raider, raid.timeS, raider === focus)
            }
        }
        core(g, motion ? ambientS : 0, raid.hp, raid.timeS >= BURN_S, raid.cast !== null)
        for (const raider of raid.guild) {
            if (raider.y >= 0) {
                figurine(g, raider, raid.timeS, raider === focus)
            }
        }
        if (focus && focus.y < 0 && Math.hypot(focus.x, focus.y) < 25) {
            figurine(g, focus, raid.timeS, true)
        }
        if (raid.phase === 'ready') {
            centered(g, 'YOU ARE THE CORE', CX, 397, '700 12px system-ui', '#f0c7a0')
        }
        g.restore()
    }
}
