// The HUD: everything drawn over the world that is not the world (docs/FEEL.md section 4, docs/ART.md "HUD").
//
//   reticle.ts  the canvas at the aim point: crosshairs, markers, Lance charge, grapple pip, wall-run timer
//   menu.ts     title, pause, settings, controls
//   style.ts    the stylesheet, injected from here
//   this file   the DOM read-outs (speed, health, ammo, callouts, damage direction, vignette, F3) and the glue
//
// The rule for every element: the DOM is written only when the value it shows has changed, compared in the units a
// pixel or a digit can show. Positions that move every frame (the speed bar, the arcs) are transforms and opacity
// only, so the browser composites them without layout. The HUD runs on real time: hit stop never freezes it.

import type { CollisionWorld } from '../../sim/collide.ts'
import { makeTrace, traceRay } from '../../sim/collide.ts'
import { angleDelta, v3, v3addScaled, v3len, v3lenXZ, viewDir, yawOf } from '../../sim/math.ts'
import { MOVE } from '../../sim/tuning.ts'
import { GRAPPLE_ATTACHED, SURF_NOGRAPPLE, TICK_HZ, WEAPON_COUNT, WEAPON_LANCE } from '../../sim/types.ts'
import type { Actor, SimEvent } from '../../sim/types.ts'
import { LANCE, WEAPONS } from '../../sim/weapons.ts'
import type { Frame, Game, System } from '../api.ts'
import { createMenus } from './menu.ts'
import { createReticle } from './reticle.ts'
import { WEAPON_ACCENTS, el, injectHudStyle } from './style.ts'

const RAD_TO_DEG = 180 / Math.PI
const TIMES = '\u00d7'

// Layout scales with the window: designed at 1080p, never smaller than is readable.
const DESIGN_HEIGHT = 1080
const DESIGN_WIDTH = 1500
const SCALE_MIN = 0.85
const SCALE_MAX = 2.5
const BASE_FONT_PX = 14

// Speed (FEEL 1.6): the bar's ticks are the tiers a Runner climbs through.
const SPEED_BAR_MAX = 26
const SPEED_TICKS = [8.5, 11.5, 14, 20] // run, slide entry, Stitch laser, full Lance bonus
const SPEED_TIER_UP = [8.3, 11.5, 14, 20] // run speed itself hovers a hair under 8.5
const SPEED_TIER_SLACK = 0.3 // a tier is left this far below where it was entered: no flicker at the line
const SPEED_TEXT_S = 0.05 // digits faster than 20 Hz are a blur

// Callouts: the feed names what the hands just did, once, and gets out of the way.
const FEED_LINES = 3
const FEED_HOLD_S = 1.3
const FEED_FADE_S = 0.35
const FEED_PUNCH_S = 0.14
const FEED_PUNCH = 0.18
const AIR_MIN_S = 1.25 // a jump is 0.69 s: this is two links of a chain at least
const AIR_HOT_S = 3
const CHAIN_REST_TICKS = 36 // on your feet and not sliding this long ends a slide-hop chain
const HOP_SPEED_MIN = 9.5
const SLING_MIN = 15
const SLING_HOT = 19
const LANCE_CALL_MIN = 1.1
const LANCE_HOT = 1.5

// Damage (FEEL 4.4).
const ARC_COUNT = 4
const ARC_S = 1.0
const ARC_IN_S = 0.06
const HURT_S = 0.4
const LOW_HEALTH = 35
const LOW_HEALTH_FULL = 15
const LOW_PULSE_HZ = 1.4
const DRY_S = 0.24

const PERF_SAMPLES = 240
const PERF_TEXT_S = 0.25
const GRAPPLE_PROBE_TICKS = 4

type FeedLine = {
    el: HTMLElement
    key: string
    bornS: number
    punchS: number
    opacityQ: number
    scaleQ: number
}

type Arc = {
    el: HTMLElement
    bornS: number
    yaw: number // world yaw that looks at the source
    opacityQ: number
    turnQ: number
}

function isCollisionWorld(c: unknown): c is CollisionWorld {
    return typeof c === 'object' && c !== null && 'nodeBox' in c && 'planes' in c
}

export function createHud(game: Game): System {
    injectHudStyle()

    const root = el('div', 'fw')
    const play = el('div', 'fw-play')
    root.appendChild(play)
    game.hud.appendChild(root)

    // ---- damage layers, under everything else ----------------------------------------------------------------------

    const vignette = el('div', 'fw-vignette')
    const hurt = el('div', 'fw-hurt')
    play.appendChild(vignette)
    play.appendChild(hurt)
    const arcBox = el('div', 'fw-arcs')
    const arcs: Arc[] = []
    for (let i = 0; i < ARC_COUNT; i++) {
        const e = el('div', 'fw-arc')
        arcBox.appendChild(e)
        arcs.push({ el: e, bornS: -10, yaw: 0, opacityQ: 0, turnQ: 1e9 })
    }
    play.appendChild(arcBox)
    let vignetteQ = 0
    let hurtQ = 0
    let hurtBornS = -10
    let hurtStrength = 0

    // ---- reticle ---------------------------------------------------------------------------------------------------

    const reticle = createReticle(game, play)

    // ---- speed -----------------------------------------------------------------------------------------------------

    const speedBox = el('div', 'fw-speed')
    // The digits get their own text node: the unit hangs off the number's right edge, so the number itself stays
    // centered under the crosshair whatever it reads.
    const speedNum = el('span', 'fw-speed-num')
    const speedText = document.createTextNode('0.0')
    speedNum.appendChild(speedText)
    speedNum.appendChild(el('span', 'fw-speed-unit', 'm/s'))
    speedBox.appendChild(speedNum)
    const speedBar = el('div', 'fw-speed-bar')
    const speedFill = el('div', 'fw-speed-fill')
    speedBar.appendChild(speedFill)
    for (let i = 0; i < SPEED_TICKS.length; i++) {
        const tick = el('div', 'fw-speed-tick')
        tick.style.left = `${((SPEED_TICKS[i] / SPEED_BAR_MAX) * 100).toFixed(2)}%`
        speedBar.appendChild(tick)
    }
    speedBox.appendChild(speedBar)
    play.appendChild(speedBox)
    let speedTextQ = 0
    let speedTextS = -1
    let speedFillQ = 0
    let speedTier = 0

    // ---- callouts --------------------------------------------------------------------------------------------------

    const feedBox = el('div', 'fw-feed')
    const feed: FeedLine[] = []
    for (let i = 0; i < FEED_LINES; i++) {
        const e = el('div', 'fw-feed-line')
        e.style.top = `${(i * 1.5).toFixed(1)}em`
        feedBox.appendChild(e)
        feed.push({ el: e, key: '', bornS: -10, punchS: -10, opacityQ: 0, scaleQ: 100 })
    }
    play.appendChild(feedBox)

    function callout(key: string, text: string, hot: boolean): void {
        const now = game.frame.time
        let line = feed[0]
        let found = false
        // The same move again rewrites its own line (a chain counts up in place); otherwise the stalest line goes.
        for (let i = 0; i < FEED_LINES; i++) {
            const l = feed[i]
            if (l.key === key && now - l.bornS < FEED_HOLD_S + FEED_FADE_S) {
                line = l
                found = true
                break
            }
        }
        if (!found) for (let i = 1; i < FEED_LINES; i++) if (feed[i].bornS < line.bornS) line = feed[i]
        line.key = key
        line.bornS = now
        line.punchS = now
        line.el.textContent = text
        line.el.setAttribute('data-hot', hot ? '1' : '0')
    }

    // ---- health ----------------------------------------------------------------------------------------------------

    const healthBox = el('div', 'fw-stat fw-health')
    healthBox.appendChild(el('div', 'fw-stat-label', 'Hull'))
    const healthNum = el('div', 'fw-stat-num', '100')
    healthBox.appendChild(healthNum)
    const healthLine = el('div', 'fw-stat-line')
    const healthFill = el('div', 'fw-stat-fill')
    healthLine.appendChild(healthFill)
    healthBox.appendChild(healthLine)
    play.appendChild(healthBox)
    let healthShown = -1

    // ---- ammo and the four slots -----------------------------------------------------------------------------------

    const ammoBox = el('div', 'fw-stat fw-ammo')
    const ammoLabel = el('div', 'fw-stat-label', '')
    const ammoNum = el('div', 'fw-stat-num', '0')
    const ammoLine = el('div', 'fw-stat-line')
    const ammoFill = el('div', 'fw-stat-fill')
    ammoLine.appendChild(ammoFill)
    const slotRow = el('div', 'fw-slots')
    const slotNums: HTMLElement[] = []
    const slotEls: HTMLElement[] = []
    const slotShown: number[] = []
    for (let i = 0; i < WEAPON_COUNT; i++) {
        const slot = el('div', 'fw-slot')
        slot.style.setProperty('--sa', WEAPON_ACCENTS[i])
        slot.title = WEAPONS[i].name
        slot.appendChild(el('span', 'fw-slot-key', String(i + 1)))
        const n = el('span', '', '')
        slot.appendChild(n)
        slotRow.appendChild(slot)
        slotEls.push(slot)
        slotNums.push(n)
        slotShown.push(-1)
    }
    ammoBox.appendChild(ammoLabel)
    ammoBox.appendChild(ammoNum)
    ammoBox.appendChild(ammoLine)
    ammoBox.appendChild(slotRow)
    play.appendChild(ammoBox)
    let weaponShown = -1
    let ammoShown = -1
    let dryBornS = -10
    let dryOn = false

    // ---- death, F3 -------------------------------------------------------------------------------------------------

    const dead = el('div', 'fw-dead', 'Runner down')
    dead.appendChild(el('small', '', 'Relaunching'))
    dead.hidden = true
    play.appendChild(dead)
    let deadShown = false

    const perf = el('div', 'fw-perf')
    perf.hidden = true
    root.appendChild(perf)
    const perfMs = new Float32Array(PERF_SAMPLES)
    let perfAt = 0
    let perfCount = 0
    let perfTextS = -1
    let perfOn = false

    const menus = createMenus(game, root)
    let menuUp = false

    // ---- what the simulation did: chains, air time, the grapple probe -------------------------------------------

    let slideHops = 0
    let wallKicks = 0
    let hops = 0
    let restTicks = 0
    let landTick = -1
    let leftGroundTick = 0
    let wasGrounded = true
    let grappleTarget = false

    const eye = v3()
    const aim = v3()
    const end = v3()
    const trace = makeTrace()

    function resetRun(): void {
        slideHops = 0
        wallKicks = 0
        hops = 0
        restTicks = 0
        landTick = -1
        leftGroundTick = game.world.tick
        wasGrounded = true
    }

    function local(): Actor | undefined {
        return game.world.actors[game.localActor]
    }

    /** Would the hook bite what is under the crosshair? The pip promises it, so it asks the same questions. */
    function probeGrapple(a: Actor): void {
        grappleTarget = false
        const level = game.world.level
        const col = level.col
        if (!a.alive || !isCollisionWorld(col)) return
        eye.x = a.pos.x
        eye.y = a.pos.y + a.eyeHeight
        eye.z = a.pos.z
        viewDir(aim, game.viewYaw, game.viewPitch)
        v3addScaled(end, eye, aim, MOVE.grappleRangeM)
        traceRay(col, trace, eye, end)
        const reach = MOVE.grappleRangeM * trace.fraction
        if (trace.fraction < 1 && trace.brush >= 0) {
            const brush = level.brushes[trace.brush]
            grappleTarget = brush !== undefined && (brush.flags & SURF_NOGRAPPLE) === 0
        }
        if (grappleTarget) return
        // An enemy in front of the wall is an anchor too. Upright capsules: test the axis in plan, then the height.
        const enemies = game.world.enemies
        const flat = aim.x * aim.x + aim.z * aim.z
        for (let i = 0; i < enemies.length; i++) {
            const e = enemies[i]
            if (!e.alive) continue
            const ox = e.pos.x - eye.x
            const oz = e.pos.z - eye.z
            const t = flat > 1e-6 ? (ox * aim.x + oz * aim.z) / flat : 0
            if (t < 0 || t > reach) continue
            const px = aim.x * t - ox
            const pz = aim.z * t - oz
            const r = e.radius + MOVE.grappleEnemyPadM
            if (px * px + pz * pz > r * r) continue
            const y = eye.y + aim.y * t
            if (y < e.pos.y - r || y > e.pos.y + e.height + r) continue
            grappleTarget = true
            return
        }
    }

    function onTick(): void {
        const a = local()
        if (a === undefined) return
        const tick = game.world.tick
        if (tick % GRAPPLE_PROBE_TICKS === 0) probeGrapple(a)
        if (!a.alive) return

        if (a.onGround !== wasGrounded) {
            wasGrounded = a.onGround
            if (!a.onGround) {
                leftGroundTick = tick
            } else {
                // Off the ground through hops, walls and rope: the time since the feet last touched.
                const airS = (tick - leftGroundTick) / TICK_HZ
                if (airS >= AIR_MIN_S) callout('air', `Air ${airS.toFixed(1)} s`, airS >= AIR_HOT_S)
                wallKicks = 0
            }
        }
        if (a.onGround && !a.sliding) {
            if (++restTicks > CHAIN_REST_TICKS) slideHops = 0
            // Standing on it for more than a lazy hop's two ticks is a landing, not a hop.
            if (a.groundTicks > 4) hops = 0
        } else {
            restTicks = 0
        }
    }

    function onEvent(e: SimEvent): void {
        reticle.onEvent(e)
        const me = game.localActor
        switch (e.type) {
            case 'jump': {
                if (e.actor !== me) break
                if (e.kind === 'slide') {
                    slideHops++
                    if (slideHops >= 2) callout('slide', `Slide-hop ${TIMES}${slideHops}`, slideHops >= 4)
                } else if (e.kind === 'wall') {
                    wallKicks++
                    const speed = e.speed.toFixed(1)
                    const text = wallKicks >= 2 ? `Wall-kick ${TIMES}${wallKicks}  ${speed}` : `Wall-kick ${speed}`
                    callout('wall', text, e.speed >= 14 || wallKicks >= 3)
                } else if (e.kind === 'ground') {
                    // A jump on the very tick of the landing is the buffered, timed hop: no friction, no speed lost.
                    if (landTick === game.world.tick && e.speed >= HOP_SPEED_MIN) {
                        hops++
                        if (hops >= 2) callout('hop', `Hop ${TIMES}${hops}  ${e.speed.toFixed(1)}`, hops >= 5)
                    } else {
                        hops = 0
                    }
                }
                break
            }
            case 'land':
                if (e.actor === me) landTick = game.world.tick
                break
            case 'grappleRelease': {
                if (e.actor !== me || !e.attached) break
                const a = local()
                if (a === undefined) break
                const speed = v3len(a.vel)
                if (speed >= SLING_MIN) callout('sling', `Sling ${speed.toFixed(1)}`, speed >= SLING_HOT)
                break
            }
            case 'fire': {
                if (e.actor !== me || e.weapon !== WEAPON_LANCE) break
                const a = local()
                if (a === undefined) break
                // The Lance pays for speed: say what it paid.
                const over = (v3len(a.vel) - LANCE.speedMin) / LANCE.speedSpan
                const scale = 1 + LANCE.speedBonus * (over < 0 ? 0 : over > 1 ? 1 : over)
                if (scale >= LANCE_CALL_MIN) callout('lance', `Lance ${TIMES}${scale.toFixed(2)}`, scale >= LANCE_HOT)
                break
            }
            case 'enemyDie': {
                if (e.actor !== me) break
                const a = local()
                if (a === undefined || a.onGround) break
                const how = a.wallRunning ? 'Wall kill' : a.grapple === GRAPPLE_ATTACHED ? 'Rope kill' : 'Air kill'
                callout('kill', how, true)
                break
            }
            case 'dryFire':
                if (e.actor === me) dryBornS = game.frame.time
                break
            case 'actorHurt':
                if (e.actor !== me) break
                hurtBornS = game.frame.time
                hurtStrength = Math.min(1, 0.3 + e.amount / 60)
                break
            case 'hit': {
                // Self damage never raises a 'hit', so an arc always points at someone else.
                if (e.victim !== me) break
                if (e.dir.x * e.dir.x + e.dir.z * e.dir.z < 0.01) break
                let arc = arcs[0]
                for (let i = 1; i < ARC_COUNT; i++) if (arcs[i].bornS < arc.bornS) arc = arcs[i]
                arc.bornS = game.frame.time
                arc.yaw = yawOf(-e.dir.x, -e.dir.z)
                break
            }
            case 'actorDie':
            case 'actorSpawn':
                if (e.actor === me) resetRun()
                break
            default:
                break
        }
    }

    // ---- frame -----------------------------------------------------------------------------------------------------

    function drawSpeed(a: Actor, now: number): void {
        const speed = v3lenXZ(a.vel)
        const fillQ = Math.round(Math.min(1, speed / SPEED_BAR_MAX) * 400)
        if (fillQ !== speedFillQ) {
            speedFillQ = fillQ
            speedFill.style.transform = `scaleX(${fillQ / 400})`
        }
        let tier = 0
        for (let i = 0; i < SPEED_TIER_UP.length; i++) {
            if (speed >= SPEED_TIER_UP[i] - (i < speedTier ? SPEED_TIER_SLACK : 0)) tier = i + 1
        }
        if (tier !== speedTier) {
            speedTier = tier
            speedBox.setAttribute('data-tier', String(tier))
        }
        if (now - speedTextS >= SPEED_TEXT_S) {
            const textQ = Math.round(speed * 10)
            if (textQ !== speedTextQ) {
                speedTextQ = textQ
                speedTextS = now
                speedText.data = (textQ / 10).toFixed(1)
            }
        }
    }

    function drawFeed(now: number): void {
        for (let i = 0; i < FEED_LINES; i++) {
            const l = feed[i]
            const age = now - l.bornS
            const opacity = age < FEED_HOLD_S ? 1 : 1 - (age - FEED_HOLD_S) / FEED_FADE_S
            const opacityQ = opacity <= 0 ? 0 : Math.round(opacity * 20)
            if (opacityQ !== l.opacityQ) {
                l.opacityQ = opacityQ
                l.el.style.opacity = String(opacityQ / 20)
            }
            const punch = now - l.punchS
            const scaleQ = punch < FEED_PUNCH_S ? Math.round(100 * (1 + FEED_PUNCH * (1 - punch / FEED_PUNCH_S))) : 100
            if (scaleQ !== l.scaleQ) {
                l.scaleQ = scaleQ
                l.el.style.transform = scaleQ === 100 ? '' : `scale(${scaleQ / 100})`
            }
        }
    }

    function drawStats(a: Actor, now: number): void {
        const health = a.alive ? Math.max(0, Math.ceil(a.health)) : 0
        if (health !== healthShown) {
            healthShown = health
            healthNum.textContent = String(health)
            healthFill.style.transform = `scaleX(${Math.min(1, health / 100)})`
            healthBox.setAttribute('data-low', health < LOW_HEALTH ? '1' : '0')
        }

        const weapon = a.weapon
        const ammo = a.ammo[weapon]
        if (weapon !== weaponShown) {
            ammoLabel.textContent = WEAPONS[weapon].name
            ammoBox.style.setProperty('--wa', WEAPON_ACCENTS[weapon])
            for (let i = 0; i < WEAPON_COUNT; i++) slotEls[i].setAttribute('data-on', i === weapon ? '1' : '0')
        }
        if (weapon !== weaponShown || ammo !== ammoShown) {
            ammoShown = ammo
            ammoNum.textContent = String(ammo)
            const full = WEAPONS[weapon].ammo
            ammoFill.style.transform = `scaleX(${full > 0 ? Math.min(1, ammo / full) : 0})`
            ammoBox.setAttribute('data-empty', ammo > 0 ? '0' : '1')
        }
        weaponShown = weapon
        for (let i = 0; i < WEAPON_COUNT; i++) {
            const n = a.ammo[i]
            if (n === slotShown[i]) continue
            slotShown[i] = n
            slotNums[i].textContent = String(n)
            slotEls[i].setAttribute('data-empty', n > 0 ? '0' : '1')
        }
        const dry = now - dryBornS < DRY_S
        if (dry !== dryOn) {
            dryOn = dry
            ammoBox.setAttribute('data-dry', dry ? '1' : '0')
        }

        if (a.alive === deadShown) {
            deadShown = !a.alive
            dead.hidden = a.alive
        }
    }

    function drawDamage(a: Actor, now: number): void {
        for (let i = 0; i < ARC_COUNT; i++) {
            const arc = arcs[i]
            const age = now - arc.bornS
            let opacity = 0
            if (age < ARC_S && a.alive) {
                const out = (age - ARC_IN_S) / (ARC_S - ARC_IN_S)
                opacity = age < ARC_IN_S ? age / ARC_IN_S : 1 - out * out
            }
            const opacityQ = Math.round(opacity * 25)
            if (opacityQ !== arc.opacityQ) {
                arc.opacityQ = opacityQ
                arc.el.style.opacity = String(opacityQ / 25)
            }
            if (opacityQ === 0) continue
            // Up on the screen is ahead; a positive yaw difference is to the left, which CSS turns the other way.
            const turnQ = Math.round(-angleDelta(game.viewYaw, arc.yaw) * RAD_TO_DEG * 2)
            if (turnQ !== arc.turnQ) {
                arc.turnQ = turnQ
                arc.el.style.transform = `rotate(${turnQ / 2}deg)`
            }
        }

        const hurtAge = now - hurtBornS
        const fade = hurtAge < HURT_S ? 1 - hurtAge / HURT_S : 0
        const q = Math.round(hurtStrength * fade * fade * 40)
        if (q !== hurtQ) {
            hurtQ = q
            hurt.style.opacity = String(q / 40)
        }

        let low = 0
        if (a.alive && a.health < LOW_HEALTH) {
            const depth = Math.min(1, (LOW_HEALTH - a.health) / (LOW_HEALTH - LOW_HEALTH_FULL))
            low = depth * (0.62 + 0.38 * Math.sin(now * LOW_PULSE_HZ * Math.PI * 2))
        }
        const lowQ = Math.round(low * 40)
        if (lowQ !== vignetteQ) {
            vignetteQ = lowQ
            vignette.style.opacity = String(lowQ / 40)
        }
    }

    function drawPerf(f: Frame): void {
        if (f.dt > 0) {
            perfMs[perfAt] = f.dt * 1000
            perfAt = (perfAt + 1) % PERF_SAMPLES
            if (perfCount < PERF_SAMPLES) perfCount++
        }
        if (!perfOn || f.time - perfTextS < PERF_TEXT_S || perfCount === 0) return
        perfTextS = f.time
        let sum = 0
        let worst = 0
        for (let i = 0; i < perfCount; i++) {
            sum += perfMs[i]
            if (perfMs[i] > worst) worst = perfMs[i]
        }
        const mean = sum / perfCount
        const cap = game.settings.fpsCap
        perf.textContent =
            `${(1000 / mean).toFixed(0).padStart(4)} fps  ${mean.toFixed(2)} ms  worst ${worst.toFixed(1)} ms\n` +
            `sim ${TICK_HZ} Hz  tick ${game.world.tick}  cap ${cap > 0 ? cap : 'display'}  ` +
            `mouse ${game.rawMouse ? 'raw' : 'not raw'}`
    }

    function frame(f: Frame): void {
        const up = menus.frame()
        if (up !== menuUp) {
            menuUp = up
            play.hidden = up
        }
        drawPerf(f)
        if (up) return
        const a = local()
        if (a === undefined) return
        const now = f.time
        reticle.frame(f, a, grappleTarget)
        if (game.settings.showSpeed) drawSpeed(a, now)
        drawFeed(now)
        drawStats(a, now)
        drawDamage(a, now)
    }

    function onWorld(): void {
        resetRun()
        reticle.reset()
        grappleTarget = false
        hurtBornS = -10
        dryBornS = -10
        for (let i = 0; i < ARC_COUNT; i++) arcs[i].bornS = -10
        for (let i = 0; i < FEED_LINES; i++) feed[i].bornS = -10
    }

    function resize(width: number, height: number): void {
        let scale = Math.min(height / DESIGN_HEIGHT, width / DESIGN_WIDTH)
        scale = scale < SCALE_MIN ? SCALE_MIN : scale > SCALE_MAX ? SCALE_MAX : scale
        root.style.fontSize = `${(BASE_FONT_PX * scale).toFixed(2)}px`
        reticle.resize(width, height, scale)
    }

    function settingsChanged(): void {
        speedBox.hidden = !game.settings.showSpeed
    }

    function onKeyDown(e: KeyboardEvent): void {
        if (e.code !== 'F3' || e.repeat) return
        // F3 is "find next" in a browser: here it is the frame readout, as in every shooter since Quake's cg_drawFPS.
        e.preventDefault()
        perfOn = !perfOn
        perf.hidden = !perfOn
        perfTextS = -1
    }

    window.addEventListener('keydown', onKeyDown)
    settingsChanged()
    resize(window.innerWidth || DESIGN_WIDTH, window.innerHeight || DESIGN_HEIGHT)

    return { onEvent, onTick, frame, onWorld, resize, settingsChanged }
}
