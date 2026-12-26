import type { Order, Style } from '../combat/bout.ts'
import { beatSec as tickSec } from '../life.ts'
import type { Game } from '../life.ts'
import { clamp } from '../mesh.ts'
import { impact } from '../motion.ts'
import { thing } from '../world.ts'
import type { Thing, World } from '../world.ts'
import { Action } from './pose.ts'
import { contest, encounters, gate, kits } from './road.ts'
import type { Contest, Kit, Move, Site } from './road.ts'

const start = (s: Site) => s.z + (s === gate ? 5 : 4)
export const names: Record<Move, string> = {
    sweep: 'Long sweep',
    scoop: 'Low scoop',
    pound: 'Two fists',
    fan: 'Salt wind',
    bill: 'Needle bill',
    toll: 'Bread toll',
}
export const advice: Record<Move, string> = {
    sweep: 'A bare arm hits hard. Eat in the gap.',
    scoop: 'A bare arm hits hard. Eat in the gap.',
    pound: 'Back on the last tick. Two fists hit close.',
    fan: 'Close under the feathers.',
    bill: 'Back out of reach or Answer.',
    toll: 'Eat on the toll to pay it.',
}

function company(world: World, play: Game, elapsed: number, aid: number) {
    const { state } = play
    const progress = clamp(elapsed * 0.57)
    for (let i = 0; i < 5; i++) {
        const p = state.people[31 + i]
        if (!p) {
            continue
        }
        const o = p.target
        const side = i % 2 ? 1 : -1
        const helper = i < 2
        const watch = i === 4
        const run = !helper && !watch
        o.x = watch ? 3.75 : side * (helper ? 2.6 - progress * 0.2 : 2.65 - progress)
        o.z = watch ? -19 : helper ? -22.5 - progress * 1.6 : -23 + progress * 7
        o.y = watch ? 8 : world.land.height(o.x, o.z)
        p.angle = run ? 0 : Math.PI + side * 0.38
        p.moving = progress > 0 && progress < 1 && !watch
        p.step = p.moving ? 0.68 * Math.sin(elapsed * 11) : 0
        p.left = aid < 0.6 && helper ? -1.53 : -p.step
        p.right = run ? -1.96 : aid < 0.6 && helper ? -1.32 : p.step
        p.load = 0
        p.tool = helper ? 6 : 0
        p.activity = watch ? 'On watch' : helper ? 'Covering the gate' : 'Running for cover'
    }
}

export function roadside(world: World, play: Game, query: URLSearchParams) {
    const { state } = play
    const { hero } = state
    const { land } = world
    const actors = encounters.map((site) => {
        const o = thing(
            site.x,
            land.height(site.x, site.z),
            site.z,
            site.radius,
            site.height,
            site.name,
            'Inspect',
            site.note,
        )
        world.objects.push(o)
        land.fence(site.x, site.z, 1, 1)
        return new Action(site, o)
    })
    const oak = thing(3.25, land.height(3.25, -28.4), -28.4, 1, 5.2, 'Salt oak', 'Look at', 'Fresh claw marks.')
    world.trees.push(oak)
    world.objects.push(oak)
    const wagon = thing(
        -1.35,
        land.height(-1.35, -25),
        -25,
        0.83,
        1.14,
        'Salt cart',
        'Look at',
        'Draw the two fists here.',
    )
    world.objects.push(wagon)
    land.fence(wagon.x, wagon.z, 0.5, 0.5)
    land.fence(oak.x, oak.z, 0.5, 0.5)
    const spawn = actors.find((a) => a.site.id === query.get('boss'))
    let focus: Action | undefined
    let approach: Action | undefined
    let dismissed: Action | undefined
    let committed = false
    let fight: Contest | undefined
    let order: Order = 'wait'
    let style: Style = 'Blade'
    let kit: Kit = spawn ? kits[1] : kits[0]
    let seed = 1539
    let fraction = 0
    let aidAt = -100,
        burstAt = -100,
        lastAt = -100,
        slashAt = -100,
        turnAt = -100
    let ended = -100
    let lesson = '',
        message = '',
        result = '',
        spent = ''
    let last: Move = 'sweep'
    let backZ = 0,
        enemyZ = 0
    let seen: Action | undefined
    function clearLane(a: Action) {
        const lane = a.site
        for (let i = 36; i < state.count; i++) {
            const p = state.people[i]?.target
            if (!p) {
                continue
            }
            const dz = p.z - lane.z
            if (dz < -2.6 || dz > 8) {
                continue
            }
            const edge = dz < 3 ? 3.6 : 2.55
            if (Math.abs(p.x) < edge) {
                p.x += (p.x < 0 ? -1 : 1) * (edge - Math.abs(p.x)) * 0.84
                p.y = land.height(p.x, p.z)
            }
        }
    }
    function aim(a: Action) {
        state.yaw = a.site === gate ? 0.93 : 0.77
        state.pitch = 0.14
        state.distance = a.site === gate ? 7.1 : 7.5
        state.angle = Math.PI
        state.flight = false
        focus = a
    }
    if (spawn) {
        hero.x = spawn.site.x
        hero.z = start(spawn.site)
        aim(spawn)
    }
    function walk(x: number, z: number, target?: Thing) {
        if (fight) {
            return
        }
        approach = undefined
        committed = false
        focus = undefined
        result = lesson = ''
        play.walk(x, z, target)
    }
    function inspect(a: Action, commit: boolean) {
        const { site } = a
        dismissed = undefined
        walk(site.x, start(site))
        approach = a
        committed = commit
    }
    function use(o: Thing) {
        if (fight) {
            return
        }
        const a = actors.find((p) => p.body === o)
        if (a) {
            inspect(a, false)
        } else {
            focus = undefined
            result = lesson = ''
            approach = undefined
            play.use(o)
        }
    }
    function begin(a: Action, again = false) {
        const { site } = a
        if (!again) {
            seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
        }
        fight = contest(site, kit, style, seed)
        aim(a)
        a.active = true
        state.dance = -1
        state.end = 0
        order = 'wait'
        fraction = 0
        result = lesson = message = ''
        aidAt = burstAt = lastAt = turnAt = slashAt = ended = -100
        backZ = hero.z
        enemyZ = a.body.z
        state.sound('ring')
    }
    function finish(g: Contest, hit: number, why: string) {
        const { site, left, right } = g
        ended = state.time
        const { Blade, Bow, Spark } = left.used
        spent = `Rolls ${2 - left.food} · Shafts ${Bow} · Chips ${Spark} · Wear ${Blade + Bow + Spark}`
        if (left.hp && !right.hp) {
            const slot = 9 + encounters.indexOf(site)
            state.bag[slot] = (state.bag[slot] ?? 0) + 1
            result = `Won · ${site.prize}`
            lesson = 'In your satchel. Walk on or try again.'
            state.sound('horn')
        } else {
            result = `${(right.hp ? 'Fell to ' : 'Both fell · ') + names[last]} · ${hit}`
            lesson = why
        }
    }
    function leave() {
        if (focus) {
            const a = focus
            a.active = false
            a.transfer = 0
            a.hit = a.wind = a.fall = a.recoil = a.switchHands = 0
            a.body.z = a.site.z
            a.body.y = land.height(a.body.x, a.body.z)
            hero.z = start(a.site)
            hero.y = land.height(hero.x, hero.z)
            a.stride = 0
        }
        state.tool = 0
        fight = undefined
        order = 'wait'
        burstAt = aidAt = -100
        ended = -100
    }
    function resolve(g: Contest, a: Action, t: number) {
        backZ = hero.z
        enemyZ = a.body.z
        const ate = g.left.food
        const r = g.step(order)
        order = 'wait'
        if (r.b.contact) {
            last = r.incoming
            lastAt = t
            if (r.b.damage) {
                state.hits.add(hero, r.b.damage, t)
            }
        }
        if (r.a.attempt || r.a.first) {
            slashAt = t
            state.hits.add(a.chest, r.a.damage, t)
        }
        message =
            r.a.ringing && !r.a.first ? 'Empty bell' : r.a.flare ? 'Flare!' : ate === g.left.food ? '' : 'Ate a roll'
        if (r.b.contact && !r.b.damage && r.b.contact !== 'Short') {
            message = r.b.contact
        }
        if (r.b.contact === 'Short') {
            message = 'Clear!'
        }
        if (r.payment) {
            message = 'Toll paid'
        }
        if (r.aid) {
            state.hits.add(a.chest, r.aid, t)
            if (r.burst) {
                burstAt = t
                message = 'Salt in his eyes! +3 ticks'
            } else {
                aidAt = t
                message = 'Gate archers! +2 ticks'
            }
        }
        if (r.turn) {
            turnAt = t
        }
        const heavy = r.turn || r.burst || (r.incoming === 'toll' && r.b.attempt)
        state.sound(heavy ? 'peal' : r.payment || r.a.ringing ? 'ring' : r.b.damage || r.a.damage ? 'axe' : 'tick')
        if (!g.left.hp || !g.right.hp) {
            finish(g, r.b.damage, r.bell ? 'Answer only if you can take the hit.' : advice[last])
        }
    }
    function engage(g: Contest, a: Action, t: number, dt: number) {
        if (ended < 0) {
            fraction += dt / tickSec
            if (fraction >= 1) {
                fraction--
                resolve(g, a, t)
            }
        } else if (t - ended > 2.5) {
            leave()
            return
        }
        const u = clamp(fraction * 2.6)
        const { site, left, right } = g
        const prev = hero.z
        hero.z = backZ + (start(site) + 2 - left.tile - backZ) * u
        hero.y = land.height(hero.x, hero.z)
        state.step = Math.sin(u * Math.PI) * Math.sign(hero.z - prev) * 0.57
        state.angle = Math.PI
        state.tool = left.weapon === 'Blade' ? 4 : left.weapon === 'Bow' ? 6 : 5
        a.body.z = enemyZ + (site.z + 5 - right.tile - enemyZ) * u
        a.body.y = land.height(a.body.x, a.body.z)
        a.stride = (right.tile % 2 ? 1 : -1) * clamp(Math.abs(enemyZ - a.body.z) * 3) * Math.sin(u * Math.PI)
        a.chest.y = a.body.y + site.height * 0.33
        a.chest.z = a.body.z + 0.5
        const since = t - lastAt
        a.hit = clamp(1 - (since - 0.11) * 3.4)
        a.move = since < 0.45 ? last : g.move
        const remain = right.due - g.tick - fraction
        a.wind = ended < 0 ? clamp((2 - remain) * 2.45) * clamp(remain * 4.7) : 0
        if (ended < 0 && remain < 0.22) {
            a.hit = clamp(1 - remain / 0.22)
        }
        a.switchHands = clamp((t - turnAt) * 3) * (1 - a.hit) * clamp((1.55 - t + turnAt) * 2.5)
        a.transfer = g.changed ? clamp((t - turnAt - 0.42) * 2.2) : 0
        a.fall = right.hp ? 0 : clamp((t - ended) * 1.18)
        a.recoil = clamp(1 - (t - slashAt) * 4)
    }
    function update(t: number, dt: number) {
        play.update(t, dt)
        if (approach && !state.walking) {
            const a = approach
            approach = undefined
            aim(a)
            if (committed) {
                begin(a)
            }
        }
        if (fight && focus) {
            engage(fight, focus, t, dt)
        }
        if (focus) {
            clearLane(focus)
        }
        seen = focus
        let nearest = 7
        for (const a of actors) {
            const dx = hero.x - a.body.x,
                dz = hero.z - a.body.z
            const gap = Math.hypot(dx, dz)
            if (a === dismissed && gap >= 7) {
                dismissed = undefined
            }
            if (!focus && !approach && gap < nearest) {
                seen = a
                nearest = gap
            }
            const weight = clamp((9 - gap) / 3)
            a.glance += (weight - a.glance) * clamp(dt * 4)
            a.turn = clamp(Math.atan2(dx, dz), -0.61, 0.61) * a.glance
            if (a.site === gate && gap < 17) {
                company(world, play, a.active && fight ? (fight.tick + fraction) * tickSec : 0, t - aidAt)
            }
        }
        if (dismissed) {
            seen = undefined
        }
    }
    function command(next: Order) {
        if (fight) {
            order = order === next ? 'wait' : next
        } else if (next === 'Blade' || next === 'Bow' || next === 'Spark') {
            style = next
        }
    }
    return {
        ...play,
        walk,
        use,
        update,
        actors,
        oak,
        wagon,
        command,
        dismiss() {
            if (!fight) {
                dismissed = seen
                seen = focus = undefined
                result = lesson = ''
            }
        },
        challenge() {
            if (seen && !fight) {
                inspect(seen, true)
            }
        },
        retry() {
            if (focus && fight && ended >= 0) {
                leave()
                begin(focus, true)
            }
        },
        changeKit() {
            kit = kits[kits.indexOf(kit) + 1] ?? kits[0]
        },
        get phase() {
            if (!fight) {
                return 0
            }
            const age = state.time - slashAt
            if (age < 0.32) {
                return impact + age * 1.6
            }
            return fight.left.due <= fight.tick + 1 || order === 'answer' ? fraction * impact : 0
        },
        get down() {
            return fight && !fight.left.hp ? clamp((state.time - ended) * 1.6) : 0
        },
        get burst() {
            return state.time - burstAt
        },
        ground(z: number) {
            return land.height(hero.x, z)
        },
        get aid() {
            return state.time - aidAt
        },
        get turn() {
            return state.time - turnAt
        },
        get slash() {
            return state.time - slashAt
        },
        get focus() {
            return focus
        },
        get seen() {
            return seen
        },
        get fight() {
            return fight
        },
        get fraction() {
            return fraction
        },
        get kit() {
            return kit
        },
        get order() {
            return order
        },
        get style() {
            return style
        },
        get result() {
            return result
        },
        get spent() {
            return spent
        },
        get lesson() {
            return lesson
        },
        get message() {
            return message
        },
    }
}
export type Road = ReturnType<typeof roadside>
