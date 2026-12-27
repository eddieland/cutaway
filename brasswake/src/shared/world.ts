import { dice } from '../mesh.ts'
import { Hunt } from './hunt.ts'
import type { Action, Policy } from './hunt.ts'

interface Seat {
    id: number
    room: number
    epoch: number
    phone: boolean
    crossing: boolean
    hunt: Hunt
}

function room() {
    return { seats: new Set<Seat>(), winner: 0 }
}

// One process. Each yard advances its own encounters, then hands off after settlement.
export class World {
    readonly yards = [room(), room()] as const
    readonly players = new Map<number, Seat>()
    readonly random
    readonly policy
    beat = 0

    constructor(policy: Policy, seed: number) {
        this.random = dice(seed)
        this.policy = policy
    }

    join(id: number, phone: boolean) {
        if (this.players.has(id) || id <= 0 || id > 65535 || !Number.isInteger(id)) {
            throw new Error('Invalid seat')
        }
        const hunt = new Hunt(Math.floor(this.random() * 2 ** 32), this.beat)
        const seat = { id, room: 0, epoch: 1, phone, crossing: false, hunt }
        this.yards[0].seats.add(seat)
        this.players.set(id, seat)
    }

    order(id: number, epoch: number, at: number, action: Action | 'cross') {
        const seat = this.players.get(id)
        if (!seat || seat.epoch !== epoch) {
            return 'Moved'
        }
        if (action === 'cross') {
            if (at !== this.beat + 1 || seat.crossing) {
                return 'Refused'
            }
            seat.crossing = true
            return 'Crossing'
        }
        if (action === 'hunt' && seat.hunt.ended && at === this.beat + 1) {
            seat.hunt = new Hunt(Math.floor(this.random() * 2 ** 32), this.beat)
        }
        return seat.hunt.submit(action, at, this.policy)
    }

    tick() {
        this.beat++
        for (const yard of this.yards) {
            const finishers: number[] = []
            for (const { id, hunt } of yard.seats) {
                const live = !hunt.ended
                hunt.tick()
                if (live && !hunt.game.right.hp && hunt.game.left.hp) {
                    finishers.push(id)
                }
            }
            if (!yard.winner && finishers.length > 0) {
                yard.winner = finishers[Math.floor(this.random() * finishers.length)] ?? 0
            }
        }
        for (const seat of this.players.values()) {
            if (seat.crossing) {
                this.yards[seat.room]?.seats.delete(seat)
                seat.room = 1 - seat.room
                seat.epoch++
                seat.crossing = false
                this.yards[seat.room]?.seats.add(seat)
            }
        }
    }

    // Full replacement each tick. Seat order is physical order around the rail.
    frames(send: (id: number, view: DataView) => void) {
        for (const yard of this.yards) {
            const seats = [...yard.seats]
            for (const [index, me] of seats.entries()) {
                const count = Math.min(me.phone ? 16 : 64, seats.length)
                const frame = new DataView(new ArrayBuffer(16 + count * 12))
                frame.setUint32(0, this.beat)
                frame.setUint32(4, me.epoch)
                frame.setUint16(8, me.room)
                frame.setUint16(10, seats.length)
                frame.setUint16(12, yard.winner)
                frame.setUint16(14, count)
                for (let i = 0; i < count; i++) {
                    const offset = i % 2 ? (i + 1) / 2 : -i / 2
                    const seat = seats[(index + offset + seats.length) % seats.length]
                    if (seat) {
                        write(frame, 16 + i * 12, seat, this.policy)
                    }
                }
                send(me.id, frame)
            }
        }
    }
}

function write(frame: DataView, p: number, seat: Seat, policy: Policy) {
    const { hunt } = seat
    const { left, right } = hunt.game
    const hit = hunt.last
    frame.setUint16(p, seat.id)
    frame.setUint8(p + 2, left.hp)
    frame.setUint8(p + 3, right.hp)
    frame.setUint8(p + 4, left.tile * 8 + right.tile)
    frame.setUint8(p + 5, hit?.a.damage ?? 0)
    frame.setUint8(p + 6, hit?.b.damage ?? 0)
    frame.setUint8(
        p + 7,
        Number(hunt.started) |
            (Number(hit?.a.ringing) << 1) |
            (Number(hit?.a.first) << 2) |
            (Number(hit?.a.attempt) << 3) |
            (Number(hit?.b.attempt) << 4) |
            (Number(left.muted) << 5) |
            (Number(left.armed) << 6),
    )
    frame.setUint8(p + 8, Math.max(0, hunt.tell(policy) - hunt.beat))
    frame.setUint8(p + 9, left.bells)
    frame.setUint8(p + 10, left.food)
    frame.setUint8(p + 11, left.charge)
}

export function read(frame: DataView, index: number) {
    const p = 16 + 12 * index
    const flags = frame.getUint8(p + 7)
    const due = frame.getUint8(p + 8)
    return {
        id: frame.getUint16(p),
        hp: frame.getUint8(p + 2),
        ram: frame.getUint8(p + 3),
        boot: frame.getUint8(p + 4) >> 3,
        hoof: frame.getUint8(p + 4) % 8,
        cut: frame.getUint8(p + 5),
        stomp: frame.getUint8(p + 6),
        started: Boolean(flags & 1),
        rang: Boolean(flags & 2),
        first: Boolean(flags & 4),
        swung: Boolean(flags & 8),
        struck: Boolean(flags & 16),
        muted: Boolean(flags & 32),
        armed: Boolean(flags & 64),
        due: due ? frame.getUint32(0) + due : 0,
        bells: frame.getUint8(p + 9),
        food: frame.getUint8(p + 10),
        charge: frame.getUint8(p + 11),
    }
}
