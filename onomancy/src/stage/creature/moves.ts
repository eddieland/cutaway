import type { Move, MoveId } from './acting.ts'
import { both, brows, ears, fierce, heel, jump, lids, paw, stretchOut } from './acting.ts'
import { arc, hold, rise, swing } from './pose.ts'
import type { FolkActionId } from './types.ts'

/** The moves that all share. A plan may have its own in place of one: see `Plan.moves`. */
export const MOVES: Record<Exclude<MoveId, FolkActionId>, Move> = {
    greet: {
        lengthS: 2.2,
        beat: 0.3,
        play: (m) => {
            const { pose: p, u, side, temper, big } = m
            const up = hold(0.16, 0.3, 0.8, 1, u)
            const shy = Math.max(0, -temper.bold)
            jump(m, 0.13, 0.3, 0.09 * (1 - shy * 0.7), 0.12)
            paw(
                p,
                side,
                (m.upright ? -0.1 : 0.2) * up + swing(0.28, 0.84, 3, u) * 0.32,
                up * (m.upright ? 1.55 : 0.85) * big,
                up * 0.6,
            )
            p.roll -= side * up * (m.upright ? 0.05 : 0.1)
            p.shiftX -= side * up * 0.05
            p.crouch -= up * 0.15
            p.pitch -= up * (m.upright ? 0.04 : 0.12)
            p.headP += up * (shy * 0.45 - 0.16)
            p.headR += up * (0.28 + shy * 0.1) * side
            p.smile += up
            p.jaw += up * 0.3 * (1 - shy) + arc(0.16, 0.42, u) * 0.3
            lids(p, -0.12 * up, 0.42 * up)
            brows(p, 0.6 * up, -0.15 * up)
            ears(p, up * (0.8 - shy))
            p.wag += up * 1.2
            p.tailUp += up * 0.6
            p.blush += up * (0.3 + shy * 0.7)
            m.voice(0.18, 'hello', 0.8 - shy * 0.35)
        },
    },
    eat: {
        lengthS: 3.1,
        beat: 0.26,
        play: (m) => {
            const { pose: p, u, side, temper } = m
            const down = hold(0.06, 0.2, 0.52, 0.64, u)
            const bites = Math.max(0, Math.sin((u - 0.17) * Math.PI * 2 * 9)) * hold(0.17, 0.2, 0.5, 0.53, u)
            const chew = hold(0.6, 0.66, 0.82, 0.86, u)
            p.bow += down + bites * 0.07
            p.jaw += bites * 0.75 + chew * (0.12 + 0.13 * Math.sin(m.t * 19))
            p.smirk += chew * Math.sin(m.t * 9.5) * 0.7
            p.headR += chew * Math.sin(m.t * 9.5) * 0.1 + down * side * 0.08
            p.headP -= chew * 0.12 + arc(0.8, 0.94, u) * 0.3
            p.neckP -= arc(0.82, 0.94, u) * 0.2
            lids(p, down * 0.25 + chew * 0.45, chew * 0.3)
            p.smile += chew * 0.7 + rise(0.84, 0.92, u)
            p.tongue += arc(0.86, 1, u) * 0.7
            p.jaw += arc(0.86, 1, u) * 0.18
            ears(p, -down * 0.25 + rise(0.84, 0.9, u) * 0.6)
            p.wag += down * 0.5 + rise(0.8, 0.9, u)
            p.tailUp += down * 0.5
            p.gazeY -= down * 0.35
            p.gazeOn += down
            p.crouch += Math.max(0, temper.busy) * bites * 0.08
            p.blush += rise(0.7, 0.9, u) * 0.4
            m.voice(0.2, 'munch', 0.8)
            m.voice(0.32, 'munch', 0.7)
            m.voice(0.43, 'munch', 0.8)
            m.voice(0.64, 'munch', 0.45)
            m.voice(0.88, 'happy', 0.5)
        },
    },
    refuse: {
        lengthS: 2,
        beat: 0.3,
        play: (m) => {
            const { pose: p, u, side, big } = m
            const no = swing(0.08, 0.6, 2.5, u)
            const snub = rise(0.5, 0.66, u) * (1 - rise(0.93, 1, u))
            const on = hold(0.03, 0.12, 0.92, 1, u)
            p.shiftZ -= on * 0.07
            p.pitch -= on * 0.07
            p.headY += no * 0.62 * big + snub * 0.75 * side
            p.headP -= snub * 0.42 - (1 - snub) * on * 0.12
            p.twist += no * 0.12
            p.jaw -= on * 0.05
            p.smile -= on * 0.9
            lids(p, on * (0.55 + snub * 0.6), on * 0.45)
            brows(p, -0.3 * on + snub * 0.9, 0.7 * on)
            ears(p, -on * 0.8)
            p.tailUp += snub * 0.7
            p.puff += snub * 0.6
            m.voice(0.12, 'grumble', 0.75)
        },
    },
    nap: {
        lengthS: 3.5,
        beat: 0.5,
        staysS: 9,
        play: (m) => {
            const { pose: p, u, side, t } = m
            const nod = arc(0.08, 0.24, u) * 0.5
            const lie = rise(0.24, 0.5, u)
            const slow = Math.sin(t * 1.9)
            lids(p, rise(0, 0.1, u) * 0.55 + rise(0.2, 0.4, u) * 0.7, rise(0.2, 0.4, u) * 0.9)
            p.headP += nod
            p.crouch += lie * 1.02
            // Chin on the ground, legs wherever they fall.
            p.bow += lie * (m.upright ? 0.34 : 0.62)
            p.squash += lie * 0.09
            p.wide += lie * (m.upright ? 0 : 0.3)
            p.tailUp -= lie * 0.9
            p.puff += lie * slow * 0.45
            p.headR += lie * side * 0.22
            p.headY += lie * side * 0.35
            p.side += lie * side * 0.3
            p.roll += lie * side * 0.06
            ears(p, -lie * 0.5)
            p.earDroop += lie * 0.6
            p.tailCurl += lie * 0.25
            p.tailSide += lie * side * 0.5
            p.jaw += lie * Math.max(0, slow) * 0.16
            p.smile += lie * 0.4
            brows(p, lie * 0.15, -lie * 0.3)
            m.voice(0.14, 'sigh', 0.4)
            m.voice(0.58, 'snore', 0.6)
            m.voice(0.94, 'snore', 0.6)
        },
    },
    wake: {
        lengthS: 2.2,
        beat: 0.5,
        play: (m) => {
            const { pose: p, u, side } = m
            const bed = 1 - rise(0.12, 0.3, u)
            const long = hold(0.24, 0.4, 0.58, 0.7, u)
            p.crouch += bed * 0.9
            // One eye first.
            const first = 1 - rise(0.04, 0.12, u)
            const second = 1 - rise(0.2, 0.32, u)
            const shut = long * 0.9
            p.lidL += Math.max(shut, side > 0 ? first : second)
            p.lidR += Math.max(shut, side > 0 ? second : first)
            stretchOut(m, long)
            const shake = swing(0.7, 0.96, 3, u)
            p.headR += shake * 0.4
            p.twist += shake * 0.12
            ears(p, rise(0.66, 0.8, u) * 0.6)
            p.smile += rise(0.7, 0.85, u) * 0.6
            m.voice(0.38, 'sigh', 0.5)
        },
    },
    shake: {
        lengthS: 1.7,
        beat: 0.5,
        play: (m) => {
            const { pose: p, u, big, t } = m
            // Starts at the nose and leaves by the tail.
            const head = hold(0.06, 0.16, 0.5, 0.62, u)
            const body = hold(0.2, 0.32, 0.68, 0.8, u)
            const tail = hold(0.4, 0.5, 0.86, 0.96, u)
            const w = t * 34
            p.headR += Math.sin(w) * head * 0.75 * big
            p.headP += head * 0.3
            p.twist += Math.sin(w - 1.2) * body * 0.42 * big
            p.roll += Math.sin(w - 2) * body * 0.24 * big
            p.tailSide += Math.sin(w - 3) * tail * 1.4
            p.wide += body * 0.12
            p.crouch += body * 0.2
            p.squash += body * 0.05
            p.flare += body * 0.8
            lids(p, head * 1.1, head * 0.8)
            p.smile -= head * 0.2
            p.smile += rise(0.75, 0.9, u) * 0.8
            p.earL += Math.sin(w - 1) * head
            p.earR -= Math.sin(w - 1) * head
        },
    },
    sniff: {
        lengthS: 1.9,
        beat: 0.4,
        play: (m) => {
            const { pose: p, u, side, t } = m
            const on = hold(0.05, 0.2, 0.82, 1, u)
            const puffs = Math.max(0, Math.sin(t * 17)) * on
            p.bow += on * 0.62
            p.reach += on * 0.18
            p.headY += swing(0.2, 0.85, 1, u) * 0.4 * side
            p.headP -= puffs * 0.1
            p.squash -= puffs * 0.02
            brows(p, 0.4 * on, 0)
            ears(p, on * 0.7)
            p.gazeY -= on * 0.3
            p.gazeOn += on * 0.8
            p.pupil += on * 0.25
            p.tailUp += on * 0.35
            m.voice(0.86, 'ask', 0.4)
        },
    },
    dig: {
        lengthS: 2.8,
        beat: 0.4,
        play: (m) => {
            const { pose: p, u, side, big, t } = m
            const on = hold(0.05, 0.16, 0.7, 0.78, u)
            const w = t * 15
            p.bow += on * 0.55
            p.crouch += on * 0.12
            for (const s of [1, -1] as const) {
                const a = w + (s > 0 ? 0 : Math.PI)
                const reach = m.upright ? 0.2 : 0
                paw(
                    p,
                    s,
                    -0.12 * on,
                    on * (Math.max(0, Math.sin(a)) * 0.42 * big - reach * 2),
                    on * (Math.cos(a) * 0.4 + 0.25 + reach),
                )
            }
            p.roll += Math.sin(w) * 0.07 * on
            p.headR += Math.sin(w) * 0.06 * on
            p.wag += on * 1.2
            p.tailUp += on * 0.9
            lids(p, on * 0.3, on * 0.4)
            brows(p, -0.2 * on, 0.35 * on)
            p.tongue += on * 0.6
            p.jaw += on * 0.18
            ears(p, -on * 0.4 + rise(0.78, 0.86, u) * 0.9)
            // Then it looks up to see whether anybody saw.
            const look = hold(0.76, 0.84, 0.94, 1, u)
            p.headP -= look * 0.12
            p.headR += look * 0.3 * side
            p.smile += look
            for (let i = 0; i < 6; i++) {
                m.thud(0.18 + i * 0.09, i % 2, 0.28)
            }
            m.voice(0.82, 'happy', 0.6)
        },
    },
    play: {
        lengthS: 2.7,
        beat: 0.5,
        play: (m) => {
            const { pose: p, u, side, big } = m
            const bow = hold(0.04, 0.13, 0.3, 0.36, u) + hold(0.8, 0.86, 0.94, 1, u)
            // The front goes down and the rump stays up.
            p.pitch += bow * (m.upright ? 0.35 : 0.42)
            p.crouch += bow * 0.35
            both(p, bow * 0.15, 0, bow * 0.4)
            p.headP -= bow * 0.3
            p.wag += 1.4
            p.tailUp += 0.8
            jump(m, 0.36, 0.52, 0.16, 0.05)
            jump(m, 0.6, 0.76, 0.18, 0.05)
            const go = rise(0.36, 0.5, u) - 2 * rise(0.6, 0.74, u) + rise(0.82, 0.96, u)
            p.hopX += go * side * 0.16
            p.spin += go * side * 0.5 * big
            p.roll -= go * side * 0.12
            p.headR += go * side * 0.3
            p.smile += 1
            p.jaw += 0.28 + arc(0.36, 0.8, u) * 0.3
            p.tongue += 0.5
            lids(p, -0.15, 0.3)
            brows(p, 0.6, 0)
            ears(p, 0.4)
            m.voice(0.1, 'ask', 0.6)
            m.voice(0.4, 'happy', 0.8)
            m.voice(0.64, 'happy', 0.9)
        },
    },
    dance: {
        lengthS: 3.5,
        beat: 0.5,
        play: (m) => {
            const { pose: p, u, side, big } = m
            const on = hold(0.02, 0.08, 0.92, 1, u)
            // Eight counts: six from side to side, then once around.
            const count = u * 8
            const beat = Math.abs(Math.sin(count * Math.PI))
            const lean = Math.sin(count * Math.PI) * hold(0.02, 0.1, 0.72, 0.78, u) * side
            p.shiftX += lean * 0.1 * big
            p.roll -= lean * 0.2 * big
            p.headR += lean * 0.45
            p.headY += lean * 0.3
            p.twist += lean * 0.2
            p.side += lean * 0.2
            p.crouch += on * (0.35 * (1 - beat) - 0.12)
            p.squash += on * (0.09 - beat * 0.13)
            const up = m.upright ? 0.9 : 0.5
            // Arms in for the spin, as a skater does.
            const wide = 0.3 * on - hold(0.72, 0.8, 0.9, 0.97, u) * 0.5
            paw(p, 1, wide, Math.max(0, -lean) * up, Math.max(0, -lean) * 0.35)
            paw(p, -1, wide, Math.max(0, lean) * up, Math.max(0, lean) * 0.35)
            jump(m, 0.76, 0.93, 0.14, 0.05)
            const around = rise(0.76, 0.93, u)
            p.spin += around >= 1 ? 0 : around * Math.PI * 2 * side
            p.smile += on
            lids(p, on * (0.35 - beat * 0.35), on * 0.6)
            brows(p, 0.5 * on * beat, 0)
            p.jaw += on * beat * 0.3
            ears(p, on * (beat - 0.3))
            p.wag += on * 1.2
            p.tailUp += on * 0.7
            p.flare += on * beat * 0.7
            p.blush += on * 0.4
            for (let i = 1; i < 6; i++) {
                m.thud(i / 8, i % 2, 0.4)
            }
            m.voice(0.06, 'happy', 0.7)
            m.voice(0.38, 'happy', 0.7)
            m.voice(0.78, 'happy', 1)
        },
    },
    sulk: {
        lengthS: 3.3,
        beat: 0.3,
        play: (m) => {
            const { pose: p, u, side } = m
            const on = hold(0.04, 0.18, 0.93, 1, u)
            const peek = hold(0.6, 0.63, 0.76, 0.79, u)
            const huff = arc(0.2, 0.42, u)
            p.sit += on * 0.9
            p.yaw += on * 0.5 * side
            p.side += on * 0.3 * side
            p.headY += on * 0.75 * side - peek * 0.35 * side
            p.headP += on * 0.4 - huff * 0.25
            p.neckP += on * 0.25 - huff * 0.2
            p.puff += huff * 0.9 - rise(0.4, 0.5, u) * on * 0.3
            p.bend += on * 0.15
            p.smile -= on
            lids(p, on * 0.5 - peek * 0.2, on * 0.35)
            brows(p, -0.2 * on, 0.55 * on - peek * 0.8)
            ears(p, -on * 0.9)
            p.earDroop += on * 0.6
            p.tailUp -= on * 0.5
            p.tailSide += Math.sin(m.t * 6) * 0.3 * on
            p.gazeX += (peek > 0.5 ? -0.5 : 0.35) * side * on
            p.gazeOn += on
            m.voice(0.38, 'sigh', 0.7)
            m.voice(0.82, 'grumble', 0.4)
        },
    },
    startle: {
        lengthS: 1.4,
        beat: 0.18,
        play: (m) => {
            const { pose: p, u, side, big, temper } = m
            const wide = hold(0, 0.05, 0.7, 1, u)
            const air = hold(0.05, 0.1, 0.24, 0.32, u)
            const scared = 1 - Math.max(0, temper.bold) * 0.6
            p.hop += arc(0.06, 0.3, u) * 0.2 * big * scared
            p.hopZ -= rise(0.08, 0.3, u) * 0.12 * scared * (1 - rise(0.7, 1, u))
            p.squash -= air * 0.2
            p.squash += hold(0.29, 0.34, 0.4, 0.55, u) * 0.18
            p.crouch += hold(0.29, 0.36, 0.75, 1, u) * 0.5 * scared
            both(p, air * 0.35, air * 0.45, air * 0.2)
            for (const s of [1, -1] as const) {
                heel(p, s, air * 0.3, air * 0.1, -air * 0.2)
            }
            p.headP -= air * 0.3
            p.shiftZ -= hold(0.3, 0.4, 0.75, 1, u) * 0.06
            p.headR += hold(0.3, 0.4, 0.8, 1, u) * 0.15 * side
            lids(p, -0.42 * wide, -0.4 * wide)
            brows(p, wide, -0.4 * wide)
            p.pupil -= wide * 0.45
            p.smile -= wide * 0.5
            p.jaw += hold(0.02, 0.08, 0.3, 0.5, u) * 0.6
            ears(p, wide * 1.2)
            p.tailUp += wide
            p.puff += wide * 0.6
            p.flare += air * 1.3
            p.shiver += hold(0.35, 0.45, 0.8, 1, u) * 0.6 * scared
            m.voice(0.06, 'yelp', 0.9)
            m.thud(0.3, -1, 0.7)
        },
    },
    nuzzle: {
        lengthS: 2.6,
        beat: 0.4,
        play: (m) => {
            const { pose: p, u, side } = m
            const on = hold(0.08, 0.28, 0.84, 1, u)
            const rub = Math.sin((u - 0.25) * Math.PI * 2 * 2.6) * hold(0.25, 0.35, 0.78, 0.86, u)
            p.shiftZ += on * 0.09
            p.pitch += on * 0.08
            p.reach += on * 0.22
            p.headP += on * 0.14 - rub * 0.1
            p.headR += side * (on * 0.42 + rub * 0.2)
            p.headY += side * (rub * 0.34 - on * 0.1)
            p.shiftX += side * rub * 0.03
            p.roll += side * on * 0.05
            lids(p, on * 1.05, on * 0.8)
            brows(p, 0.35 * on, -0.4 * on)
            p.smile += on
            p.blush += on
            ears(p, -on * 0.45)
            p.earDroop += on * 0.4
            p.wag += on * 0.8
            p.tailUp += on * 0.5
            m.voice(0.3, 'happy', 0.45)
            m.voice(0.66, 'sigh', 0.3)
        },
    },
    yawn: {
        lengthS: 2.6,
        beat: 0.45,
        play: (m) => {
            const { pose: p, u, side } = m
            const draw = hold(0.05, 0.4, 0.56, 0.74, u)
            const wide = hold(0.16, 0.42, 0.56, 0.68, u)
            const smack = hold(0.76, 0.8, 0.9, 0.96, u) * Math.max(0, Math.sin(m.t * 15))
            p.headP -= draw * 0.42
            p.neckP -= draw * 0.2
            p.headR += draw * side * 0.16
            p.puff += draw * 0.9
            p.crouch -= draw * 0.1
            p.shiftZ -= draw * 0.03
            p.jaw += wide * 1.05 + smack * 0.15
            p.tongue += wide * 0.8
            lids(p, wide * 1.1 + rise(0.66, 0.76, u) * 0.4, wide * 0.8)
            brows(p, wide * 0.7, -wide * 0.4)
            ears(p, -draw * 0.8)
            p.smile += rise(0.7, 0.8, u) * 0.35
            m.voice(0.24, 'sigh', 0.7)
        },
    },
    scratch: {
        lengthS: 2.3,
        beat: 0.5,
        play: (m) => {
            const { pose: p, u, side, t } = m
            const on = hold(0.06, 0.24, 0.8, 0.96, u)
            const itch = Math.sin(t * 38) * hold(0.24, 0.3, 0.74, 0.8, u)
            if (m.handy) {
                paw(p, side, on * (m.upright ? -0.25 : 0.1), on * (m.upright ? 1.2 : 0.95) + itch * 0.14, on * 0.35)
                p.roll += on * side * 0.08
            } else {
                p.sit += on
                heel(p, side, on * 0.35, on * 1.05 + itch * 0.16, on * 1.15)
                p.roll -= on * side * 0.12
                p.side += on * side * 0.35
            }
            p.headR -= on * side * 0.5 + itch * 0.06
            p.headY += on * side * 0.35
            p.headP += on * 0.15
            lids(p, on * 0.7, on * 0.6)
            p.smile += on * 0.9
            p.smirk += on * side * 0.5
            p.tongue += on * 0.7
            p.jaw += on * 0.22
            ears(p, itch * 0.3 - on * 0.3)
            m.voice(0.5, 'happy', 0.35)
        },
    },
    proud: {
        lengthS: 2.5,
        beat: 0.35,
        play: (m) => {
            const { pose: p, u, side, big } = m
            const dip = arc(0, 0.16, u)
            const on = hold(0.12, 0.28, 0.88, 1, u)
            p.crouch += dip * 0.3 - on * 0.22
            p.puff += on * 1.5 * big
            p.pitch -= on * 0.17 * big
            p.squash -= on * 0.05
            p.neckP -= on * 0.25
            p.headP -= on * 0.34
            p.headY += (hold(0.3, 0.42, 0.55, 0.65, u) - hold(0.58, 0.7, 0.86, 0.95, u)) * 0.5 * side
            lids(p, on * 0.55, on * 0.3)
            brows(p, on * 0.7, on * 0.1)
            p.smile += on * 0.8
            p.smirk += on * 0.5 * side
            ears(p, on * 0.8)
            p.tailUp += on * 1.3
            p.tailCurl += on * 0.3
            both(p, m.upright ? 0.25 * on : 0, m.upright ? 0.15 * on : 0, m.upright ? -0.3 * on : 0)
            m.voice(0.24, 'happy', 0.8)
        },
    },
    cower: {
        lengthS: 2.7,
        beat: 0.2,
        play: (m) => {
            const { pose: p, u, side } = m
            const on = hold(0.02, 0.1, 0.86, 1, u)
            const peek = hold(0.5, 0.56, 0.86, 0.92, u)
            p.crouch += on * 0.88
            p.squash += on * 0.08
            p.shiftZ -= on * 0.09
            p.pitch += on * 0.05
            p.neckP += on * 0.15
            p.headP += on * (0.5 - peek * 0.32)
            p.headY += on * 0.2 * side
            p.reach -= on * 0.12
            // Hands, wings or a paw over the eyes.
            if (m.upright) {
                both(p, -0.5 * on, on * (1.15 - peek * 0.5), 0.75 * on)
            } else {
                paw(p, side, -0.1 * on, on * (0.75 - peek * 0.35), on * 0.7)
            }
            p.shiver += on * 1.1
            lids(p, on * (0.9 - peek * 1.25), on * (0.6 - peek * 0.8))
            brows(p, on * 0.7, -on)
            p.pupil -= on * 0.3
            p.smile -= on * 0.9
            ears(p, -on * 1.3)
            p.earDroop += on * 0.3
            p.tailUp -= on * 1.2
            p.gazeY += peek * 0.3
            p.gazeOn += peek * 0.5
            m.voice(0.08, 'yelp', 0.5)
            m.voice(0.6, 'ask', 0.3)
        },
    },
    haul: {
        lengthS: 2.8,
        beat: 0.6,
        play: (m) => {
            const { pose: p, u, t } = m
            const on = hold(0.06, 0.18, 0.84, 0.94, u)
            const tug = 0.5 + 0.5 * Math.sin((u - 0.2) * Math.PI * 2 * 4)
            p.shiftZ += on * (0.05 + tug * 0.09)
            p.pitch += on * (m.upright ? 0.5 : 0.16)
            p.crouch += on * (0.32 - tug * 0.12)
            p.headP += on * (0.42 - tug * 0.25)
            p.neckP += on * 0.35
            p.reach += on * tug * 0.12
            p.puff += on * 0.6
            p.shiver += on * tug * 0.5
            for (const s of [1, -1] as const) {
                const step = Math.max(0, Math.sin(t * 6.5 + (s > 0 ? 0 : Math.PI)))
                heel(p, s, 0, step * 0.18 * on, (step - 0.5) * 0.3 * on)
            }
            both(p, 0.1 * on, m.upright ? 0.25 * on : 0, (m.upright ? 0.5 : -0.1) * on)
            lids(p, on * 0.5, on * 0.55)
            brows(p, -0.4 * on, 0.9 * on)
            p.smile -= on * 0.6
            p.jaw += on * 0.1
            ears(p, -on * 0.7)
            const phew = hold(0.88, 0.93, 0.97, 1, u)
            p.tongue += phew
            p.jaw += phew * 0.35
            m.voice(0.2, 'grumble', 0.7)
            m.voice(0.62, 'grumble', 0.9)
            m.voice(0.92, 'sigh', 0.5)
            for (let i = 0; i < 4; i++) {
                m.thud(0.3 + i * 0.16, i % 2, 0.5)
            }
        },
    },
    leap: {
        lengthS: 1.9,
        beat: 0.52,
        play: (m) => {
            const { pose: p, u, side } = m
            const wind = hold(0.04, 0.2, 0.27, 0.33, u)
            const air = hold(0.32, 0.38, 0.6, 0.7, u)
            p.crouch += wind * 0.35
            p.pitch += wind * 0.12 - hold(0.3, 0.36, 0.42, 0.52, u) * 0.4 + hold(0.52, 0.62, 0.68, 0.76, u) * 0.3
            p.wag += wind
            jump(m, 0.33, 0.7, 0.62, 0.26)
            both(p, air * 0.1, air * 0.25, air * 0.55)
            for (const s of [1, -1] as const) {
                heel(p, s, air * 0.1, air * 0.1, -air * 0.6)
            }
            p.headP -= air * 0.2 - wind * 0.1
            lids(p, wind * 0.25 - air * 0.3, wind * 0.4)
            brows(p, air * 0.7, wind * 0.5)
            p.smile += air * 0.6 + rise(0.76, 0.9, u)
            p.jaw += air * 0.5
            p.tailUp += air * 0.8
            p.headR += rise(0.8, 0.9, u) * 0.15 * side
            m.voice(0.34, 'happy', 0.8)
        },
    },
    ponder: {
        lengthS: 3.1,
        beat: 0.8,
        play: (m) => {
            const { pose: p, u, side } = m
            const on = hold(0.05, 0.18, 0.72, 0.78, u)
            const other = hold(0.4, 0.5, 0.72, 0.78, u)
            const got = hold(0.76, 0.82, 0.94, 1, u)
            p.sit += on * 0.6
            p.headR += side * (on * 0.42 - other * 0.8)
            p.headP -= on * 0.12
            p.gazeX += side * (on * 0.4 - other * 0.75)
            p.gazeY += on * 0.42
            p.gazeOn += on
            paw(p, side, -0.3 * on, on * (m.upright ? 1.15 : 0.55), on * 0.55)
            p.browL += on * (side > 0 ? 0.9 : -0.5)
            p.browR += on * (side > 0 ? -0.5 : 0.9)
            p.lidL += on * (side > 0 ? 0 : 0.35)
            p.lidR += on * (side > 0 ? 0.35 : 0)
            p.smirk += on * 0.8 * side
            p.smile -= on * 0.15
            ears(p, on * 0.2 + got)
            p.tailSide += Math.sin(m.t * 3) * 0.6 * on
            jump(m, 0.79, 0.88, 0.05, 0.03)
            p.crouch -= got * 0.15
            p.smile += got
            brows(p, got, 0)
            lids(p, -got * 0.3, 0)
            m.voice(0.16, 'ask', 0.5)
            m.voice(0.8, 'happy', 0.8)
        },
    },
    balance: {
        lengthS: 3,
        beat: 0.5,
        play: (m) => {
            const { pose: p, u, side, t } = m
            const on = hold(0.06, 0.22, 0.84, 0.95, u)
            const wobble = Math.sin(t * 5.2) * (0.5 + u) * on
            heel(p, side, 0.2 * on, 0.55 * on, -0.1 * on)
            if (m.upright) {
                paw(p, 1, 0.6 * on, (0.75 + wobble * 0.5) * on, 0)
                paw(p, -1, 0.6 * on, (0.75 - wobble * 0.5) * on, 0)
            } else {
                paw(p, -side as 1 | -1, 0.15 * on, 0.5 * on, 0.35 * on)
            }
            p.shiftX -= side * on * 0.05
            p.roll += wobble * 0.13 + side * on * 0.1
            p.headR -= wobble * 0.22
            p.side += wobble * 0.1
            p.tailSide -= wobble * 1.1
            p.tailUp += on * 0.6
            p.crouch -= on * 0.08
            p.tongue += on
            p.jaw += on * 0.12
            p.gazeY -= on * 0.25
            p.gazeOn += on * 0.7
            lids(p, -0.1 * on, 0.25 * on)
            brows(p, 0.5 * on, 0.25 * on)
            ears(p, wobble * 0.5)
            const done = rise(0.88, 0.95, u)
            p.smile += done
            m.voice(0.6, 'ask', 0.4)
            m.voice(0.92, 'happy', 0.6)
        },
    },
    brace: {
        lengthS: 2.4,
        beat: 0.4,
        play: (m) => {
            const { pose: p, u } = m
            const on = hold(0.04, 0.16, 0.84, 0.96, u)
            const push = hold(0.2, 0.34, 0.74, 0.84, u)
            p.crouch += on * 0.5
            p.wide += on * 0.3
            p.shiftZ += on * 0.05 - push * 0.1
            p.pitch += on * (m.upright ? 0.35 : 0.1)
            p.headP += on * 0.5
            p.neckP += on * 0.3
            p.puff += on * 0.9
            p.shiver += push
            p.squash += on * 0.06
            lids(p, on * (0.35 + push * 0.55), on * 0.6)
            brows(p, -0.4 * on, on * 0.9)
            p.smile -= on * 0.8
            p.jaw += push * 0.08
            ears(p, -on)
            both(p, on * 0.15, m.upright ? 0.45 * on : 0, on * (m.upright ? 0.6 : 0.2))
            p.tailUp -= on * 0.4
            m.voice(0.22, 'grumble', 0.7)
            m.thud(0.14, -1, 0.5)
        },
    },
    rush: {
        lengthS: 1.6,
        beat: 0.5,
        play: (m) => {
            const { pose: p, u, big } = m
            const back = hold(0.03, 0.2, 0.32, 0.38, u)
            const dash = rise(0.36, 0.5, u)
            const home = rise(0.6, 0.84, u)
            const hit = hold(0.49, 0.52, 0.56, 0.7, u)
            p.shiftZ -= back * 0.13
            p.crouch += back * 0.45 + hit * 0.2
            p.squash += back * 0.1 - hold(0.35, 0.4, 0.46, 0.5, u) * 0.14 + hit * 0.18
            p.pitch += back * 0.12 + hold(0.36, 0.42, 0.52, 0.6, u) * 0.18
            p.hopZ += (dash - home) * 0.85 * big
            p.hop += arc(0.36, 0.5, u) * 0.1 + arc(0.6, 0.82, u) * 0.12
            p.headP += back * 0.2 + hold(0.34, 0.42, 0.5, 0.56, u) * 0.5 - hit * 0.2
            p.neckP += dash * (1 - home) * 0.3
            fierce(p, hold(0.02, 0.1, 0.7, 1, u))
            p.jaw += hold(0.28, 0.36, 0.48, 0.54, u) * 0.5
            p.flare += (dash - home) * 0.8
            m.voice(0.26, 'roar', 0.8)
            m.thud(0.36, -1, 0.5)
            m.thud(0.5, -1, 1)
            m.thud(0.82, -1, 0.3)
        },
    },
    slam: {
        lengthS: 1.7,
        beat: 0.53,
        play: (m) => {
            const { pose: p, u, big } = m
            const wind = hold(0.02, 0.12, 0.16, 0.24, u)
            const rear = hold(0.14, 0.32, 0.45, 0.53, u)
            const down = hold(0.5, 0.54, 0.64, 0.86, u)
            p.crouch += wind * 0.4 - rear * 0.25 + down * 0.65
            p.pitch += down * 0.22 - rear * (m.upright ? 0.4 : 0.75) * big
            p.bend -= rear * 0.12
            p.hop += arc(0.36, 0.53, u) * 0.12
            both(p, rear * 0.2 + down * 0.15, rear * (m.upright ? 1.7 : 0.85), rear * 0.5 + down * 0.3)
            p.squash += down * 0.24 - rear * 0.12
            p.puff += rear * 1.2
            p.headP += down * 0.35 - rear * 0.25
            fierce(p, hold(0.04, 0.14, 0.8, 1, u))
            p.jaw += rear * 0.8
            p.flare += rear + down
            p.tailUp += down
            m.voice(0.22, 'roar', 1)
            m.thud(0.53, -1, 1)
        },
    },
    trick: {
        lengthS: 1.8,
        beat: 0.62,
        play: (m) => {
            const { pose: p, u, side } = m
            const feint = hold(0.04, 0.12, 0.17, 0.24, u) - hold(0.2, 0.28, 0.34, 0.42, u)
            p.shiftX += feint * side * 0.12
            p.roll -= feint * side * 0.14
            p.headR += feint * side * 0.4
            p.headY += feint * side * 0.35
            p.crouch += hold(0.04, 0.12, 0.36, 0.42, u) * 0.3
            jump(m, 0.44, 0.68, 0.24, 0.06)
            const around = rise(0.44, 0.68, u)
            p.spin += around >= 1 ? 0 : around * Math.PI * 2 * side
            p.hopZ += hold(0.44, 0.62, 0.72, 0.92, u) * 0.35
            const paws = hold(0.46, 0.52, 0.66, 0.74, u)
            both(p, paws * 0.45, paws * 0.45, paws * 0.2)
            p.smile += 0.9
            p.smirk += 0.6 * side
            p.lidL += side > 0 ? 0.45 : 0
            p.lidR += side > 0 ? 0 : 0.45
            p.browL += side > 0 ? -0.2 : 0.8
            p.browR += side > 0 ? 0.8 : -0.2
            p.tongue += rise(0.68, 0.76, u)
            p.jaw += 0.1 + rise(0.68, 0.76, u) * 0.12
            ears(p, 0.4)
            p.tailUp += 0.8
            p.wag += 1
            m.voice(0.08, 'ask', 0.5)
            m.voice(0.46, 'happy', 0.9)
        },
    },
    guard: {
        lengthS: 1.7,
        beat: 0.3,
        play: (m) => {
            const { pose: p, u } = m
            const on = hold(0.02, 0.12, 0.84, 1, u)
            const jolt = hold(0.36, 0.4, 0.44, 0.6, u)
            p.crouch += on * 0.55
            p.wide += on * 0.2
            p.puff += on * 0.8
            p.squash += on * 0.1 + jolt * 0.1
            p.shiftZ -= jolt * 0.1 - on * 0.02
            p.headP += on * 0.5
            p.neckP += on * 0.15
            p.reach -= on * 0.15
            if (m.upright) {
                both(p, -0.45 * on, 1.05 * on, 0.8 * on)
            } else {
                paw(p, m.side, -0.3 * on, 0.7 * on, 0.65 * on)
            }
            lids(p, on * 0.35 + jolt * 0.6, on * 0.55)
            brows(p, -0.5 * on, on)
            p.smile -= on * 0.7
            ears(p, -on)
            p.tailUp -= on * 0.3
            m.voice(0.1, 'grumble', 0.5)
        },
    },
    dodge: {
        lengthS: 1.1,
        beat: 0.3,
        play: (m) => {
            const { pose: p, u, side, big } = m
            const out = rise(0.1, 0.32, u) - rise(0.6, 0.88, u)
            const lean = hold(0.08, 0.22, 0.4, 0.6, u)
            p.hopX += out * side * 0.42 * big
            p.hop += arc(0.1, 0.34, u) * 0.12 + arc(0.6, 0.88, u) * 0.08
            p.roll += lean * side * 0.28
            p.headR += lean * side * 0.35
            p.side += lean * side * 0.4
            p.crouch += hold(0.3, 0.38, 0.5, 0.64, u) * 0.45 + hold(0, 0.05, 0.08, 0.14, u) * 0.4
            p.squash += hold(0.32, 0.37, 0.42, 0.56, u) * 0.12 - lean * 0.06
            lids(p, -0.3 * lean, 0.1)
            brows(p, lean * 0.7, 0)
            p.jaw += lean * 0.15
            p.smirk += side * rise(0.4, 0.6, u) * 0.8
            p.smile += rise(0.4, 0.6, u) * 0.6
            ears(p, lean * 0.6)
            p.flare += lean
            m.thud(0.34, -1, 0.5)
            m.thud(0.88, -1, 0.3)
        },
    },
    taunt: {
        lengthS: 2.3,
        beat: 0.4,
        play: (m) => {
            const { pose: p, u, side, big } = m
            const on = hold(0.06, 0.18, 0.86, 1, u)
            const wiggle = Math.sin(m.t * 15) * hold(0.2, 0.26, 0.74, 0.82, u)
            // Sideways on, looking back over the shoulder.
            p.yaw += on * 0.7 * side
            p.headY -= on * 0.35 * side
            p.pitch += on * (m.upright ? 0.22 : 0.26)
            p.crouch += on * 0.12
            p.roll += wiggle * 0.17 * big
            p.twist -= wiggle * 0.16
            p.shiftX += wiggle * 0.05
            p.tailUp += on * 1.2
            p.tailSide += wiggle * 1.3
            p.headR -= on * side * 0.3
            p.tongue += on
            p.jaw += on * 0.3
            p.smile += on
            p.smirk += on * side * 0.4
            const wink = hold(0.4, 0.44, 0.6, 0.64, u)
            p.lidL += side > 0 ? 0 : wink * 1.1
            p.lidR += side > 0 ? wink * 1.1 : 0
            lids(p, on * 0.15, on * 0.35)
            brows(p, on * 0.5, on * 0.15)
            ears(p, on * 0.4 + wiggle * 0.3)
            m.voice(0.18, 'ask', 0.7)
            m.voice(0.5, 'happy', 0.8)
        },
    },
    hit: {
        lengthS: 1,
        beat: 0.05,
        play: (m) => {
            const { pose: p, u, side } = m
            const jolt = hold(0, 0.06, 0.2, 0.5, u)
            const daze = hold(0.25, 0.4, 0.75, 1, u)
            p.hopZ -= (rise(0, 0.22, u) - rise(0.6, 0.95, u)) * 0.2
            p.hop += arc(0, 0.22, u) * 0.07
            p.pitch -= jolt * 0.22
            p.roll += jolt * 0.2 * side
            p.headP -= jolt * 0.4 - daze * 0.2
            p.headY += jolt * 0.5 * side
            p.headR += jolt * 0.4 * side + Math.sin(m.t * 14) * daze * 0.16
            p.squash += hold(0, 0.05, 0.08, 0.2, u) * 0.18
            p.crouch += daze * 0.25
            lids(p, jolt * 1.1 + daze * 0.2, jolt * 0.9)
            brows(p, jolt * 0.3, -jolt * 0.9)
            p.smile -= jolt + daze * 0.5
            p.jaw += jolt * 0.55
            ears(p, -jolt * 1.3)
            both(p, jolt * 0.2, jolt * 0.25, 0)
            p.flare += jolt
            m.voice(0.02, 'yelp', 0.8)
            m.thud(0.22, -1, 0.5)
        },
    },
    fall: {
        lengthS: 2.7,
        beat: 0.42,
        staysS: 5,
        play: (m) => {
            const { pose: p, u, side, t } = m
            const sway = swing(0, 0.36, 1.5, u)
            const over = rise(0.26, 0.42, u)
            const drop = over * over
            const bounce = arc(0.42, 0.54, u)
            const down = rise(0.4, 0.46, u)
            p.roll += sway * 0.2 * side
            p.headR += sway * 0.4 * side
            p.crouch += rise(0.1, 0.24, u) * 0.3 * (1 - over)
            p.tipRoll += side * (drop * 1.45 - bounce * 0.12)
            p.hop += bounce * 0.035
            p.squash += hold(0.4, 0.44, 0.48, 0.6, u) * 0.12
            // One leg gives a last kick.
            const kick = arc(0.6, 0.66, u) + arc(0.7, 0.75, u) * 0.6
            both(p, down * 0.15, -down * 0.1, down * 0.35)
            heel(p, side, down * 0.1, kick * 0.35, down * 0.2)
            heel(p, -side as 1 | -1, down * 0.1, 0, down * 0.4)
            lids(p, 0.35 + rise(0.44, 0.54, u) * 0.8, rise(0.44, 0.54, u) * 0.4)
            brows(p, 0.4, -0.8)
            p.headP -= down * 0.12
            p.puff += down * Math.sin(t * 2.4) * 0.5
            p.jaw += 0.15 + down * 0.2
            p.tongue += down
            p.smile -= 0.5 - down * 0.5
            ears(p, -0.6)
            p.earDroop += down * 0.4
            p.tailUp -= down * 0.3
            m.voice(0.06, 'ask', 0.4)
            m.voice(0.28, 'yelp', 0.6)
            m.voice(0.62, 'sigh', 0.6)
            m.thud(0.42, -1, 1)
        },
    },
    win: {
        lengthS: 3,
        beat: 0.3,
        play: (m) => {
            const { pose: p, u, side, big } = m
            jump(m, 0.12, 0.27, 0.24, 0.1)
            jump(m, 0.34, 0.48, 0.28, 0.05)
            const around = rise(0.33, 0.49, u)
            p.spin += around >= 1 ? 0 : around * Math.PI * 2 * side
            const roar = hold(0.54, 0.66, 0.86, 0.98, u)
            const arms = hold(0.08, 0.16, 0.44, 0.52, u) + roar
            both(p, arms * 0.35, arms * (m.upright ? 1.7 : 0.55), arms * 0.4)
            p.pitch -= roar * (m.upright ? 0.15 : 0.42) * big
            p.crouch -= roar * 0.2
            p.puff += roar * 1.5
            p.neckP -= roar * 0.3
            p.headP -= roar * 0.5
            p.headR += Math.sin(m.t * 20) * roar * 0.05
            p.jaw += roar * 0.85 + 0.25
            p.smile += 1
            lids(p, roar * 0.7, 0.4)
            brows(p, 0.7, 0)
            ears(p, 0.6 - roar)
            p.tailUp += 1
            p.wag += 1.2 * (1 - roar)
            p.blush += 0.4
            m.voice(0.14, 'happy', 0.9)
            m.voice(0.36, 'happy', 1)
            m.voice(0.6, 'roar', 0.9)
        },
    },

    // What it does when it is left alone.
    shift: {
        lengthS: 2.8,
        beat: 0.5,
        play: ({ pose: p, u, side }) => {
            const on = hold(0.05, 0.3, 0.75, 1, u)
            p.shiftX += on * side * 0.055
            p.roll -= on * side * 0.07
            p.headR += on * side * 0.12
            heel(p, -side as 1 | -1, 0, arc(0.3, 0.42, u) * 0.12, -on * 0.06)
            p.tailSide -= on * side * 0.4
        },
    },
    tilt: {
        lengthS: 2.2,
        beat: 0.4,
        play: (m) => {
            const { pose: p, u, side } = m
            const on = hold(0.05, 0.16, 0.8, 1, u)
            p.headR += on * side * 0.42
            brows(p, on * 0.5, 0)
            p.earL += on * (side > 0 ? 0.9 : 0.1)
            p.earR += on * (side > 0 ? 0.1 : 0.9)
            lids(p, -0.1 * on, 0)
            p.pupil += on * 0.2
            m.voice(0.2, 'ask', 0.3)
        },
    },
    air: {
        lengthS: 2.2,
        beat: 0.4,
        play: ({ pose: p, u, side, t }) => {
            const on = hold(0.05, 0.25, 0.8, 1, u)
            p.headP -= on * (0.32 + Math.max(0, Math.sin(t * 16)) * 0.06)
            p.neckP -= on * 0.12
            p.headY += on * side * 0.3
            lids(p, on * 0.55, on * 0.3)
            ears(p, on * 0.3)
        },
    },
    behind: {
        lengthS: 2,
        beat: 0.4,
        play: ({ pose: p, u, side }) => {
            const look = hold(0.06, 0.18, 0.4, 0.52, u) - hold(0.5, 0.62, 0.8, 0.95, u) * 0.7
            const on = hold(0.02, 0.12, 0.85, 1, u)
            p.headY += look * side * 0.95
            p.gazeX += look * side * 0.5
            p.gazeOn += on
            p.twist += look * side * 0.12
            p.crouch += on * 0.16
            ears(p, on * 0.6)
            lids(p, -0.2 * on, -0.15 * on)
            brows(p, 0.5 * on, -0.4 * on)
        },
    },
    tall: {
        lengthS: 3,
        beat: 0.4,
        play: ({ pose: p, u }) => {
            const on = hold(0.05, 0.25, 0.85, 1, u)
            p.crouch -= on * 0.2
            p.puff += on * 0.9
            p.headP -= on * 0.16
            p.pitch -= on * 0.08
            p.tailUp += on * 0.7
            ears(p, on * 0.7)
            lids(p, on * 0.2, on * 0.1)
            p.browL += on * 0.5
            p.gazeOn += on
        },
    },
    away: {
        lengthS: 2.6,
        beat: 0.4,
        play: ({ pose: p, u, side }) => {
            const on = hold(0.05, 0.25, 0.75, 1, u)
            p.shiftZ -= on * 0.07
            p.shiftX += on * side * 0.04
            p.crouch += on * 0.25
            p.headY += on * side * 0.55
            p.headP += on * 0.22
            // The head turns away and the eyes stay.
            p.gazeX -= on * side * 0.42
            p.gazeOn += on
            brows(p, on * 0.4, -on * 0.7)
            ears(p, -on * 0.6)
            p.blush += on * 0.6
            p.tailUp -= on * 0.5
        },
    },
    hops: {
        lengthS: 1.4,
        beat: 0.3,
        play: (m) => {
            jump(m, 0.14, 0.4, 0.07, 0.12)
            jump(m, 0.52, 0.8, 0.09, 0.08)
            m.pose.smile += 0.7
            m.pose.wag += 1
            m.pose.jaw += 0.2
        },
    },
    huff: {
        lengthS: 2,
        beat: 0.4,
        play: (m) => {
            const { pose: p, u, side } = m
            const breath = hold(0.05, 0.35, 0.4, 0.55, u)
            p.puff += breath * 1.1 - arc(0.45, 0.9, u) * 0.4
            p.headP += arc(0.42, 0.9, u) * 0.25 - breath * 0.15
            p.smirk += arc(0.3, 1, u) * side * 0.8
            p.smile -= arc(0.1, 1, u) * 0.4
            lids(p, arc(0.35, 0.95, u) * 0.6, 0)
            m.voice(0.44, 'sigh', 0.35)
        },
    },
    stretch: {
        lengthS: 2.6,
        beat: 0.5,
        play: (m) => {
            const long = hold(0.08, 0.36, 0.62, 0.84, m.u)
            stretchOut(m, long)
            lids(m.pose, long, long * 0.6)
            m.voice(0.4, 'sigh', 0.35)
        },
    },
    paw: {
        lengthS: 1.8,
        beat: 0.4,
        play: (m) => {
            const { pose: p, u, side } = m
            const on = hold(0.05, 0.2, 0.8, 1, u)
            const scrape = Math.sin((u - 0.2) * Math.PI * 2 * 3) * hold(0.2, 0.25, 0.78, 0.82, u)
            paw(p, side, 0, on * (0.14 - scrape * 0.12), scrape * 0.4 + on * 0.1)
            p.headP += on * 0.3
            p.gazeY -= on * 0.3
            p.gazeOn += on
            p.shiftX -= on * side * 0.03
            ears(p, on * 0.4)
            m.thud(0.36, side > 0 ? 0 : 1, 0.2)
            m.thud(0.6, side > 0 ? 0 : 1, 0.2)
        },
    },
    lick: {
        lengthS: 1.7,
        beat: 0.4,
        play: ({ pose: p, u, side }) => {
            const on = hold(0.05, 0.25, 0.7, 0.95, u)
            p.tongue += on
            p.jaw += on * 0.22
            p.headR += on * side * 0.12
            p.smirk += Math.sin(u * Math.PI * 4) * on * 0.6
            lids(p, on * 0.4, on * 0.4)
            p.smile += on * 0.5
        },
    },

    // A poke, and what comes after it.
    notice: {
        lengthS: 1.6,
        beat: 0.2,
        play: (m) => {
            const { pose: p, u, side } = m
            const jolt = hold(0, 0.06, 0.1, 0.3, u)
            const on = hold(0.05, 0.16, 0.8, 1, u)
            // It looks at whoever did that. Where that is, the eyes know by themselves.
            p.squash += jolt * 0.12
            p.crouch += jolt * 0.15
            p.headR += on * side * 0.2
            p.headP -= on * 0.06
            brows(p, on * 0.75, -on * 0.1)
            ears(p, on * 0.9)
            lids(p, -0.22 * on, -0.12 * on)
            p.pupil += on * 0.15
            p.tailUp += on * 0.3
            m.voice(0.14, 'ask', 0.45)
        },
    },
    giggle: {
        lengthS: 2,
        beat: 0.3,
        play: (m) => {
            const { pose: p, u, side, big, t } = m
            const on = hold(0.03, 0.12, 0.72, 0.92, u)
            const w = Math.sin(t * 25) * on
            // The place where it was poked folds away from the finger.
            p.side += on * side * 0.4
            p.roll += w * 0.09 * big + on * side * 0.07
            p.shiftX -= on * side * 0.05
            p.crouch += on * 0.34
            p.squash += on * 0.06 + w * 0.03
            p.twist += w * 0.14
            p.headR += on * side * 0.3 + w * 0.1
            p.headP -= on * 0.1
            heel(p, side, on * 0.1, on * (0.22 + Math.max(0, w) * 0.25), on * 0.1)
            lids(p, on * 0.85, on * 0.9)
            brows(p, on * 0.5, -on * 0.4)
            p.smile += on
            p.jaw += on * (0.3 + Math.max(0, w) * 0.3)
            p.blush += on * 0.7
            p.wag += on
            ears(p, -on * 0.3 + w * 0.3)
            m.voice(0.06, 'happy', 0.55)
        },
    },
    miffed: {
        lengthS: 2.4,
        beat: 0.3,
        play: (m) => {
            const { pose: p, u, side } = m
            const back = hold(0.03, 0.14, 0.86, 1, u)
            const stare = hold(0.36, 0.46, 0.84, 0.96, u)
            // The finger first, and then the one it belongs to.
            p.shiftZ -= back * 0.06
            p.reach -= back * 0.12
            p.headP += back * 0.16 - stare * 0.24
            p.headY += (back - stare) * side * 0.35
            p.gazeX += (back - stare) * side * 0.4
            p.gazeY -= (back - stare) * 0.36
            p.gazeOn += back - stare
            lids(p, back * 0.2 + stare * 0.3, stare * 0.3)
            p.browL += back * (side > 0 ? 0.7 : -0.35)
            p.browR += back * (side > 0 ? -0.35 : 0.7)
            p.angle += stare * 0.35
            p.smile -= back * 0.7
            p.smirk += stare * side * 0.4
            ears(p, -back * 0.6)
            p.puff += stare * 0.5
            m.voice(0.4, 'grumble', 0.45)
        },
    },
    plonk: {
        lengthS: 2.6,
        beat: 0.24,
        staysS: 4,
        play: (m) => {
            const { pose: p, u, side } = m
            const down = rise(0.08, 0.22, u)
            const land = hold(0.2, 0.25, 0.28, 0.42, u)
            const settle = arc(0.44, 0.62, u)
            // On purpose, and it wants you to know that.
            p.sit += down
            p.squash += land * 0.2
            p.crouch += land * 0.15 + down * 0.4
            p.roll += settle * side * 0.1
            p.puff += down * 0.4 + land * 0.4
            p.headP -= down * 0.1 - land * 0.25
            lids(p, down * 0.45, down * 0.3)
            brows(p, -down * 0.2, down * 0.25)
            p.smile -= down * 0.55
            p.smirk += down * side * 0.3
            ears(p, -down * 0.35 - land * 0.6)
            p.flare += land
            p.tailSide += down * side * 0.5
            m.thud(0.23, -1, 0.75)
            m.voice(0.46, 'sigh', 0.5)
        },
    },
    more: {
        lengthS: 2.2,
        beat: 0.35,
        play: (m) => {
            const { pose: p, u, side } = m
            const on = hold(0.08, 0.24, 0.82, 1, u)
            const look = hold(0.02, 0.1, 0.16, 0.26, u)
            const nudge = arc(0.36, 0.52, u) + arc(0.54, 0.7, u)
            // Where did it go?
            p.headY += look * side * 0.4
            p.reach += on * 0.12 + nudge * 0.16
            p.headP -= on * 0.08 + nudge * 0.1
            p.headR += on * side * 0.3
            p.shiftZ += on * 0.04
            brows(p, on * 0.8, -on * 0.5)
            lids(p, -on * 0.1, 0)
            ears(p, on * 0.2)
            p.earDroop += on * 0.3
            p.smile -= on * 0.25
            p.pupil += on * 0.25
            paw(p, side, 0, on * (m.upright ? 0.7 : 0.4) + nudge * 0.15, on * 0.45)
            m.voice(0.3, 'ask', 0.5)
        },
    },
    stumble: {
        lengthS: 2.7,
        beat: 0.2,
        play: (m) => {
            const { pose: p, u, side } = m
            const trip = rise(0.04, 0.16, u) * (1 - rise(0.34, 0.5, u))
            const flat = hold(0.15, 0.19, 0.24, 0.4, u)
            p.pitch += trip * (m.upright ? 0.5 : 0.3)
            p.bow += trip * 0.5
            p.crouch += trip * 0.5
            p.squash += flat * 0.16
            p.shiftZ += trip * 0.1
            p.roll += trip * side * 0.16
            both(p, trip * 0.35, 0, -trip * 0.25)
            heel(p, side, trip * 0.1, trip * 0.4, -trip * 0.35)
            ears(p, trip * 1.1 - flat * 0.4)
            p.tailUp += trip * 1.1
            lids(p, flat * 0.9 - trip * 0.1, flat * 0.5)
            p.smile -= trip * 0.5
            p.jaw += trip * 0.2
            // It meant to do that. It looks to see who believes it.
            const sly = hold(0.52, 0.6, 0.92, 1, u)
            const left = hold(0.54, 0.6, 0.68, 0.74, u) - hold(0.72, 0.78, 0.86, 0.92, u)
            p.headY += left * side * 0.6
            p.gazeX += left * side * 0.4
            p.gazeOn += sly
            p.crouch -= sly * 0.12
            p.puff += sly * 0.4
            p.blush += sly * 0.8
            p.smirk += sly * side * 0.6
            brows(p, sly * 0.5, 0)
            lids(p, sly * 0.2, sly * 0.1)
            m.voice(0.08, 'yelp', 0.3)
            m.thud(0.17, -1, 0.6)
        },
    },
    squint: {
        lengthS: 2.8,
        beat: 0.5,
        play: (m) => {
            const { pose: p, u, side } = m
            const on = hold(0.04, 0.14, 0.9, 1, u)
            const other = hold(0.44, 0.54, 0.88, 1, u)
            // Something is up there. It cannot see it, and it does not stop trying.
            p.gazeY += on * 0.45
            p.gazeOn += on
            p.headP -= on * 0.1
            p.headR += side * (on * 0.24 - other * 0.48)
            brows(p, on * 0.9, 0)
            lids(p, -on * 0.15, on * 0.15)
            p.smirk += side * (on * 0.6 - other * 1.1)
            p.crouch += on * 0.08
            ears(p, side * 0.2 * on)
            m.voice(0.4, 'ask', 0.3)
        },
    },
}
