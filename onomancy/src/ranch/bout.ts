/**
 * A meet, shown. The portal tells it as beats in order, with no time in them (ADR 0011). This file gives each beat a
 * movement, a sound, and a length. At each corner it stops, shows how the rival stands, and asks for a call. The
 * portal then tells the same meet with one more call in it (ADR 0018).
 */
/* oxlint-disable no-await-in-loop -- a story is told in order: each step waits for the one before it */
import type { Content, TechniqueClass } from '@content/schema/index.ts'
import type { MeetDayView } from '@portal/index.ts'
import { TECHNIQUE_CLASSES, rankIndex } from '@sim/index.ts'
import { clamp } from '@stage/core/rng.ts'

import { looksOfRival } from './animal.ts'
import { cast, part, say } from './cast.ts'
import type { Panel } from './panel.ts'
import { bar, h } from './panel.ts'
import type { Place, Resident } from './place.ts'
import { RING_TURN } from './place.ts'

type Battle = MeetDayView['battles'][number]
type Beat = Battle['beats'][number]
type Side = Beat['side']
type Calls = readonly (readonly TechniqueClass[])[]

export interface Bout {
    place: Place
    panel: Panel
    content: Content
    name: string
    /** How likely the creature is to listen, 0 to 1. */
    heed: number
    /** Meets before this one. The first says how the rival stands, and the first few say what beats what. */
    meets: number
    /** The meet, with these calls in it. */
    tell: (calls: Calls) => MeetDayView
    /** Asks until there is an answer. The menu may open in between. */
    ask: (build: (pick: (call: TechniqueClass) => void) => readonly Node[]) => Promise<TechniqueClass>
}

/** Shows the whole meet and returns every call that was made in it. */
export async function showMeet(bout: Bout): Promise<Calls> {
    const { place, panel, content, name } = bout
    const calls: TechniqueClass[][] = []
    const { hero } = place
    if (!hero) {
        return calls
    }
    const ring = place.hollow.places.ring
    const front = ring.heading + RING_TURN
    const across = { x: Math.cos(front), z: -Math.sin(front) }
    const meet = bout.tell(calls)
    const rank = content.tournaments.find((tournament) => tournament.id === meet.tournament)?.rank
    const boldness = rank === undefined ? 0 : 0.2 + rankIndex(rank) * 0.2

    for (let round = 0; ; round++) {
        const battle = bout.tell(calls).battles[round]
        const rival = battle ? place.setRival(looksOfRival(battle.opponent, battle.opponentName, boldness)) : null
        if (!battle || !rival) {
            break
        }
        rival.boredS = Infinity
        // Close enough for a blow to arrive.
        const apart = (hero.creature.radiusM + rival.creature.radiusM) / 2 + 0.42
        place.spread = apart
        place.put(hero, ring.x - across.x * apart, ring.z - across.z * apart, front + Math.PI / 2)
        place.put(rival, ring.x + across.x * apart, ring.z + across.z * apart, front - Math.PI / 2)
        hero.creature.lookAt(rival.creature.face)
        rival.creature.lookAt(hero.creature.face)
        place.look('ring', true)
        place.feel(hero, { joy: 0.3, fear: 0, sad: 0, tired: 0, anger: 0.4 })
        place.feel(rival, { anger: 0.5, joy: 0 })
        place.mood('bout')
        panel.curtain(null)
        panel.say(`Round ${String(round + 1)}. ${name} meets ${battle.opponentName}.`)
        rival.creature.act('taunt')
        await place.wait(1.7)
        place.audio.play('bell')
        calls[round] = []
        const winner = await new Fight(bout, hero, rival, battle.opponentName, round, calls).run()
        if (winner !== 'self') {
            break
        }
    }
    hero.keeps = null
    hero.creature.lookAt(null)
    return calls
}

class Fight {
    private readonly health: Record<Side, number> = { self: 1, opponent: 1 }
    private readonly bars: Record<Side, HTMLElement>
    private readonly line = h('p', { class: 'said' })
    private readonly footing = h('p', { class: 'note' })
    private spoken = ''
    /** Exchanges since the last line, so that a line stays long enough to read. */
    private quiet = 9
    private tense = false
    private countered = false
    private exchanges = 0
    /** What the rival was about to do at the last corner. */
    private lead: TechniqueClass | null = null
    /** What the ring has already been told the name of. */
    private readonly named = new Set<string>()

    constructor(
        private readonly bout: Bout,
        private readonly hero: Resident,
        private readonly rival: Resident,
        private readonly rivalName: string,
        private readonly round: number,
        private readonly calls: TechniqueClass[][],
    ) {
        this.bars = { self: h('div', {}), opponent: h('div', {}) }
    }

    private who(side: Side): Resident {
        return side === 'self' ? this.hero : this.rival
    }

    private nameOf(side: Side): string {
        return side === 'self' ? this.bout.name : this.rivalName
    }

    private battle(): Battle {
        const battle = this.bout.tell(this.calls).battles[this.round]
        if (!battle) {
            throw new Error('the meet lost a battle')
        }
        return battle
    }

    /** What happened in the corner, in the plain words of the rule. */
    private lesson(beat: Extract<Beat, { beat: 'answer' }>): string {
        const mine = part(cast.classes, beat.lead).name
        const theirs = this.lead === null ? mine : part(cast.classes, this.lead).name
        if (beat.edge === 'even') {
            return `${mine} against ${theirs}. Nobody has the edge.`
        }
        return beat.edge === 'ahead'
            ? `${mine} beats ${theirs}. ${this.nameOf('self')} hits harder for a while.`
            : `${theirs} beats ${mine}. ${this.nameOf('opponent')} hits harder for a while.`
    }

    private hurt(side: Side, magnitude: number): void {
        this.health[side] = Math.max(0, this.health[side] - magnitude / this.bout.content.tuning.scale)
        this.draw(side)
        if (magnitude > 0) {
            const strip = this.bars[side].lastElementChild
            strip?.animate([{ filter: 'brightness(2.4)' }, { filter: 'none' }], { duration: 420, easing: 'ease-out' })
        }
    }

    private draw(side: Side): void {
        const share = this.health[side]
        this.bars[side].replaceChildren(h('span', { class: 'who' }, this.nameOf(side)), bar(share, share < 0.3))
    }

    private open(): void {
        this.draw('self')
        this.draw('opponent')
        this.bout.panel.say(
            '',
            h('div', { class: 'versus' }, this.bars.self, this.bars.opponent),
            this.line,
            this.footing,
        )
    }

    /** One of these, and never the one before. */
    private speak(lines: readonly string[], side: Side): void {
        const fresh = lines.filter((line) => line !== this.spoken)
        this.spoken = this.bout.place.rng.pick(fresh.length > 0 ? fresh : lines)
        this.line.textContent = say(this.spoken, this.nameOf(side), this.nameOf(side === 'self' ? 'opponent' : 'self'))
        this.quiet = 0
    }

    async run(): Promise<string> {
        const { place, panel } = this.bout
        this.open()
        for (let at = 0; ; at++) {
            // Each call tells the rest again. What was already shown stays as it was.
            const battle = this.battle()
            const beat = battle.beats[at]
            if (!beat) {
                await this.finish(battle)
                return battle.winner
            }
            if (beat.beat === 'corner') {
                if (battle.beats[at + 1]?.beat !== 'answer') {
                    this.calls[this.round]?.push(await this.corner(beat.lead))
                    this.open()
                }
                continue
            }
            const tries = battle.beats.filter((one) => one.beat === 'wind_up').length
            // A long bout goes a little faster. Nobody wants the last ten minutes of a draw.
            place.haste = 1 + clamp((tries - 8) / 24, 0, 0.7)
            await this.show(beat)
            place.haste = 1
            if (!this.tense && Math.min(this.health.self, this.health.opponent) < 0.35) {
                this.tense = true
                place.mood('bout-tense')
                place.audio.crowd('gasp')
            }
            panel.asking = false
        }
    }

    /** The rival stands a certain way. You say one word. */
    private async corner(lead: TechniqueClass): Promise<TechniqueClass> {
        const { place, name, heed, meets, ask } = this.bout
        const { rival, hero, rivalName } = this
        const style = part(cast.classes, lead)
        const stands = meets === 0 ? ` It is ${style.stance}.` : ''
        const tell = say(place.rng.pick(style.tells), name, rivalName) + stands
        this.lead = lead
        place.look('tell', true)
        rival.creature.act(style.lead)
        rival.keeps = style.lead
        hero.creature.act('brace')
        const listens =
            heed > 0.8 ? 'nearly always' : heed > 0.6 ? 'mostly' : heed > 0.4 ? 'half the time' : 'when it likes'
        const call = await ask((pick) => [
            h('div', { class: 'versus' }, this.bars.self, this.bars.opponent),
            h('p', { class: 'said' }, tell),
            h('p', { class: 'note', style: 'margin-bottom:.7rem' }, `What do you shout? ${name} listens ${listens}.`),
            h(
                'div',
                { class: 'trio' },
                ...TECHNIQUE_CLASSES.map((id) => {
                    const mine = part(cast.classes, id)
                    return h(
                        'button',
                        {
                            onclick: () => {
                                pick(id)
                            },
                        },
                        mine.name,
                        meets < 4 ? h('small', {}, mine.line) : null,
                    )
                }),
            ),
        ])
        rival.keeps = null
        place.look('ring')
        return call
    }

    private async finish(battle: Battle): Promise<void> {
        const { place } = this.bout
        const won: Side = battle.winner === 'self' ? 'self' : 'opponent'
        const winner = this.who(won)
        const loser = winner === this.hero ? this.rival : this.hero
        place.zoom = 1
        loser.creature.act('fall')
        place.audio.play('thump', { weight: 0.9 })
        place.shake(0.12)
        place.hollow.cheer(1)
        await place.wait(0.9)
        this.line.textContent = `${this.nameOf(won)} takes the round.`
        this.footing.textContent = ''
        place.audio.crowd('cheer')
        place.mood(won === 'self' ? 'win' : 'lose')
        place.feel(winner, { joy: 1, anger: 0 })
        winner.creature.act('win')
        await place.wait(2.6)
        place.zoom = 0
    }

    private async show(beat: Beat): Promise<void> {
        const { place, content } = this.bout
        const me = this.who(beat.side)
        const otherSide: Side = beat.side === 'self' ? 'opponent' : 'self'
        const other = this.who(otherSide)
        if (beat.beat === 'answer') {
            // It may have a plan of its own, and that plan may be the word you said.
            const same = beat.heeded || beat.lead === this.calls[this.round]?.at(-1)
            this.speak(part(cast.answers, same ? beat.edge : `deaf-${beat.edge}`), beat.side)
            this.exchanges = 0
            this.footing.textContent = this.lesson(beat)
            place.audio.play(beat.edge === 'ahead' ? 'twinkle' : beat.edge === 'even' ? 'tap' : 'thump')
            // Its face is the answer.
            place.look('face', true)
            other.creature.root.visible = false
            await place.act(me, beat.heeded ? 'taunt' : 'shake')
            await place.wait(0.7)
            other.creature.root.visible = true
            place.look('ring', true)
        } else if (beat.beat === 'wind_up') {
            const technique = content.techniques.find((candidate) => candidate.id === beat.technique)
            const style = technique ? part(cast.classes, technique.class) : null
            const acts = style?.acts ?? []
            // The same technique always looks the same.
            const act = acts[beat.technique.length % Math.max(1, acts.length)] ?? 'rush'
            me.creature.act(act)
            this.quiet++
            this.exchanges++
            if (this.exchanges > 3) {
                this.footing.textContent = ''
            }
            if (technique && !technique.innate && !this.named.has(technique.id)) {
                this.named.add(technique.id)
                this.line.textContent = `${this.nameOf(beat.side)}: ${technique.name}!`
                this.quiet = 1
            }
            place.audio.play('whoosh', { pan: beat.side === 'self' ? -0.3 : 0.3 })
            // The blow arrives when the body does.
            await place.wait(style?.blow === true ? clamp(me.creature.beatS, 0.25, 0.9) : 0.7)
        } else if (beat.beat === 'impact') {
            await this.impact(beat, other, otherSide)
        } else if (beat.beat === 'reaction') {
            if (beat.outcome === 'held') {
                // What a brace let through.
                this.hurt(beat.side, beat.magnitude)
            } else if (beat.outcome === 'countered') {
                // The one who answers is named. The one who began is hurt.
                this.hurt(otherSide, beat.magnitude)
                other.creature.act('hit')
                place.audio.play('hit', { weight: 0.5 })
                if (!this.countered) {
                    this.countered = true
                    this.speak(cast.counter, otherSide)
                }
                await place.wait(0.7)
            }
        } else if (beat.beat === 'fatigue') {
            place.feel(me, { tired: 0.8 })
            this.line.textContent = `${this.nameOf(beat.side)} came to this tired, and it shows.`
            await place.wait(1.2)
        }
    }

    private async impact(beat: Extract<Beat, { beat: 'impact' }>, other: Resident, otherSide: Side): Promise<void> {
        const { place, content } = this.bout
        const pan = beat.side === 'self' ? 0.3 : -0.3
        const force = beat.magnitude / content.tuning.scale
        const impact = part(cast.impacts, beat.outcome)
        this.hurt(otherSide, beat.outcome === 'blocked' ? 0 : beat.magnitude)
        other.creature.act(impact.act)
        if (beat.outcome === 'clean') {
            place.audio.play('hit', { weight: clamp(0.4 + force * 3, 0, 1), pan })
            place.shake(0.06 + force * 0.7)
            place.hitch(0.05 + force * 0.25)
            if (force > 0.2) {
                place.audio.crowd('gasp')
                place.hollow.cheer(0.5)
            }
        } else if (beat.outcome === 'glancing') {
            place.audio.play('thump', { weight: 0.3, pan })
        } else if (beat.outcome === 'blocked') {
            place.audio.play('block', { pan })
            place.shake(0.04)
        } else {
            place.audio.play('whoosh', { pan })
        }
        if (this.health[otherSide] <= 0) {
            this.speak(cast.finish, beat.side)
        } else if (this.quiet >= 2 || beat.outcome === 'clean') {
            this.speak(impact.says, beat.side)
        }
        await place.wait(0.75)
    }
}
