/**
 * The picture and the sound: the ranch, whoever lives on it, the camera, and the hour. It knows where a creature
 * goes and never why. `story.ts` decides that.
 */
import type { Object3D } from 'three'
import { CanvasTexture, Mesh, MeshBasicMaterial, PlaneGeometry, Vector2, Vector3 } from 'three'

import type { Audio } from '@stage/audio/audio.ts'
import { createAudio } from '@stage/audio/audio.ts'
import type { Mood } from '@stage/audio/music.ts'
import { Rng, clamp, damp, lerp } from '@stage/core/rng.ts'
import { createCreature } from '@stage/creature/creature.ts'
import type { Lively } from '@stage/creature/creature.ts'
import type { ActionId, BodyState, Feeling, FolkActionId } from '@stage/creature/types.ts'
import { look } from '@stage/look/look.ts'
import type { Stage } from '@stage/look/stage.ts'
import { createStage } from '@stage/look/stage.ts'
import type { Looks } from '@stage/looks/looks.ts'
import type { Hollow, PlaceId, Weather } from '@stage/world/hollow.ts'
import { UPGRADES, UPGRADE_MAX, createHollow } from '@stage/world/hollow.ts'
import { SITE } from '@stage/world/terrain.ts'
import type { TrinketId } from '@stage/world/trinkets.ts'

import { Habits } from './habits.ts'
import { Hands } from './hands.ts'
import { Things } from './things.ts'
import { giveTreat } from './treat.ts'

export type View = 'gate' | 'home' | 'beast' | 'face' | 'jar' | 'ring' | 'tell' | 'supper' | 'work' | 'sky'

export interface Sky {
    /** 0 to 11. */
    monthOfYear: number
    hour: number
    weather: Weather
}

interface Waiter {
    left: number
    until: (() => boolean) | null
    done: () => void
}

/** Where the rancher has work, and what she does there. None of it is between the camera and the creature. */
const CHORES: readonly PlaceId[] = ['barn', 'trough', 'house', 'pond', 'haul']
/** She keeps this far from the creature while she has nothing to say. */
const ROOM_M = 3.5
const CHORE_ACTS: readonly ActionId[] = ['write', 'hips', 'ponder', 'dig', 'yawn']
const WEATHER_SOUND = {
    clear: 'clear',
    cloudy: 'cloud',
    rain: 'rain',
    storm: 'storm',
    snow: 'snow',
    mist: 'fog',
    windy: 'wind',
    petals: 'clear',
} as const
/** The poles of the fair stand every sixth of the way round. This looks between two of them. */
export const RING_TURN = 0.52
/** The post with the ribbons, beside the jump. */
const MARKER = { x: 9.05, z: 4.35, radius: 0.1 }
/** The cart at the stones has long handles, and nobody walks through it. */
const CART = { x: SITE.haul.x, z: SITE.haul.z, radius: 1.3 }
/** The name and the ticks, at the top of a phone. */
const TOP_PX = 90
/** Sides to look from, away from straight ahead. */
const ANGLES = [0.45, -0.45, 0.8, -0.8, 0.15, 1.2, -1.2, 1.6, -1.6, 2, -2] as const
const TOYS = ['ball', 'box', 'stone', 'hole'] as const
const SEASONS = ['spring', 'summer', 'autumn', 'winter'] as const

/** Boots stand in the grass, and not on it. Meters. */
const lowOf = (looks: Looks): number => (looks.dress ? 0.045 : 0)

export class Resident {
    spot?: Spot
    /** How wide its body was when the spot was made. */
    spotM?: number
    creature: Lively
    looks: Looks
    path: Vector3[] = []
    pace = 1
    /** Counts its journeys, so that an old one ends when a new one starts. */
    trip = 0
    /** Seconds until it thinks of something to do. Infinity while the story has it. */
    boredS = 2
    voiceAge = 0.6
    /** What it does again and again, while the story has it. */
    keeps: ActionId | null = null

    constructor(looks: Looks, creature: Lively) {
        this.looks = looks
        this.creature = creature
    }
}

type Spot = Mesh<PlaneGeometry, MeshBasicMaterial>

/** The dark spot under somebody. Without it, whoever stands in the rain hangs in the air. */
function contact(radiusM: number): Spot {
    const canvas = document.createElement('canvas')
    canvas.width = 64
    canvas.height = 64
    const pen = canvas.getContext('2d')
    if (pen) {
        const spot = pen.createRadialGradient(32, 32, 4, 32, 32, 32)
        spot.addColorStop(0, 'rgba(30, 16, 34, 0.62)')
        spot.addColorStop(0.55, 'rgba(30, 16, 34, 0.3)')
        spot.addColorStop(1, 'rgba(30, 16, 34, 0)')
        pen.fillStyle = spot
        pen.fillRect(0, 0, 64, 64)
    }
    const side = Math.min(1.1, radiusM) * 2.1
    const mesh = new Mesh(
        new PlaneGeometry(side, side).rotateX(-Math.PI / 2),
        new MeshBasicMaterial({
            map: new CanvasTexture(canvas),
            transparent: true,
            depthWrite: false,
            polygonOffset: true,
            polygonOffsetFactor: -4,
            polygonOffsetUnits: -40,
        }),
    )
    mesh.name = 'contact'
    mesh.position.y = 0.035
    return mesh
}

export class Place {
    readonly stage: Stage
    readonly hollow: Hollow
    readonly audio: Audio
    readonly rng = new Rng('ranch')
    hero: Resident | null = null
    rival: Resident | null = null
    elders: Resident[] = []
    /** The rancher. She lives here, whoever else does. */
    lead: Resident | null = null
    /** Where the thing stands that the creature works at. It belongs in the picture. */
    private bench: { x: number; z: number } | null = null
    /** She stands beside the creature, and a narrow picture makes room for her. */
    private joined = false
    /** Pixels of the page's bottom that the panel covers. The picture centers on what is left. */
    coveredPx = 0
    /** 3 when the player is in a hurry. */
    rate = 1
    /** The player asked the system for less motion. */
    private readonly steady = matchMedia('(prefers-reduced-motion: reduce)').matches
    /** The player has read this and wants the next thing. */
    skim = false
    /** Time in a long bout runs a little faster. */
    haste = 1
    /** From the middle of the ring to each fighter, meters. */
    spread = 1.5
    /** 1 leans in on the ring, for a last blow. */
    zoom = 0
    readonly hands: Hands
    readonly habits: Habits
    private readonly things: Things
    sky: Sky = { monthOfYear: 0, hour: 9, weather: 'clear' }

    private readonly waiters: Waiter[] = []
    private view: View = 'home'
    private orbit = 0
    private orbitWant = 0
    private lift = 0
    private closer = 1
    private readonly eye = new Vector3(0, 7, 18)
    private readonly aim = new Vector3(0, 1, 0)
    private readonly wantEye = new Vector3()
    private readonly wantAim = new Vector3()
    private readonly scratch = new Vector3()
    private jolt = 0
    private hitchS = 0
    private leaning = 0
    private lens = 32
    private readonly levels: number[] = UPGRADES.map(() => 0)
    private angle = 0.45
    private seenFrom = 0.45
    private cut = true

    constructor(canvas: HTMLCanvasElement) {
        const phone = Math.min(innerWidth, innerHeight) < 600
        this.stage = createStage(canvas)
        this.hollow = createHollow({ quality: phone ? 'phone' : 'full' })
        this.stage.scene.add(this.hollow.group)
        this.stage.scene.fog = this.hollow.fog
        this.audio = createAudio()
        this.things = new Things(this)
        this.habits = new Habits(this, this.things)
        this.hands = new Hands(this, (who) => {
            this.habits.leave(who)
        })
        this.stage.onFrame((dtS) => {
            this.hands.update(dtS)
            for (let i = 0; i < (this.skim ? 6 : this.rate); i++) {
                // A heavy blow holds the picture for a moment.
                const held = this.hitchS > 0
                this.hitchS -= dtS
                this.update(held ? dtS * 0.06 : dtS * this.haste)
            }
        })
        this.listen(canvas)
    }

    // --- time -------------------------------------------------------------------------------------------------

    /** Resolves after `seconds` of the stage's time. */
    wait(seconds: number): Promise<void> {
        return new Promise((done) => {
            this.waiters.push({ left: seconds, until: null, done })
        })
    }

    /** Resolves when `until` holds, or after `mostS`, so that nothing can hang the game. */
    waitFor(until: () => boolean, mostS: number): Promise<void> {
        return new Promise((done) => {
            this.waiters.push({ left: mostS, until, done })
        })
    }

    setSky(sky: Partial<Sky>, blendS: number): void {
        this.sky = { ...this.sky, ...sky }
        // The second month of a season is the middle of it. The first month of all is spring already.
        const season = Math.max(0, this.sky.monthOfYear - 0.8) / 3
        this.hollow.setSky({ hour: this.sky.hour, season, weather: this.sky.weather, blendS })
        this.soundScene()
    }

    private soundScene(): void {
        this.audio.setScene({
            hour: this.sky.hour,
            season: SEASONS[Math.floor(this.sky.monthOfYear / 3) % 4],
            weather: WEATHER_SOUND[this.sky.weather],
            place: this.view === 'ring' || this.view === 'tell' ? 'ring' : 'hollow',
        })
    }

    mood(mood: Mood): void {
        this.audio.setMood(mood)
    }

    // --- who lives here ---------------------------------------------------------------------------------------

    private make(looks: Looks, body: BodyState, detail: number): Resident {
        const lowM = lowOf(looks)
        const creature = createCreature(looks, body, {
            detail,
            heightAt: (x, z) => this.hollow.heightAt(x, z) - lowM,
        })
        const resident = new Resident(looks, creature)
        resident.voiceAge = body.age
        creature.onStep = (_foot, weight) => {
            this.audio.play('step', { weight, ground: this.ground(), pan: this.panOf(creature.root) })
        }
        creature.onVoice = (kind, strength) => {
            this.audio.speak(looks.voice, kind, { age: resident.voiceAge, strength, pan: this.panOf(creature.root) })
        }
        this.audio.warm(looks.voice, { age: body.age })
        const spot = contact(creature.radiusM)
        spot.position.y += lowM
        creature.root.add(spot)
        resident.spot = spot
        resident.spotM = creature.radiusM
        this.stage.scene.add(creature.root)
        return resident
    }

    private ground(): 'snow' | 'grass' {
        return this.sky.weather === 'snow' ? 'snow' : 'grass'
    }

    private panOf(root: Object3D): number {
        return clamp(this.scratch.copy(root.position).project(this.stage.camera).x * 0.7, -0.8, 0.8)
    }

    /** It is a month older. The dark spot under it grows as well. */
    age(resident: Resident, body: BodyState): void {
        const { creature, spot, spotM } = resident
        creature.setBody(body)
        resident.voiceAge = body.age
        spot?.scale.setScalar(Math.min(1.1, creature.radiusM) / Math.min(1.1, spotM ?? 1))
    }

    setHero(looks: Looks, body: BodyState): Resident {
        this.dismiss(this.hero)
        this.hero = this.make(looks, body, 1)
        this.audio.setMotif(looks.voice.motif)
        return this.hero
    }

    setRival(looks: Looks | null): Resident | null {
        this.dismiss(this.rival)
        this.rival = looks ? this.make(looks, { age: 0.6, girth: 0.1 }, 0.8) : null
        return this.rival
    }

    setLead(looks: Looks): Resident {
        this.lead = this.make(looks, { age: 0.6, girth: 0 }, 1)
        return this.lead
    }

    /** She says something: a murmur with the shape of the text, and her hands. Returns how long it takes, in seconds. */
    speak(text: string, act: FolkActionId): number {
        const { lead } = this
        if (!lead) {
            return 0
        }
        lead.boredS = Math.max(lead.boredS, 6)
        lead.creature.act(act)
        const heard = this.audio.babble(lead.looks.voice, text, { age: 0.6, pan: this.panOf(lead.creature.root) })
        return heard > 0 ? heard : text.length * 0.045
    }

    /** She stands beside the creature in the picture, and a little behind it. */
    standBy(cut = false): void {
        const { lead, hero } = this
        if (!lead || !hero) {
            return
        }
        const at = hero.creature.root.position
        // The camera stands on this side of it.
        const turn = this.view === 'home' ? 0 : this.angle
        // The jar's stones are right behind a creature that has just come out of it.
        const { jar } = this.hollow.places
        const behind = Math.hypot(at.x - jar.x, at.z - jar.z) < 4 ? 0.1 : 0.7
        const aside = hero.creature.radiusM * 0.7 + 0.7
        const x = at.x + Math.cos(turn) * aside - Math.sin(turn) * behind
        const z = at.z - Math.sin(turn) * aside - Math.cos(turn) * behind
        this.joined = true
        // It stays for this. A walk would take it out of the picture.
        this.habits.leave(hero)
        hero.path = []
        hero.trip++
        hero.creature.stop()
        hero.boredS = Math.max(hero.boredS, 12)
        if (cut) {
            this.put(lead, x, z, turn)
        } else {
            void this.comeOver(lead, x, z, turn)
        }
        lead.creature.lookAt(this.stage.camera.position)
    }

    /** She has said it, and goes back to work, well away from the creature. */
    private giveRoom(cut: boolean): void {
        const { lead, hero } = this
        if (!lead || !hero || this.view === 'gate') {
            return
        }
        const at = hero.creature.root.position
        const { x, z } = lead.creature.root.position
        if (Math.hypot(x - at.x, z - at.z) > ROOM_M) {
            return
        }
        lead.boredS = 6
        lead.creature.lookAt(null)
        const chore = this.choresAway().at(0) ?? 'barn'
        if (cut) {
            const spot = this.hollow.places[chore]
            this.put(lead, spot.x, spot.z, spot.heading)
        } else {
            void this.go(lead, chore, 1.6)
        }
    }

    /** Where she can work without standing in the picture. The farthest one comes first. */
    private choresAway(): PlaceId[] {
        const at = this.hero?.creature.root.position
        const far = (id: PlaceId): number => {
            const spot = this.hollow.places[id]
            return at ? Math.hypot(spot.x - at.x, spot.z - at.z) : 0
        }
        return CHORES.toSorted((a, b) => far(b) - far(a)).slice(0, 3)
    }

    private async comeOver(lead: Resident, x: number, z: number, turn: number): Promise<void> {
        const trip = ++lead.trip
        await this.goTo(lead, x, z, 2.2)
        if (lead.trip === trip) {
            lead.creature.turnTo(turn)
        }
    }

    setElders(list: readonly Looks[]): void {
        for (const elder of this.elders) {
            this.dismiss(elder)
        }
        this.elders = list.map((looks, i) => {
            const elder = this.make(looks, { age: 0.95, girth: 0.3 }, 0.5)
            const spot = this.hollow.places[i === 0 ? 'orchard' : 'barn']
            this.put(elder, spot.x, spot.z, spot.heading + Math.PI)
            return elder
        })
    }

    /** The ranch grows with the line: one step of one thing at a time, so that each step can be seen. */
    grow(steps: number): void {
        for (const [i, upgrade] of UPGRADES.entries()) {
            const level = clamp(Math.ceil((steps - i) / UPGRADES.length), 0, UPGRADE_MAX)
            if (this.levels[i] !== level) {
                this.levels[i] = level
                this.hollow.setUpgrade(upgrade, level)
            }
        }
    }

    private dismiss(resident: Resident | null): void {
        if (resident) {
            this.habits.leave(resident)
            this.stage.scene.remove(resident.creature.root)
            resident.creature.dispose()
            resident.spot?.geometry.dispose()
            resident.spot?.material.map?.dispose()
            resident.spot?.material.dispose()
        }
    }

    put(resident: Resident, x: number, z: number, heading: number): void {
        const { creature } = resident
        resident.path = []
        resident.trip++
        creature.stop()
        creature.root.position.set(x, this.hollow.heightAt(x, z) - lowOf(resident.looks), z)
        creature.root.rotation.y = heading
        creature.turnTo(heading)
    }

    feel(resident: Resident, feeling: Partial<Feeling>): void {
        resident.creature.feel(feeling)
    }

    // --- moving -----------------------------------------------------------------------------------------------

    /** Walks round what stands in the way. Resolves when it is there and faces the right way. */
    async go(resident: Resident, place: PlaceId, pace = 1.4): Promise<void> {
        const spot = this.hollow.places[place]
        const trip = ++resident.trip
        // A big one stops earlier, so that it does not stand in the thing it came for.
        const early = Math.max(0, resident.creature.radiusM - 0.55)
        await this.goTo(
            resident,
            spot.x - Math.sin(spot.heading) * early,
            spot.z - Math.cos(spot.heading) * early,
            pace,
        )
        if (resident.trip !== trip) {
            return
        }
        resident.creature.turnTo(spot.heading)
        await this.wait(0.45)
    }

    async goTo(resident: Resident, x: number, z: number, pace = 1.4): Promise<void> {
        this.route(resident, x, z, pace)
        const { trip } = resident
        const there = (): boolean => resident.path.length === 0 && !resident.creature.moving
        await this.waitFor(() => resident.trip !== trip || there(), 14)
        if (resident.trip === trip && resident.path.length > 0) {
            this.put(resident, x, z, resident.creature.root.rotation.y)
        }
    }

    route(resident: Resident, x: number, z: number, pace: number): void {
        const from = resident.creature.root.position
        const path = [new Vector3(x, 0, z)]
        // Each thing in the way adds a corner beside it.
        for (const thing of this.hollow.blocked) {
            const dx = x - from.x
            const dz = z - from.z
            const length = Math.hypot(dx, dz) || 1
            const along = ((thing.x - from.x) * dx + (thing.z - from.z) * dz) / length
            const side = ((thing.x - from.x) * dz - (thing.z - from.z) * dx) / length
            const room = thing.radius + resident.creature.radiusM * 0.8
            if (along > 0.3 && along < length - 0.3 && Math.abs(side) < room) {
                const push = (side > 0 ? -1 : 1) * (room + 0.35)
                const px = from.x + (dx / length) * along + (dz / length) * (side + push)
                const pz = from.z + (dz / length) * along - (dx / length) * (side + push)
                path.push(new Vector3(px, along, pz))
            }
        }
        const last = path.shift()
        path.sort((a, b) => a.y - b.y)
        resident.path = last ? [...path, last] : path
        resident.pace = pace
        this.nextLeg(resident)
    }

    private nextLeg(resident: Resident): void {
        const next = resident.path[0]
        if (next) {
            resident.creature.walkTo(next.x, next.z, resident.pace)
        }
    }

    async act(resident: Resident, action: ActionId): Promise<void> {
        await this.wait(resident.creature.act(action) * 0.92)
    }

    // --- the camera -------------------------------------------------------------------------------------------

    /** It is at its work there. The picture shows both. */
    lookAtWork(where: PlaceId, cut = false): void {
        this.bench = where in SITE ? SITE[where as keyof typeof SITE] : null
        this.look(this.bench ? 'work' : 'beast', cut, where)
        if (where === 'swim') {
            // Over the stones at the edge.
            this.lift = 0.45
        }
    }

    /** Puts it a few steps away from a place, on open ground, so that it still walks there. */
    near(resident: Resident, place: PlaceId): void {
        const { swim, pond } = this.hollow.places
        if (place === 'swim') {
            // From the grass, and in.
            this.put(resident, pond.x, pond.z, Math.atan2(swim.x - pond.x, swim.z - pond.z))
            return
        }
        const spot = this.hollow.places[place]
        const { radiusM } = resident.creature
        for (const off of [0, 0.6, -0.6, 1.2, -1.2, 1.8, -1.8]) {
            const x = spot.x - Math.sin(spot.heading + off) * 3
            const z = spot.z - Math.cos(spot.heading + off) * 3
            if (this.obstacles().every((thing) => Math.hypot(thing.x - x, thing.z - z) > thing.radius + radiusM)) {
                this.put(resident, x, z, Math.atan2(spot.x - x, spot.z - z))
                return
            }
        }
    }

    /** It turns to the player, and the picture stays. */
    turnToUs(resident: Resident): void {
        resident.creature.turnTo(this.angle - 0.4)
    }

    /** It turns away from its work far enough to show its face. */
    async cheat(resident: Resident): Promise<void> {
        const turn = resident.creature.root.rotation.y
        const by = Math.atan2(Math.sin(this.angle - turn), Math.cos(this.angle - turn))
        const over = Math.max(0, Math.abs(by) - 0.95)
        if (over > 0) {
            resident.creature.turnTo(turn + Math.sign(by) * over)
            await this.wait(0.35)
        }
    }

    /** A portrait: it turns to the camera, and the camera is there at once. */
    present(resident: Resident): void {
        this.look('face', true)
        const { x, z } = resident.creature.root.position
        this.put(resident, x, z, this.angle - 0.35)
        resident.creature.lookAt(null)
    }

    /** `where` is the place that the creature is on its way to. The picture is right when it arrives. */
    look(view: View, cut = false, where?: PlaceId): void {
        this.joined = false
        this.giveRoom(cut)
        if (view !== this.view) {
            this.orbitWant = 0
            this.lift = 0
        }
        this.view = view
        this.cut ||= cut
        this.findAngle(where)
        this.soundScene()
    }

    /** What a camera cannot see through: what one walks round, and things that one does not. */
    private obstacles(): readonly { x: number; z: number; radius: number; low?: true }[] {
        return [...this.hollow.blocked, MARKER, CART]
    }

    /** Nothing that it played with stays on the ground. */
    tidy(): void {
        for (const old of TOYS) {
            this.things.hide(old)
        }
    }

    /** What it plays or thinks with, on the ground before it, or between it and you when it is about to turn to you. */
    toy(resident: Resident, id: TrinketId | null, toUs = false): void {
        this.tidy()
        if (id !== null) {
            const { root, radiusM } = resident.creature
            const turn = toUs ? this.angle + 0.12 : root.rotation.y + 0.25
            const far = radiusM + 0.45
            this.things.put(
                id,
                root.position.x + Math.sin(turn) * far,
                root.position.z + Math.cos(turn) * far,
                // A hole does not fall down.
                id === 'hole' ? 0 : 0.9,
                turn,
            )
        }
    }

    /** A side to see its face from, with nothing in the way. A front view beats a clear one by a little. */
    private findAngle(where?: PlaceId): void {
        const hero = this.hero?.creature
        if (!hero) {
            return
        }
        const spot = where === undefined ? null : this.hollow.places[where]
        const { x, z } = spot ?? hero.root.position
        const { size } = this.stage
        const phone = size.width < size.height ? 1.45 : 1
        const reach =
            (this.view === 'face'
                ? 1.5 + hero.heightM * 1.35
                : this.view === 'work'
                  ? 5.4 + hero.heightM * 2
                  : 3.2 + hero.heightM * 2.6) * phone
        const inRing = this.rival !== null
        let best = -Infinity
        for (const off of ANGLES) {
            const turn = (spot?.heading ?? hero.root.rotation.y) + off
            const dx = Math.sin(turn)
            const dz = Math.cos(turn)
            let score = -Math.abs(off) * 0.4 - Math.max(0, Math.abs(off) - 1.2)
            if (this.view === 'work' && this.bench) {
                // From the side one sees both: who works, and at what.
                const bx = this.bench.x - x
                const bz = this.bench.z - z
                score += (Math.abs(bx * dz - bz * dx) / (Math.hypot(bx, bz) || 1)) * 0.7
            }
            // In the ring, the one it fights stands right in front of it.
            score -= inRing && Math.abs(off) < 0.75 ? 2 : 0
            for (const thing of this.obstacles()) {
                if (thing.low) {
                    continue
                }
                const along = (thing.x - x) * dx + (thing.z - z) * dz
                const side = Math.abs((thing.x - x) * dz - (thing.z - z) * dx)
                if (along > 0.4 && along < reach + thing.radius) {
                    // The picture is as wide as the creature there, and narrow at the camera.
                    const free = (side - thing.radius) / (0.45 + hero.radiusM * Math.max(0, 1 - along / reach))
                    score -= Math.max(0, 2.2 - Math.max(0, free) * 1.6)
                }
            }
            // The rim of the high ground has the fence and the trees.
            score -= inRing ? 0 : Math.max(0, Math.hypot(x + dx * reach, z + dz * reach) - 11) * 0.3
            if (score > best) {
                best = score
                this.angle = turn
            }
        }
        // The short way round.
        const lap = Math.PI * 2
        this.angle -= Math.round((this.angle - this.seenFrom) / lap) * lap
        this.seenFrom = this.angle
    }

    shake(amount: number): void {
        if (this.steady) {
            return
        }
        this.jolt = Math.max(this.jolt, amount)
    }

    /** Holds the picture still for a moment. */
    hitch(seconds: number): void {
        this.hitchS = seconds
    }

    private aimCamera(dtS: number): void {
        const { camera, size } = this.stage
        const tall = size.height - this.coveredPx
        const narrow = clamp(size.width / Math.max(1, tall), 0.45, 1.6)
        // A narrow picture needs more distance for the same width.
        const back = narrow < 1 ? lerp(1.55, 1, (narrow - 0.45) / 0.55) : 1
        const hero = this.hero?.creature
        const at = hero ? hero.root.position : this.hollow.places.meadow
        const tallM = hero?.heightM ?? 1.5
        // A page beside the picture, and not under it, leaves the picture its height.
        const beside = size.width >= 800 || size.width >= size.height * 1.3
        let distance = (4.6 + tallM * 1.7) * (beside ? 0.78 : 1)
        let height = 1.1 + tallM * 0.55
        let turn = 0
        let lens = 32
        let wideM = (hero?.radiusM ?? 0.6) * 2 + 0.3
        let highM = tallM * 1.25
        this.wantAim.set(at.x * 0.94, this.hollow.heightAt(at.x, at.z) + tallM * 0.72, at.z)
        if (this.view === 'beast') {
            distance = (3.2 + tallM * 2.6) * (narrow < 1 ? 0.84 : 1)
            height = 0.9 + tallM * 0.7
            turn = this.angle
            this.wantAim.set(at.x, this.hollow.heightAt(at.x, at.z) + tallM * 0.52, at.z)
        } else if (this.view === 'work' && this.bench) {
            const { bench } = this
            const apart = Math.min(4.5, Math.hypot(bench.x - at.x, bench.z - at.z))
            distance = (3.6 + tallM * 2 + apart * 0.8) * (narrow < 1 ? 0.84 : 1)
            height = 1.2 + tallM * 0.7
            turn = this.angle
            // How far to the side of the middle it stands.
            const aside = Math.abs((bench.x - at.x) * Math.cos(turn) - (bench.z - at.z) * Math.sin(turn)) * 0.38
            wideM += aside * 2
            this.wantAim.set(
                lerp(at.x, bench.x, 0.38),
                this.hollow.heightAt(at.x, at.z) + tallM * 0.5,
                lerp(at.z, bench.z, 0.38),
            )
        } else if (this.view === 'face' && hero) {
            distance = 1.5 + tallM * 1.35
            height = tallM * 0.12
            turn = this.angle
            this.wantAim.copy(hero.face)
            this.wantAim.y -= tallM * 0.08
        } else if (this.view === 'jar') {
            distance = 6.2
            height = 1.6
            this.wantAim.copy(this.hollow.jarMouth)
            this.wantAim.y -= 0.35
        } else if (this.view === 'ring') {
            const ring = this.hollow.places.ring
            // A tall picture has no room for two side by side, so it looks over the shoulder of the one you know.
            // It stands inside the rope, with a wider lens, so that no flag hangs in front.
            // On a phone the distance comes from the width of the two of them, so that neither is cut in half.
            const wide =
                2 * this.spread * Math.cos(0.98) + (hero?.radiusM ?? 0.6) + (this.rival?.creature.radiusM ?? 0.6)
            const fits = (wide + 0.5) / (2 * Math.tan((25 * Math.PI) / 180) * narrow)
            distance =
                narrow < 1
                    ? (fits / back) * (1 - this.leaning * 0.1)
                    : (2.4 + this.spread * 1.5) * (1 - this.leaning * 0.24)
            height = narrow < 1 ? 1.7 : 1.05
            lens = narrow < 1 ? 50 : 46
            turn = ring.heading + RING_TURN - (narrow < 1 ? 0.98 : 0)
            this.wantAim.set(ring.x, this.hollow.heightAt(ring.x, ring.z) + 0.9, ring.z)
        } else if (this.view === 'tell' && this.rival) {
            // Past the shoulder of the one you know, to the one you have to read.
            const other = this.rival.creature
            const { root } = other
            distance = 2.4 + other.heightM * (narrow < 1 ? 1.75 : 1.6)
            height = 0.35 + other.heightM * 0.2
            lens = 38
            turn = root.rotation.y + (narrow < 1 ? 0.62 : 0.72)
            // A long one has its face far from its middle.
            this.wantAim.set(
                lerp(root.position.x, other.face.x, 0.6),
                root.position.y + other.heightM * 0.62,
                lerp(root.position.z, other.face.z, 0.6),
            )
        } else if (this.view === 'supper') {
            // The one who eats, what it eats, and its face.
            const bowl = this.hollow.mealAt
            distance = 3.1 + tallM * 1.5
            height = 1 + tallM * 0.35
            turn = this.hollow.places.bowl.heading + 0.42
            this.wantAim.set((at.x + bowl.x) / 2, bowl.y + tallM * 0.42, (at.z + bowl.z) / 2)
        } else if (this.view === 'gate' && this.lead) {
            // From the road: her, the gate, and what is behind it.
            const { root, heightM } = this.lead.creature
            distance = 3.1
            height = 0.32
            turn = 0.3
            lens = 40
            this.wantAim.copy(root.position)
            this.wantAim.x += beside ? 0 : 0.2
            this.wantAim.y += heightM * 0.68
        } else if (this.view === 'sky') {
            distance = 17
            height = 4
            this.wantAim.set(0, 4.5, -4)
        }
        if (this.joined && this.lead && narrow < 1 && (this.view === 'home' || this.view === 'beast')) {
            const { root } = this.lead.creature
            const near = Math.hypot(root.position.x - at.x, root.position.z - at.z) < 3 ? 0.5 : 0
            this.wantAim.x = lerp(this.wantAim.x, root.position.x, near)
            this.wantAim.z = lerp(this.wantAim.z, root.position.z, near)
            // She is the taller one, and the name stands over the picture.
            this.wantAim.y = lerp(this.wantAim.y, root.position.y + this.lead.creature.heightM * 0.62, near)
            distance *= 1.22
            wideM += near > 0 ? Math.hypot(root.position.x - at.x, root.position.z - at.z) + 0.4 : 0
            highM = Math.max(highM, this.lead.creature.heightM * 1.15)
        }
        turn += this.orbit
        distance *= back
        if (hero && !beside && (this.view === 'home' || this.view === 'beast' || this.view === 'work')) {
            // The panel and the name leave a part of the page. All of it has to fit in there.
            const seen = 2 * Math.tan((lens * Math.PI) / 360)
            const free = Math.max(0.2, (tall - TOP_PX) / size.height)
            distance = Math.max(distance, (wideM * size.height) / (seen * size.width), highM / (seen * free))
        }
        distance *= this.closer
        this.wantEye.set(
            this.wantAim.x + Math.sin(turn) * distance,
            this.wantAim.y + height + this.lift * distance * 0.5,
            this.wantAim.z + Math.cos(turn) * distance,
        )
        const floor = this.hollow.heightAt(this.wantEye.x, this.wantEye.z) + 0.5
        this.wantEye.y = Math.max(this.wantEye.y, floor)

        const k = this.cut ? 1 : 1 - Math.exp(-2.6 * dtS)
        this.eye.lerp(this.wantEye, k)
        this.aim.lerp(this.wantAim, k)
        if (hero && this.view !== 'ring' && this.view !== 'tell' && this.view !== 'gate') {
            // It may walk past the camera, but never through it.
            const x = this.eye.x - at.x
            const z = this.eye.z - at.z
            const far = Math.max(0.01, Math.hypot(x, z))
            const push = Math.max(1, (hero.radiusM + (this.view === 'face' ? 1.3 : 2.2)) / far)
            this.eye.x = at.x + x * push
            this.eye.z = at.z + z * push
        }
        this.jolt = damp(this.jolt, 0, 7, dtS)
        this.leaning = damp(this.leaning, this.zoom, 6, dtS)
        camera.position.copy(this.eye)
        camera.position.x += (this.rng.next() - 0.5) * this.jolt
        camera.position.y += (this.rng.next() - 0.5) * this.jolt
        camera.lookAt(this.aim)
        this.clearTheWay(at)
        // Whatever stands well in front of what you look at gets out of the way.
        const reach = this.eye.distanceTo(this.aim)
        look.uClearM.value =
            this.view === 'jar' ? 1.2 : this.view === 'ring' || this.view === 'tell' ? reach * 0.9 : reach * 0.72
        this.lens = this.cut ? lens : damp(this.lens, lens, 3, dtS)
        camera.fov = this.lens
        this.cut = false
        camera.setViewOffset(
            size.width,
            size.height,
            beside ? -Math.min(205, size.width * 0.2) : 0,
            this.coveredPx / 2,
            size.width,
            size.height,
        )
    }

    /** The rancher has work to do, but not between the camera and the creature. */
    private clearTheWay(at: { x: number; z: number }): void {
        if (!this.lead) {
            return
        }
        const { root } = this.lead.creature
        const dx = at.x - this.eye.x
        const dz = at.z - this.eye.z
        const far = Math.hypot(dx, dz) || 1
        const x = root.position.x - this.eye.x
        const z = root.position.z - this.eye.z
        const along = (x * dx + z * dz) / far
        const aside = Math.abs(x * dz - z * dx) / far
        // Beside the creature, with something to say, she belongs in the picture.
        const speaks = this.joined && Math.hypot(root.position.x - at.x, root.position.z - at.z) < 3
        const blocks =
            !speaks && this.view !== 'gate' && this.view !== 'jar' && along < far + 0.2 && aside < 0.3 + along * 0.2
        root.visible = this.rival === null && !(blocks && along > -1)
    }

    // --- each frame -------------------------------------------------------------------------------------------

    private update(dtS: number): void {
        for (let i = this.waiters.length - 1; i >= 0; i--) {
            const waiter = this.waiters[i]
            waiter.left -= dtS
            if (waiter.left <= 0 || waiter.until?.() === true) {
                this.waiters.splice(i, 1)
                waiter.done()
            }
        }
        this.orbit = damp(this.orbit, this.orbitWant, 9, dtS)
        this.live(this.hero, dtS)
        this.live(this.rival, dtS)
        this.live(this.lead, dtS)
        for (const elder of this.elders) {
            this.live(elder, dtS)
        }
        this.habits.update()
        this.things.update(dtS)
        this.aimCamera(dtS)
        this.hollow.update(dtS, this.stage.camera.position)
    }

    private live(resident: Resident | null, dtS: number): void {
        if (!resident) {
            return
        }
        const { creature } = resident
        if (resident.path.length > 0 && !creature.moving) {
            resident.path.shift()
            this.nextLeg(resident)
        }
        if (resident.keeps !== null && creature.acting === null) {
            creature.act(resident.keeps)
        }
        resident.boredS -= dtS
        if (resident.boredS <= 0 && creature.acting === null && !creature.moving) {
            if (resident !== this.lead) {
                this.habits.amuse(resident)
            } else if (!this.joined) {
                this.chore(resident)
            }
        }
        creature.update(dtS)
        this.hollow.playful(creature.root.position.x, creature.root.position.z)
    }

    /** Leaves to fall at this time of year, 0 to 1. */
    get leaves(): number {
        return [0.25, 0.3, 1.6, 0][Math.floor(this.sky.monthOfYear / 3) % 4]
    }

    /**
     * Puts a treat down in front of the hero, who comes, eats it, and has an opinion. True when it was eaten. False,
     * and at once, while the story has the hero. It changes nothing in the farm.
     */
    treat(onGone?: () => void): Promise<boolean> {
        return giveTreat(this, this.habits, this.things, this.hero, onGone)
    }

    /** A ranch does not run itself. */
    private chore(lead: Resident): void {
        const { rng } = this
        lead.boredS = rng.range(6, 12)
        lead.creature.lookAt(null)
        if (rng.chance(0.5)) {
            lead.creature.act(rng.pick(CHORE_ACTS))
        } else {
            void this.go(lead, rng.pick(this.choresAway()), 1.1)
        }
    }

    // --- hands ------------------------------------------------------------------------------------------------

    private listen(canvas: HTMLCanvasElement): void {
        const down = new Map<number, Vector2>()
        let pinch = 0
        canvas.addEventListener('pointerdown', (event) => {
            this.audio.unlock()
            canvas.setPointerCapture(event.pointerId)
            const first = this.hands.letGo()
            if (first) {
                down.set(first.id, new Vector2(first.x, first.y))
            } else if (down.size === 0 && this.hands.press(event.pointerId, event.clientX, event.clientY)) {
                return
            }
            down.set(event.pointerId, new Vector2(event.clientX, event.clientY))
            pinch = 0
        })
        canvas.addEventListener('pointermove', (event) => {
            if (this.hands.move(event.pointerId, event.clientX, event.clientY)) {
                return
            }
            const last = down.get(event.pointerId)
            if (!last) {
                return
            }
            const dx = event.clientX - last.x
            const dy = event.clientY - last.y
            last.set(event.clientX, event.clientY)
            const [a, b] = [...down.values()]
            if (b) {
                const spread = a.distanceTo(b)
                if (pinch > 0) {
                    this.closer = clamp((this.closer * pinch) / spread, 0.55, 1.4)
                }
                pinch = spread
            } else {
                this.orbitWant -= dx * 0.006
                this.lift = clamp(this.lift + dy * 0.003, -0.15, 0.7)
            }
        })
        const up = (event: PointerEvent): void => {
            if (!this.hands.lift(event.pointerId, event.type === 'pointerup')) {
                down.delete(event.pointerId)
            }
        }
        canvas.addEventListener('pointerup', up)
        canvas.addEventListener('pointercancel', up)
        canvas.addEventListener(
            'wheel',
            (event) => {
                this.closer = clamp(this.closer * Math.exp(event.deltaY * 0.001), 0.55, 1.4)
            },
            { passive: true },
        )
    }

    headingTo(from: Vector3, to: Vector3): number {
        return Math.atan2(to.x - from.x, to.z - from.z)
    }
}
