/** The spoon, the sock, the leaf, and the treat: where each one is, and who has it. */
import type { Mesh } from 'three'
import { Euler, Quaternion, Vector3 } from 'three'

import { clamp, damp } from '@stage/core/rng.ts'
import type { TrinketId } from '@stage/world/trinkets.ts'

import type { Dweller, Yard } from './company.ts'

/** How each thing lies on the ground, and how high its middle is then. */
const LYING: Record<TrinketId, { pose: Euler; lowM: number }> = {
    spoon: { pose: new Euler(0.4, 0, 0.05), lowM: 0.04 },
    sock: { pose: new Euler(-Math.PI / 2, 0, 1.45, 'XYZ'), lowM: 0.055 },
    leaf: { pose: new Euler(0.05, 0, 0.1), lowM: 0.02 },
    treat: { pose: new Euler(0.05, 0, -0.04), lowM: 0.012 },
    ball: { pose: new Euler(0.3, 0, 0.2), lowM: 0.16 },
    box: { pose: new Euler(0, 0, 0), lowM: 0.02 },
    stone: { pose: new Euler(0, 0, 0), lowM: 0 },
    hole: { pose: new Euler(0, 0, 0), lowM: 0 },
}
const IDS: readonly TrinketId[] = ['spoon', 'sock', 'leaf', 'treat', 'ball', 'box', 'stone', 'hole']
/** Where the spoon and the sock are on the first day. Nobody has asked how they came there. */
const HOMES = [
    ['spoon', -2.4, 1.9],
    ['sock', 2.7, 2.6],
] as const

interface Thing {
    mesh: Mesh
    holder: Dweller | null
    falling: boolean
    /** Meters a second, down. */
    speed: number
    floorY: number
    /** Heading on the ground. */
    turn: number
    lying: Quaternion
}

const UP = new Vector3(0, 1, 0)

export class Things {
    private readonly yard: Yard
    private readonly all: Record<TrinketId, Thing>
    private readonly spin = new Quaternion()

    constructor(yard: Yard) {
        this.yard = yard
        const make = (id: TrinketId): Thing => ({
            mesh: yard.hollow.trinkets.things[id],
            holder: null,
            falling: false,
            speed: 0,
            floorY: 0,
            turn: 0,
            lying: new Quaternion().setFromEuler(LYING[id].pose),
        })
        this.all = {
            spoon: make('spoon'),
            sock: make('sock'),
            leaf: make('leaf'),
            treat: make('treat'),
            ball: make('ball'),
            box: make('box'),
            stone: make('stone'),
            hole: make('hole'),
        }
        for (const [id, x, z] of HOMES) {
            this.put(id, x, z, 0, x * 2)
        }
    }

    at(id: TrinketId): Vector3 {
        return this.all[id].mesh.position
    }

    /** Puts it on the ground, or lets it fall from `highM` above the ground. */
    put(id: TrinketId, x: number, z: number, highM: number, turn: number): void {
        const { yard } = this
        const thing = this.all[id]
        this.release(thing)
        if (id === 'treat') {
            // Three things in the yard are enough to look at, and enough to draw.
            this.hide('leaf')
        }
        thing.floorY = yard.hollow.heightAt(x, z) + LYING[id].lowM * thing.mesh.scale.y
        thing.falling = highM > 0
        thing.speed = 0
        thing.turn = turn
        thing.mesh.position.set(x, thing.floorY + highM, z)
        thing.mesh.quaternion.copy(thing.lying).premultiply(this.spin.setFromAxisAngle(UP, turn))
        thing.mesh.visible = true
    }

    /** Into the mouth. */
    give(id: TrinketId, who: Dweller): void {
        for (const other of IDS) {
            const { holder, mesh } = this.all[other]
            if (holder === who && other !== id && mesh.parent !== who.creature.body.head) {
                // One mouth, one thing.
                this.drop(other)
            }
        }
        const thing = this.take(id, who)
        // The hollow of the spoon looks ahead, so that everybody can see that it is a spoon.
        thing.mesh.rotation.set(id === 'spoon' ? 1.15 : 0, 0, id === 'spoon' ? 0.08 : 0)
        who.creature.carry(thing.mesh)
    }

    /** Onto the head. */
    crown(id: TrinketId, who: Dweller): void {
        const thing = this.take(id, who)
        who.creature.wear(thing.mesh)
        // Over the brow, and not straight.
        const { headM } = who.creature.body.size
        thing.mesh.rotation.set(0.32, 0.35, 0.12)
        thing.mesh.position.y += headM * 0.03
        thing.mesh.position.z += headM * 0.2
    }

    /** Out of the mouth or off the head, to the ground below it. */
    drop(id: TrinketId): void {
        const { mesh, holder } = this.all[id]
        if (!holder) {
            return
        }
        const from = mesh.getWorldPosition(new Vector3())
        const high = from.y - this.yard.hollow.heightAt(from.x, from.z)
        this.put(id, from.x, from.z, Math.max(0.02, high - LYING[id].lowM), holder.creature.root.rotation.y + 0.6)
    }

    /** All that somebody has with it, to the ground. */
    dropAll(who: Dweller): void {
        for (const id of IDS) {
            if (this.all[id].holder === who) {
                this.drop(id)
            }
        }
    }

    sizeOf(id: TrinketId): number {
        return this.all[id].mesh.scale.y
    }

    /** One bite less. */
    resize(id: TrinketId, size: number): void {
        const { mesh } = this.all[id]
        mesh.visible = size > 0
        mesh.scale.setScalar(Math.max(0.01, size))
    }

    hide(id: TrinketId): void {
        const thing = this.all[id]
        this.release(thing)
        thing.mesh.visible = false
        thing.mesh.scale.setScalar(1)
    }

    update(dtS: number): void {
        for (const id of IDS) {
            const thing = this.all[id]
            if (!thing.falling) {
                continue
            }
            const { position } = thing.mesh
            // A leaf takes its time.
            const airy = id === 'leaf'
            thing.speed = airy ? damp(thing.speed, 0.9, 3, dtS) : thing.speed + 9 * dtS
            position.y -= thing.speed * dtS
            if (airy) {
                thing.turn += dtS * 2.2
                position.x += Math.sin(thing.turn * 1.9) * 0.5 * dtS
                position.z += Math.cos(thing.turn * 1.9) * 0.5 * dtS
                thing.mesh.quaternion.copy(thing.lying).premultiply(this.spin.setFromAxisAngle(UP, thing.turn))
                thing.mesh.rotateX(0.7 * Math.sin(thing.turn * 1.9))
            }
            if (position.y > thing.floorY) {
                continue
            }
            position.y = thing.floorY
            thing.mesh.quaternion.copy(thing.lying).premultiply(this.spin.setFromAxisAngle(UP, thing.turn))
            // One small bounce, and then it lies there.
            thing.speed = airy || thing.speed < 1.2 ? 0 : -thing.speed * 0.3
            thing.falling = thing.speed < 0
        }
    }

    private take(id: TrinketId, who: Dweller): Thing {
        const thing = this.all[id]
        this.release(thing)
        thing.holder = who
        thing.falling = false
        thing.mesh.visible = true
        // A hatchling finds a small end of it to hold.
        thing.mesh.scale.setScalar(clamp(who.creature.body.size.headM / 0.36, 0.7, 1.35))
        return thing
    }

    private release(thing: Thing): void {
        const { holder, mesh } = thing
        if (holder) {
            thing.holder = null
            // A mouth or a head lets go of whatever it has, and it has only this.
            if (mesh.parent === holder.creature.body.head) {
                holder.creature.wear(null)
            } else {
                holder.creature.carry(null)
            }
        }
        this.yard.hollow.trinkets.group.add(mesh)
    }
}
