/**
 * Breaker, a prototype for a computer: ride one collapsing wave to its end. Click, and you are already falling.
 * Mouse to look, D into the wall, A away from it. R starts over.
 */
import { ACESFilmicToneMapping, PerspectiveCamera, Vector3 } from 'three'
import type { RenderPipeline } from 'three/webgpu'

import { ResolutionGovernor } from '@cutaway/core'
import type { Gfx } from '@cutaway/gfx'
import { el } from '@cutaway/shell'

import { Watch, openGfx, sayItFailed } from './begin.ts'
import { createGlow } from './glow.tsl.ts'
import { createHud } from './hud.ts'
import { STEP_S, createRider, dropFirst, dropIn, keepOut, stepRider } from './rider.ts'
import type { Hands, Rider } from './rider.ts'
import { buildScene } from './scene.ts'
import { createSound } from './sound.ts'
import { steadyMind } from './steady.ts'

import './style.css'
import { DROPS, footAt, smooth } from './wave.ts'

type Mode = 'wait' | 'ride' | 'home' | 'pause' | 'phone'

const KEEP = 'breaker-1'
const NOTE_S = 0.25
/** Before the first click you look back at what is coming; then the eyes swing round to the way out. */
const BACK_YAW = -2.62
const SWING_S = 0.75

interface Best {
    readonly timeS: number
    /** Where the rider was, four times a second. */
    readonly trail: readonly number[]
}

function readBest(): Best | null {
    try {
        const kept: unknown = JSON.parse(localStorage.getItem(KEEP) ?? 'null')
        if (typeof kept !== 'object' || kept === null || !('timeS' in kept) || !('trail' in kept)) {
            return null
        }
        const { timeS, trail } = kept
        return typeof timeS === 'number' && Array.isArray(trail)
            ? { timeS, trail: trail.filter((x) => typeof x === 'number') }
            : null
    } catch {
        return null
    }
}

class Game {
    mode: Mode = 'wait'
    readonly rider = createRider()
    readonly hands: Hands = { side: 0, ahead: 0, yaw: 0 }
    pitch = -0.12
    falls = 0
    private readonly gfx: Gfx
    private readonly hud
    private readonly sea
    private readonly sound = createSound()
    private readonly camera = new PerspectiveCamera(80, 1, 0.12, 9000)
    private readonly pipeline: RenderPipeline
    private readonly up = new Vector3(0, 1, 0)
    private readonly eyeUp = new Vector3(0, 1, 0)
    private readonly look = new Vector3()
    private readonly keys = new Set<string>()
    private best = readBest()
    private trail: number[] = []
    private restS = 0
    private modeS = 0
    private heldS = 0
    private dip = 0
    private lag = 0
    private swingS = 0

    constructor(gfx: Gfx, surface: HTMLElement, phone: boolean, light: boolean) {
        this.gfx = gfx
        this.camera.name = 'eyes'
        this.sea = buildScene(light ? 360 : 760, light ? 2200 : 12000)
        this.hud = createHud(surface)
        const { renderer } = gfx
        renderer.toneMapping = ACESFilmicToneMapping
        renderer.toneMappingExposure = 1.05
        this.pipeline = createGlow(renderer, this.sea.scene, this.camera)
        this.wait()
        if (phone) {
            this.setMode('phone')
        }
    }

    setMode(mode: Mode): void {
        this.mode = mode
        this.modeS = 0
        this.hud.setMode(mode)
    }

    wait(): void {
        dropFirst(this.rider)
        this.trail = []
        this.falls = 0
        this.hands.yaw = BACK_YAW
        this.pitch = -0.16
        this.swingS = 0
        this.setMode('wait')
    }

    /** The first click, and the click after the end. */
    go(): void {
        this.sound.wake()
        if (this.mode === 'home' && this.modeS < 0.8) {
            return
        }
        if (this.mode === 'home') {
            this.wait()
        }
        if (this.mode !== 'phone') {
            this.setMode('ride')
        }
    }

    pause(): void {
        if (this.mode === 'ride') {
            this.setMode('pause')
            this.sound.quiet()
        }
    }

    turn(dx: number, dy: number): void {
        if (this.mode !== 'ride' && this.mode !== 'home') {
            return
        }
        this.hands.yaw += dx * 0.0021
        this.pitch = Math.max(-1.2, Math.min(1.2, this.pitch - dy * 0.0021))
    }

    key(name: string, down: boolean): void {
        if (down) {
            this.keys.add(name)
        } else {
            this.keys.delete(name)
        }
        if (down && name === 'KeyR' && (this.mode === 'ride' || this.mode === 'home')) {
            this.wait()
            this.setMode('ride')
        }
    }

    letGo(): void {
        this.keys.clear()
    }

    resize(width: number, height: number): void {
        this.camera.aspect = width / Math.max(1, height)
        this.camera.updateProjectionMatrix()
    }

    frame(dtS: number, drawn = true): void {
        const { rider, hands, hud, sound } = this
        this.modeS += dtS
        if (this.mode === 'ride' || this.mode === 'phone') {
            this.readKeys()
            this.swing(dtS)
            this.restS = Math.min(this.restS + dtS, 0.1)
            const { mode } = this
            // `watch` ends the ride in the middle of a frame.
            while (this.restS >= STEP_S && this.isMode(mode)) {
                this.restS -= STEP_S
                if (mode === 'phone') {
                    steadyMind(rider, hands)
                }
                stepRider(rider, hands)
                if (rider.timeS > this.trail.length * NOTE_S) {
                    this.trail.push(Math.round(rider.x))
                }
                this.watch()
            }
        } else if (this.mode === 'home') {
            // Out in the open light, slowly, until the next click.
            // The room spits you out over the open sea, and the eyes find the sun.
            const slow = dtS * (0.05 + 0.95 * smooth(3.4, 0.6, this.modeS))
            const ease = 1 - Math.exp(-dtS * 1.3)
            rider.x += Math.max(70, rider.vx) * slow
            rider.y += (11 - rider.y) * ease
            rider.z += (footAt(rider.x) - 3 - rider.z) * ease
            rider.contact *= 1 - ease
            rider.inside *= 1 - ease
            const look = ease * smooth(0.5, 1.5, this.modeS) * smooth(6, 4, this.modeS)
            hands.yaw += (0.5 - hands.yaw) * look
            this.pitch += (0.03 - this.pitch) * look
        } else if (this.mode === 'wait') {
            // Hanging in the air over the wave while it comes.
            rider.breakX = -118 + Math.sin(this.modeS * 0.5) * 12
            hands.yaw = BACK_YAW + Math.sin(this.modeS * 0.23) * 0.06
        }
        if (rider.landed > 3) {
            sound.land(rider.landed)
            this.dip = Math.min(0.75, rider.landed * 0.03)
        }
        this.moveCamera(this.mode === 'pause' ? 0 : dtS)
        this.sea.update(
            rider,
            this.camera,
            this.up,
            this.mode === 'pause' ? 0 : dtS,
            this.mode === 'ride' ? this.restS : 0,
        )
        rider.landed = 0
        sound.ride(rider, this.mode === 'ride')
        const speed = Math.hypot(rider.vx, rider.vy, rider.vz)
        hud.frame(rider.timeS, speed, rider.x, rider.breakX, this.ghostX(), this.gapS())
        hud.press(hands.side)
        if (drawn) {
            this.pipeline.render()
        }
    }

    private isMode(mode: Mode): boolean {
        return this.mode === mode
    }

    private swing(dtS: number): void {
        if (this.swingS >= SWING_S) {
            return
        }
        const before = smooth(0, SWING_S, this.swingS)
        this.swingS += dtS
        const step = smooth(0, SWING_S, this.swingS) - before
        this.hands.yaw += (0.12 - BACK_YAW) * step
        this.pitch += -0.08 * step
    }

    private readKeys(): void {
        if (this.mode === 'phone') {
            return
        }
        const { keys, hands } = this
        const right = keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0
        const left = keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0
        const on = keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0
        const back = keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0
        hands.side = right - left
        hands.ahead = on - back
        this.heldS += right * 0.016
        if (this.heldS > 2.2) {
            this.hud.learned()
        }
    }

    /** What happens at the ends: the foam, the back of the wave, the open sea. */
    private watch(): void {
        const { rider } = this
        if (rider.state === 'home') {
            if (this.mode === 'phone') {
                dropIn(rider, 0)
                return
            }
            this.hud.home(rider.timeS, this.best?.timeS ?? null, this.falls)
            if (this.best === null || rider.timeS < this.best.timeS) {
                this.best = { timeS: rider.timeS, trail: this.trail }
                try {
                    localStorage.setItem(KEEP, JSON.stringify(this.best))
                } catch {
                    // A private window keeps nothing.
                }
            }
            this.sound.home()
            this.setMode('home')
        } else if (rider.state !== 'riding') {
            this.falls += 1
            this.sound.fall()
            this.hud.fell(reasonOf(rider))
            dropIn(rider, DROPS.findLast((x) => x <= rider.x) ?? 0)
            this.hands.yaw = 0.08
            this.pitch = -0.2
        }
    }

    private ghostX(): number | null {
        const trail = this.best?.trail
        if (trail === undefined || this.mode === 'wait') {
            return null
        }
        const at = Math.min(trail.length - 1.001, this.rider.timeS / NOTE_S)
        const i = Math.floor(at)
        return (trail[i] ?? 0) + ((trail[i + 1] ?? 0) - (trail[i] ?? 0)) * (at - i)
    }

    /** Seconds behind the best ride at this place. */
    private gapS(): number | null {
        const trail = this.best?.trail
        if (trail === undefined || this.rider.x < 150 || this.mode !== 'ride') {
            return null
        }
        const i = trail.findIndex((x) => x >= this.rider.x)
        return i === -1 ? null : this.rider.timeS - i * NOTE_S
    }

    private moveCamera(dtS: number): void {
        const { rider, camera, hands, up } = this
        // Stand on the water: up is partly the wall's own up, so that the horizon leans with the wave.
        const wet = rider.contact
        up.x += (rider.nx * wet - up.x) * Math.min(1, dtS * 9)
        up.y += (Math.max(-1, rider.ny * wet + (1 - wet)) - up.y) * Math.min(1, dtS * 9)
        up.z += (rider.nz * wet - up.z) * Math.min(1, dtS * 9)
        this.dip *= Math.exp(-dtS * 7)
        const long = Math.max(0.2, up.length())
        const tall = 1.35 - this.dip
        const speed = Math.hypot(rider.vx, rider.vy, rider.vz)
        const rest = this.mode === 'ride' ? this.restS : 0
        const near = smooth(150, -40, rider.x - rider.breakX)
        this.lag += dtS * 31
        const shake = near * 0.09 + smooth(60, 110, speed) * 0.02
        camera.position.set(
            rider.x + rider.vx * rest + (up.x / long) * tall - (rider.vx / Math.max(1, speed)) * 0.55,
            rider.y + rider.vy * rest + (up.y / long) * tall + 0.25 + Math.sin(this.lag) * shake,
            rider.z + rider.vz * rest + (up.z / long) * tall + Math.sin(this.lag * 1.37) * shake,
        )
        keepOut(rider, camera.position, 0.85)
        const flat = Math.cos(this.pitch)
        this.look.set(Math.cos(hands.yaw) * flat, Math.sin(this.pitch), Math.sin(hands.yaw) * flat)
        this.eyeUp.set(0, 1, 0).addScaledVector(up, 0.42 * wet)
        camera.up.lerp(this.eyeUp.normalize(), Math.min(1, dtS * 5)).normalize()
        this.look.add(camera.position)
        camera.lookAt(this.look)
        const wide = 74 + 30 * smooth(30, 100, speed)
        if (Math.abs(camera.fov - wide) > 0.03) {
            camera.fov += (wide - camera.fov) * Math.min(1, dtS * 3 + 0.02)
            camera.updateProjectionMatrix()
        }
        this.gfx.renderer.toneMappingExposure = 1.05 + 0.5 * rider.inside
    }
}

/** To the phone's own share sheet, or the clipboard where there is none. True when it was copied. */
async function share(): Promise<boolean> {
    try {
        await navigator.share({ title: 'Breaker', url: location.href })
        return false
    } catch {
        await navigator.clipboard.writeText(location.href)
        return true
    }
}

/** One word for a fall, so that the next try can be different. */
function reasonOf(rider: Rider): string {
    if (rider.state === 'swallowed') {
        return 'the break caught you'
    }
    return rider.up > 1.05 ? 'over the back' : 'too slow, too low'
}

function invite(surface: HTMLElement): void {
    const box = el('div', 'br-phone')
    box.append(
        el(
            'p',
            '',
            'This wave is ridden with a mouse and a keyboard. Here it rides itself. Open it on a computer to ride.',
        ),
    )
    const send = el('button', '', 'Send the link to yourself')
    send.type = 'button'
    send.addEventListener('click', () => {
        void share().then((copied) => {
            send.textContent = copied ? 'Link copied' : 'Send the link to yourself'
            return copied
        })
    })
    box.append(send)
    surface.append(box)
}

async function main(): Promise<void> {
    const surface = document.querySelector<HTMLElement>('#breaker')
    if (surface === null) {
        return
    }
    const query = new URLSearchParams(location.search)
    const phone = query.has('phone') || !matchMedia('(any-pointer: fine)').matches
    const canvas = document.createElement('canvas')
    surface.append(canvas)
    let gfx: Gfx
    try {
        gfx = await openGfx(canvas, query)
    } catch (error) {
        sayItFailed(surface, error)
        return
    }
    const watch = new Watch(gfx, surface)
    const game = new Game(gfx, surface, phone, phone || query.get('light') === '1')
    const governor = new ResolutionGovernor(Math.min(phone ? 1.5 : 2, devicePixelRatio))
    const fit = (): void => {
        gfx.resize(surface.clientWidth, surface.clientHeight, governor.ratio)
        game.resize(surface.clientWidth, surface.clientHeight)
    }
    fit()
    addEventListener('resize', fit)
    if (phone) {
        invite(surface)
    } else {
        surface.addEventListener('mousedown', () => {
            if (document.pointerLockElement !== canvas) {
                // Some browsers refuse for a second after Escape; the game then plays on the free mouse.
                void Promise.resolve(canvas.requestPointerLock()).catch(() => null)
            }
            game.go()
        })
        document.addEventListener('pointerlockchange', () => {
            if (document.pointerLockElement === null) {
                game.pause()
            }
        })
        addEventListener('mousemove', (event) => {
            game.turn(event.movementX, event.movementY)
        })
        addEventListener('keydown', (event) => {
            if (event.code.startsWith('Arrow') || event.code === 'Space') {
                event.preventDefault()
            }
            game.key(event.code, true)
        })
        addEventListener('keyup', (event) => {
            game.key(event.code, false)
        })
        addEventListener('blur', () => {
            game.letGo()
            game.pause()
        })
    }
    const draw = (dtS: number, drawn = true): void => {
        game.frame(dtS, drawn)
    }
    const probe = {
        game,
        backend: gfx.backend,
        gfx,
        frameMs: 0,
        /** Let time pass without a screen: for bots and pictures. Only the last frame is drawn. */
        advance: (ms: number): void => {
            for (let left = ms; left > 0; left -= 1000 / 60) {
                draw(1 / 60, left <= 1000 / 60)
            }
        },
    }
    Object.assign(globalThis, { breaker: probe })
    if (query.get('step') === '1') {
        watch.draw(() => draw(1 / 60))
        return
    }
    let last = -1
    const loop = (nowMs: number): void => {
        const deltaMs = last < 0 ? 16.7 : Math.min(100, Math.max(0, nowMs - last))
        last = nowMs
        probe.frameMs += (deltaMs - probe.frameMs) * 0.05
        if (governor.update(deltaMs)) {
            fit()
        }
        if (watch.draw(() => draw(deltaMs / 1000))) {
            requestAnimationFrame(loop)
        }
    }
    requestAnimationFrame(loop)
}

await main()
