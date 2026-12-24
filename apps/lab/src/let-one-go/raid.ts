/**
 * The rules of the game, without a picture. The bot in tools/let-one-go plays the same file.
 *
 * A raider who gets home with a crate leaves the way they walked behind as a trail. The next night most raiders pick
 * a trail and follow it. The rest have no way to follow: some find the vault from any side, the others lose their way.
 * Trails halve each night. The dead leave nothing.
 */
import { createRng } from '@cutaway/core'
import type { Rng } from '@cutaway/core'

import { EDGE, Land, wallDistance } from './land.ts'
import type { Spot, Wall, Way } from './land.ts'

export const STEP_S = 1 / 30
export const NIGHT_S = 30
export const NIGHTS = 6

/** Every number that sets how hard it is, in one place: the bot is what tunes them. */
export const RULES = {
    crates: 20,
    baitCrates: 3,
    guns: 3,
    walls: 6,
    /** Raiders each night. */
    raiders: [200, 220, 270, 340, 420, 500],
    /** Of the raiders without a trail, the share that finds the vault anyway. The place becomes known. */
    finders: [0.05, 0.08, 0.15, 0.23, 0.31, 0.38],
    /**
     * The share that follows trails is S / (S + doubt), where S is the strength of all trails together. The longer it
     * goes on, the fewer doubt.
     */
    doubt: [9, 9, 5, 3, 2, 1.4],
    gunRange: 50,
    gunShells: 40,
    gunReloadS: 0.32,
    speed: 43,
    carrySpeed: 0.86,
    wallSpeed: 0.2,
    vaultRadius: 21,
    /** A raider this close to the shed goes to look inside, once. */
    shedSight: 32,
    /** Whoever finds the shed empty goes home, unless they can see the vault from there. */
    vaultSight: 80,
    vaultSightEdge: 22,
    /** The share that sees through the bait and goes on to the vault, even from a shed far away. It grows. */
    wise: [0, 0.05, 0.08, 0.11, 0.14, 0.17],
} as const

export type Kind = 'gun' | 'wall' | 'shed'

export interface Piece extends Wall {
    readonly kind: Kind
    shells: number
    kills: number
    waitS: number
}

export type Goal = 'vault' | 'shed'

export interface Trail {
    readonly points: Spot[]
    readonly goal: Goal
    /** Where it leads: the shed may have moved since. */
    readonly end: Spot
    strength: number
}

/** What a raider is doing. `lost` wanders, `back` goes home with nothing, `carry` goes home with a crate. */
export type Doing = 'vault' | 'shed' | 'look' | 'lost' | 'back' | 'carry' | 'dead' | 'gone'

export interface Raider extends Spot {
    doing: Doing
    /** Follows the trail of others. */
    readonly follows: boolean
    readonly startS: number
    readonly pace: number
    /** Where in the stream they walk, beside its middle. */
    readonly aside: Spot
    readonly phase: number
    readonly path: Spot[]
    readonly way: Way | null
    readonly end: Spot
    readonly turns: Spot[]
    loot: Goal | null
    looked: boolean
    headX: number
    headY: number
}

export interface Happening extends Spot {
    readonly what: 'shot' | 'grab' | 'bait' | 'home' | 'empty'
    readonly from: Spot
    readonly raider: Raider
}

export interface Report {
    readonly night: number
    readonly raiders: number
    readonly shot: number
    readonly cratesLost: number
    readonly vaultHome: number
    readonly baitHome: number
    readonly fooled: number
    /** Went on from the empty shed to the vault. */
    readonly wise: number
}

const PATH_STEP = 7

export class Raid {
    readonly width: number
    readonly height: number
    readonly seed: number
    readonly vault: Spot
    readonly land: Land
    readonly pieces: Piece[] = []
    readonly reports: Report[] = []
    readonly happenings: Happening[] = []
    trails: Trail[] = []
    raiders: Raider[] = []
    crates: number = RULES.crates
    bait = 0
    /** 0 is the first night. */
    night = 0
    timeS = 0
    phase: 'day' | 'night' | 'over' = 'day'
    readonly #rng: Rng
    readonly #out: Spot = { x: 0, y: 0 }
    #reached = 0
    #fooled = 0
    #wise = 0
    #before: number = RULES.crates
    #toVault: Way | null = null
    #fresh: Trail[] = []

    constructor(seed: number, width: number, height: number) {
        this.seed = seed
        this.width = width
        this.height = height
        this.vault = { x: width / 2, y: height / 2 }
        this.land = new Land(seed, width, height)
        this.#rng = createRng(seed)
    }

    get shed(): Piece | undefined {
        return this.pieces.find((piece) => piece.kind === 'shed')
    }

    /** Raiders that got as far as the vault tonight. */
    get reached(): number {
        return this.#reached
    }

    /** Of tonight's raiders, the share that will follow a trail. */
    get following(): number {
        let strength = 0
        for (const trail of this.trails) {
            strength += trail.strength
        }
        return strength / (strength + (RULES.doubt[this.night] ?? 1))
    }

    left(kind: Kind): number {
        const most = kind === 'gun' ? RULES.guns : kind === 'wall' ? RULES.walls : 1
        return this.night === 0 ? 0 : most - this.pieces.filter((piece) => piece.kind === kind).length
    }

    place(kind: Kind, x: number, y: number, angle = 0): Piece | null {
        if (this.phase !== 'day' || this.left(kind) <= 0) {
            return null
        }
        const piece = { kind, x, y, angle, shells: RULES.gunShells, kills: 0, waitS: 0 }
        this.pieces.push(piece)
        this.move(piece, x, y)
        return piece
    }

    /** Inside the field, and not on top of the vault. */
    move(piece: Piece, x: number, y: number): void {
        piece.x = Math.max(12, Math.min(this.width - 12, x))
        piece.y = Math.max(12, Math.min(this.height - 12, y))
        const dx = piece.x - this.vault.x
        const dy = piece.y - this.vault.y
        const far = Math.hypot(dx, dy)
        const least = RULES.vaultRadius + 11
        if (far < least) {
            piece.x = this.vault.x + (far > 0 ? dx / far : 1) * least
            piece.y = this.vault.y + (far > 0 ? dy / far : 0) * least
        }
    }

    remove(piece: Piece): void {
        const at = this.pieces.indexOf(piece)
        if (at !== -1) {
            this.pieces.splice(at, 1)
        }
    }

    startNight(): void {
        this.phase = 'night'
        this.timeS = 0
        this.bait = this.shed ? RULES.baitCrates : 0
        this.#reached = 0
        this.#fooled = 0
        this.#wise = 0
        this.#before = this.crates
        this.#fresh = []
        this.happenings.length = 0
        for (const piece of this.pieces) {
            piece.shells = RULES.gunShells
            piece.kills = 0
            piece.waitS = 0
        }
        const walls = this.pieces.filter((piece) => piece.kind === 'wall')
        const plain = this.land.wayTo(this.vault, walls, null)
        this.#toVault = plain
        this.#muster(walls, plain)
    }

    /** Decide for every raider of the night when and where they come from, and what they know. */
    #muster(walls: readonly Wall[], plain: Way): void {
        // One way for each place that trails lead to, so that all the trails to one place act as one river.
        const ways = new Map<string, Way>()
        const wayOf = (trail: Trail): Way => {
            const key = `${trail.goal} ${Math.round(trail.end.x)} ${Math.round(trail.end.y)}`
            const known = ways.get(key)
            if (known) {
                return known
            }
            const alike = this.trails.filter((t) => t.goal === trail.goal && t.end.x === trail.end.x)
            const way = this.land.wayTo(trail.end, walls, this.land.wear(alike))
            ways.set(key, way)
            return way
        }
        const rng = this.#rng
        const count = RULES.raiders[this.night] ?? 500
        const finders = RULES.finders[this.night] ?? 0.5
        const followers = Math.round(count * this.following)
        const strengthOfAll = this.trails.reduce((sum, trail) => sum + trail.strength, 0)
        // Nobody knows the place on the first night: the few who find it come in four bands, each from its own side.
        const firstSide = rng.next()
        this.raiders = []
        for (let i = 0; i < count; i++) {
            const follows = i < followers
            const finds = !follows && Math.floor((i + 1) * finders) > Math.floor(i * finders)
            let trail: Trail | undefined
            if (follows) {
                let pick = rng.next() * strengthOfAll
                trail = this.trails.find((t) => (pick -= t.strength) <= 0) ?? this.trails.at(-1)
            }
            const start = { x: 0, y: 0 }
            const first = trail?.points[0]
            if (first) {
                start.x = first.x + rng.range(-16, 16)
                start.y = first.y + rng.range(-16, 16)
            } else {
                const band = (Math.floor((i * finders) % 4) + 0.5) / 4 + rng.range(-0.018, 0.018)
                this.#onEdge(this.night === 0 && finds ? firstSide + band : rng.next(), start)
            }
            const spread = trail ? 9 : 5
            const angle = rng.range(0, Math.PI * 2)
            const off = Math.sqrt(rng.next()) * spread
            this.raiders.push({
                ...start,
                doing: trail ? trail.goal : finds ? 'vault' : 'lost',
                follows,
                startS: 0.4 + rng.next() * (NIGHT_S - 11),
                pace: RULES.speed * rng.range(0.88, 1.14),
                aside: { x: Math.cos(angle) * off, y: Math.sin(angle) * off },
                phase: rng.range(0, 100),
                path: [{ ...start }],
                way: trail ? wayOf(trail) : finds ? plain : null,
                end: trail ? trail.end : this.vault,
                turns: follows || finds ? [] : this.#wander(start),
                loot: null,
                looked: false,
                headX: 0,
                headY: 0,
            })
        }
    }

    /** A point just outside the field, `share` of the way round it. */
    #onEdge(share: number, out: Spot): void {
        const w = this.width + EDGE * 2
        const h = this.height + EDGE * 2
        const along = (((share % 1) + 1) % 1) * 2 * (w + h)
        const [x, y] =
            along < w
                ? [along, 0]
                : along < w + h
                  ? [w, along - w]
                  : along < 2 * w + h
                    ? [2 * w + h - along, h]
                    : [0, 2 * (w + h) - along]
        out.x = x - EDGE
        out.y = y - EDGE
    }

    /** Someone who does not know the way: two guesses, neither near the vault, and then home. */
    #wander(start: Spot): Spot[] {
        const turns: Spot[] = []
        let from = Math.atan2(start.y - this.vault.y, start.x - this.vault.x)
        for (let i = 0; i < 2; i++) {
            from += this.#rng.range(-0.55, 0.55)
            const reach = this.#rng.range(0.62, 0.98)
            turns.push({
                x: this.vault.x + Math.cos(from) * reach * (this.width / 2),
                y: this.vault.y + Math.sin(from) * reach * (this.height / 2),
            })
        }
        return turns
    }

    step(): void {
        if (this.phase !== 'night') {
            return
        }
        this.happenings.length = 0
        this.timeS += STEP_S
        for (const raider of this.raiders) {
            if (raider.doing !== 'dead' && raider.doing !== 'gone' && raider.startS <= this.timeS) {
                this.#walk(raider)
            }
        }
        for (const piece of this.pieces) {
            if (piece.kind === 'gun') {
                this.#shoot(piece)
            }
        }
        const allGone = this.raiders.every((raider) => raider.doing === 'dead' || raider.doing === 'gone')
        if (this.timeS >= NIGHT_S || allGone) {
            this.#sunrise()
        }
    }

    #walk(raider: Raider): void {
        const head = this.#out
        this.#heading(raider, head)
        // A slow sway, different for everyone, so a stream looks like a crowd and tomorrow's trail is not today's.
        const sway = this.#sway(raider)
        const homeward = raider.doing === 'carry' || raider.doing === 'back'
        const bend = homeward ? sway * 0.4 : sway
        const x = head.x - head.y * bend
        const y = head.y + head.x * bend
        const length = Math.hypot(x, y) || 1
        raider.headX += (x / length - raider.headX) * 0.25
        raider.headY += (y / length - raider.headY) * 0.25
        let speed = raider.pace * (raider.doing === 'carry' ? RULES.carrySpeed : 1)
        for (const piece of this.pieces) {
            const near = Math.abs(piece.x - raider.x) < 34 && Math.abs(piece.y - raider.y) < 34
            if (near && piece.kind === 'wall' && wallDistance(piece, raider.x, raider.y) < 5) {
                speed = raider.pace * RULES.wallSpeed
            }
        }
        raider.x += raider.headX * speed * STEP_S
        raider.y += raider.headY * speed * STEP_S
        if (!homeward) {
            const last = raider.path.at(-1)
            if (!last || Math.hypot(raider.x - last.x, raider.y - last.y) > PATH_STEP) {
                raider.path.push({ x: raider.x, y: raider.y })
            }
        }
        this.#arrive(raider)
    }

    #sway(raider: Raider): number {
        const own = 0.7 + (raider.phase % 1) * 0.8
        return Math.sin(this.timeS * 1.7 * own + raider.phase) * 0.34 + Math.sin(this.timeS * 0.6 + raider.phase) * 0.28
    }

    /** Which way this raider wants to go. */
    #heading(raider: Raider, out: Spot): void {
        const { doing } = raider
        if (doing === 'vault' || doing === 'shed') {
            const near = Math.hypot(raider.end.x - raider.x, raider.end.y - raider.y)
            if (near > 26 && raider.way) {
                raider.way.at(raider.x - raider.aside.x, raider.y - raider.aside.y, out)
                return
            }
            this.#toward(raider, raider.end, out)
            return
        }
        if (doing === 'look') {
            this.#toward(raider, this.shed ?? raider.end, out)
            return
        }
        const goal = doing === 'lost' ? raider.turns[0] : raider.path.at(-1)
        if (goal) {
            this.#toward(raider, goal, out)
        } else {
            out.x = raider.headX
            out.y = raider.headY
        }
    }

    #toward(from: Spot, to: Spot, out: Spot): void {
        const dx = to.x - from.x
        const dy = to.y - from.y
        const length = Math.hypot(dx, dy) || 1
        out.x = dx / length
        out.y = dy / length
    }

    #arrive(raider: Raider): void {
        const { doing } = raider
        if (doing === 'carry' || doing === 'back') {
            this.#homeward(raider)
            return
        }
        const { shed } = this
        const shedFar = shed ? Math.hypot(shed.x - raider.x, shed.y - raider.y) : Infinity
        if (!raider.looked && doing !== 'look' && shedFar < RULES.shedSight) {
            raider.doing = 'look'
            raider.looked = true
            return
        }
        if (doing === 'look') {
            if (shedFar < 8) {
                this.#openShed(raider)
            }
        } else if (doing === 'vault') {
            if (Math.hypot(this.vault.x - raider.x, this.vault.y - raider.y) < RULES.vaultRadius) {
                this.#openVault(raider)
            }
        } else if (doing === 'shed') {
            // The shed was moved, and this is where it used to be.
            if (Math.hypot(raider.end.x - raider.x, raider.end.y - raider.y) < 9) {
                this.#goOnOrHome(raider)
            }
        } else if (doing === 'lost') {
            const turn = raider.turns[0]
            if (!turn || Math.hypot(turn.x - raider.x, turn.y - raider.y) < 14) {
                raider.turns.shift()
                if (raider.turns.length === 0) {
                    raider.doing = 'back'
                }
            }
        }
    }

    #openShed(raider: Raider): void {
        if (this.bait > 0) {
            this.bait -= 1
            raider.turns.length = 0
            raider.loot = 'shed'
            raider.doing = 'carry'
            this.#tell('bait', raider)
            return
        }
        this.#tell('empty', raider)
        this.#goOnOrHome(raider)
    }

    #goOnOrHome(raider: Raider): void {
        const far = Math.hypot(this.vault.x - raider.x, this.vault.y - raider.y)
        const sees = Math.max(0, Math.min(1, (RULES.vaultSight + RULES.vaultSightEdge - far) / RULES.vaultSightEdge))
        if (this.#rng.chance(Math.max(RULES.wise[this.night] ?? 0, sees))) {
            this.#wise += 1
            raider.doing = 'vault'
            // From here they know no trail, only the lights of the vault.
            Object.assign(raider, { end: this.vault, way: this.#toVault })
        } else {
            this.#fooled += 1
            raider.doing = 'back'
        }
    }

    #openVault(raider: Raider): void {
        this.#reached += 1
        if (this.crates > 0) {
            this.crates -= 1
            raider.turns.length = 0
            raider.loot = 'vault'
            raider.doing = 'carry'
            this.#tell('grab', raider)
        } else {
            raider.doing = 'back'
        }
    }

    #homeward(raider: Raider): void {
        const next = raider.path.at(-1)
        if (next && Math.hypot(next.x - raider.x, next.y - raider.y) < 8) {
            // The way they came is kept in `turns`, in the order they walked it.
            raider.path.pop()
            raider.turns.push(next)
        }
        if (raider.path.length > 0) {
            return
        }
        const { loot } = raider
        raider.doing = 'gone'
        if (loot) {
            const points = raider.turns.toReversed()
            const end = points.at(-1) ?? this.vault
            const { shed } = this
            const place = loot === 'vault' ? this.vault : shed ? { x: shed.x, y: shed.y } : end
            this.#fresh.push({ points: [...points, place], goal: loot, end: place, strength: 1 })
            this.#tell('home', raider)
        }
    }

    #shoot(gun: Piece): void {
        gun.waitS -= STEP_S
        if (gun.waitS > 0 || gun.shells <= 0) {
            return
        }
        let nearest: Raider | null = null
        let least: number = RULES.gunRange
        for (const raider of this.raiders) {
            if (raider.startS <= this.timeS && raider.doing !== 'dead' && raider.doing !== 'gone') {
                const far = Math.hypot(raider.x - gun.x, raider.y - gun.y)
                if (far < least) {
                    least = far
                    nearest = raider
                }
            }
        }
        if (!nearest) {
            // Nobody near: look again in a moment.
            gun.waitS = 0.1
            return
        }
        gun.waitS = RULES.gunReloadS
        gun.shells -= 1
        gun.kills += 1
        gun.angle = Math.atan2(nearest.y - gun.y, nearest.x - gun.x)
        // A crate that never leaves the field is picked up in the morning.
        this.#dropCrate(nearest)
        nearest.doing = 'dead'
        this.happenings.push({ what: 'shot', x: nearest.x, y: nearest.y, from: gun, raider: nearest })
    }

    #dropCrate(raider: Raider): void {
        if (raider.loot === 'vault') {
            this.crates += 1
        }
        raider.loot = null
    }

    #tell(what: Happening['what'], raider: Raider): void {
        this.happenings.push({ what, x: raider.x, y: raider.y, from: raider, raider })
    }

    /** The trails of tonight as they are so far, for the picture. */
    get fresh(): readonly Trail[] {
        return this.#fresh
    }

    #sunrise(): void {
        for (const raider of this.raiders) {
            if (raider.doing !== 'dead' && raider.doing !== 'gone') {
                this.#dropCrate(raider)
            }
        }
        for (const trail of this.trails) {
            trail.strength *= 0.5
        }
        this.trails = [...this.trails.filter((trail) => trail.strength > 0.1), ...this.#fresh]
        this.reports.push({
            night: this.night,
            raiders: this.raiders.length,
            shot: this.pieces.reduce((sum, piece) => sum + piece.kills, 0),
            cratesLost: this.#before - this.crates,
            vaultHome: this.#fresh.filter((trail) => trail.goal === 'vault').length,
            baitHome: this.#fresh.filter((trail) => trail.goal === 'shed').length,
            fooled: this.#fooled,
            wise: this.#wise,
        })
        this.night += 1
        this.phase = this.crates <= 0 || this.night >= NIGHTS ? 'over' : 'day'
    }
}
