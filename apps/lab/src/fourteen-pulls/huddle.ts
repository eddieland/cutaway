import { crown, party, roleInk, skull, tones } from './cast.ts'
import { danger, REVERSE } from './fight.ts'
import type { Fight, Move, Raider } from './fight.ts'
import { box, oval, paper, stamp } from './ink.ts'
import { sigil, masks } from './spells.ts'
import { lettering } from './type.ts'

const gold = '#ffc45c'
const mint = '#79fac1'
const red = '#ff7854'

function line(...images: HTMLCanvasElement[]): HTMLElement {
    const row = document.createElement('div')
    row.append(...images)
    return row
}

function portrait(r: Raider): HTMLCanvasElement {
    const g = paper(40, 40)
    g.drawImage(party[r.role], 0, 0, 40, 40)
    return g.canvas
}

/** Film the first warning at the instant it lands, before corpses disappear from later casts. */
interface Frame {
    board: HTMLCanvasElement
    caught: Raider[]
}

function freeze(f: Fight, move: Move): Frame {
    const g = paper(144, 138)
    oval(g, '#9b634e', 72, 69, 70, 67)
    oval(g, '#352c46', 72, 69, 68, 65)
    g.globalAlpha = 0.6
    g.drawImage(masks[move], 5, 5, 134, 128)
    g.globalAlpha = 1
    stamp(g, crown, 72, 69)
    const caught: Raider[] = []
    for (const r of f.guild) {
        const { angle, radius } = r.impact
        const x = Math.round(72 + Math.cos(angle) * radius * 66)
        const y = Math.round(69 + Math.sin(angle) * radius * 63)
        const hit = danger(move, r.impact)
        if (hit) {
            caught.push(r)
        }
        box(g, hit ? red : mint, x - 5, y + 6, 11, 2)
        if (hit) {
            for (let i = -4; i <= 4; i++) {
                box(g, '#210c29', x + i - 1, y + i - 1, 5, 5)
                box(g, '#210c29', x + i - 1, y - i - 1, 5, 5)
            }
            for (let i = -4; i <= 4; i++) {
                box(g, red, x + i, y + i, 3, 3)
                box(g, red, x + i, y - i, 3, 3)
            }
        } else {
            g.drawImage(party[r.role], x - 7, y - 8, 14, 14)
        }
    }
    return { board: g.canvas, caught }
}

export class Huddle {
    star = 5
    laggard = 4
    opener: Move = 'Slam'
    before: Frame | null = null

    record(f: Fight, move: Move): void {
        if (!f.beat) {
            this.opener = move
            this.before = freeze(f, move)
        }
    }

    // Ask exactly the question the player faces next. What if I open the same way?
    regroup(f: Fight, el: HTMLElement): void {
        const { opener, before } = this
        f.regroup()
        f.prepare()
        f.cast(opener)
        const after = freeze(f, opener)
        if (!before) {
            return
        }
        const learned =
            before.caught.find((r) => r.name === 'Moss' && !after.caught.includes(r)) ??
            before.caught.find((r) => !after.caught.includes(r))
        const slow = after.caught.find((r) => r.name === 'Bea') ?? after.caught[0]
        this.star = learned?.id ?? 5
        this.laggard = slow?.id ?? 4
        el.append(line(sigil(opener), lettering(`Open with ${opener}?`, tones[opener][2], 2)))
        const boards = line(before.board, lettering('>', gold, 3), after.board)
        boards.className = 'maps'
        const counts = line(
            lettering(`Then ${before.caught.length} hit`, red, 2),
            lettering(`Now ${after.caught.length} hit`, mint, 2),
        )
        counts.className = 'counts'
        el.append(boards, counts)
        if (learned) {
            el.append(line(portrait(learned), lettering(`${learned.name} gets clear`, mint, 2)))
        }
        if (slow) {
            el.append(line(portrait(slow), lettering(`${slow.name} gets hit`, red, 2)))
        } else {
            el.append(line(sigil(opener), lettering('> Trap', gold, 2), sigil(REVERSE[opener])))
        }
    }
}

export function victory(f: Fight, el: HTMLElement, deaths: number, traps: number): void {
    const hero = f.guild.find((r) => r.hp > 0 && r.escaped !== null) ?? f.guild.find((r) => r.hp)
    const partyShot = paper(192, 46)
    for (const r of f.guild) {
        const x = 8 + r.id * 16
        const y = r.id % 2 ? 28 : 17
        stamp(partyShot, r.hp ? party[r.role] : skull, x, y)
        if (r === hero) {
            stamp(partyShot, crown, x, y - 14)
        }
    }
    partyShot.canvas.className = 'champions'
    el.append(lettering(`Pull ${f.pull}`, '#fff3ce', 4), partyShot.canvas)
    if (hero) {
        const c = roleInk[hero.role]
        if (hero.escaped) {
            el.append(line(portrait(hero), lettering(`${hero.name} beat ${hero.escaped}`, c, 2), sigil(hero.escaped)))
            const falls = hero.deaths === 1 ? '1 death' : `${hero.deaths} deaths`
            el.append(line(skull, lettering(`After ${falls}`, red, 2)))
        } else {
            el.append(line(portrait(hero), lettering(`${hero.name} stood tall`, c, 2)))
        }
    }
    el.append(lettering(`${deaths} fallen`, gold, 2), lettering(`${traps} trapped`, gold, 2))
}
