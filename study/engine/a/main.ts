// Breaker app/main.ts, reduced to one drop, one record and one canvas. The game owns the page.
import { ResolutionGovernor } from '../breaker/core/governor.ts'
import { STEP_S } from '../breaker/core/rider.ts'
import { Eye } from '../breaker/eye.ts'
import { deck } from '../breaker/hud.ts'
import { AMBER, SAVE, Ride, blocks, crack } from '../breaker/room.ts'
import { water } from '../breaker/three.ts'
import { manual, ready } from '../probe.ts'

const hud = deck()
const sea = await water(hud.canvas, () => AMBER)
const governor = new ResolutionGovernor(Math.min(1.5, devicePixelRatio))
function fit() {
    sea.resize(innerWidth, innerHeight, governor.ratio)
}

function readBest() {
    try {
        const saved: unknown = JSON.parse(localStorage.getItem(SAVE) ?? '0')
        if (typeof saved === 'number' && Number.isInteger(saved) && saved >= 0 && saved <= blocks.length) {
            return saved
        }
    } catch {
        // A blocked store starts a new record.
    }
    return 0
}

class Game {
    ride = new Ride()
    eye = new Eye()
    paused = true
    keys = new Set<string>()
    finger = 0
    pointer = -1
    audio: AudioContext | null = null
    best = readBest()
    restS = 0
    last = -1

    get steer() {
        const right = this.keys.has('KeyD') || this.keys.has('ArrowRight')
        const left = this.keys.has('KeyA') || this.keys.has('ArrowLeft')
        return this.finger || Number(right) - Number(left)
    }
    pause() {
        this.paused = true
        this.keys.clear()
        this.finger = 0
        this.pointer = -1
        void this.audio?.suspend().catch(() => null)
    }
    go() {
        if (this.ride.done) {
            this.reset()
        }
        this.last = -1
        this.paused = false
        try {
            this.audio ??= new AudioContext()
            void this.audio.resume().catch(() => null)
        } catch {
            // The page can still be played.
        }
    }
    reset() {
        this.pause()
        this.ride = new Ride()
        this.eye = new Eye()
        this.eye.move(this.ride)
        this.restS = 0
    }
    tick() {
        const hit = this.ride.step(this.steer)
        this.eye.move(this.ride)
        if (hit !== -1) {
            this.ride.color = AMBER
            if (this.audio) {
                crack(this.audio, 740, 'triangle')
            }
            if (this.ride.score > this.best) {
                this.best = this.ride.score
                try {
                    localStorage.setItem(SAVE, JSON.stringify(this.best))
                } catch {
                    // Keep playing with the in-memory record.
                }
            }
        }
    }
    frame(dtS: number, draw = true) {
        if (!this.paused) {
            this.restS = Math.min(this.restS + dtS, 0.1)
            while (this.restS >= STEP_S - 1e-10) {
                this.restS -= STEP_S
                this.tick()
                if (this.ride.done) {
                    this.pause()
                    break
                }
            }
        }
        if (!draw) {
            return
        }
        hud.show(this.ride, this.paused, this.best, this.steer)
        sea.draw(this.ride, this.eye, this.paused ? 0 : dtS)
    }
}

const game = new Game()
function restart() {
    game.reset()
    game.go()
}

hud.pause.addEventListener('click', () => game.pause())
hud.resume.addEventListener('click', () => game.go())
hud.restart.addEventListener('click', restart)
addEventListener('keydown', (event) => {
    if (event.repeat) {
        return
    }
    if (event.code === 'KeyR') {
        restart()
    } else if (event.code === 'Escape' || event.code === 'KeyP') {
        if (game.paused) {
            game.go()
        } else {
            game.pause()
        }
    } else if (!game.paused) {
        game.keys.add(event.code)
    }
})
addEventListener('keyup', (event) => {
    game.keys.delete(event.code)
})

function steer(event: PointerEvent) {
    if (event.pointerId === game.pointer) {
        game.finger = event.clientX < innerWidth / 2 ? -1 : 1
    }
}
function release(event: PointerEvent) {
    if (event.pointerId === game.pointer) {
        game.finger = 0
        game.pointer = -1
    }
}
hud.canvas.addEventListener('pointerdown', (event) => {
    if (!event.isPrimary || game.paused) {
        return
    }
    game.pointer = event.pointerId
    hud.canvas.setPointerCapture(event.pointerId)
    steer(event)
})
hud.canvas.addEventListener('pointermove', steer)
hud.canvas.addEventListener('pointerup', release)
hud.canvas.addEventListener('pointercancel', release)
hud.canvas.addEventListener('lostpointercapture', release)
addEventListener('blur', () => game.pause())
document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
        game.pause()
    }
})
addEventListener('resize', fit)
function loop(now: number) {
    const ms = game.last < 0 ? 0 : Math.max(0, Math.min(100, now - game.last))
    game.last = now
    if (governor.update(ms)) {
        fit()
    }
    game.frame(ms / 1000)
    requestAnimationFrame(loop)
}
fit()
game.eye.move(game.ride)
game.frame(0)
ready(
    hud.canvas,
    (dt, draw) => game.frame(dt, draw),
    () => game.ride,
    () => game.paused,
)
if (!manual) {
    requestAnimationFrame(loop)
}
