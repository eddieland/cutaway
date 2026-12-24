/** A Hundred Tuesdays: draw one route, let a hundred crews run it at once, count who comes home, draw again. */
import {
    INK,
    clockText,
    createView,
    fit,
    label,
    lanesOf,
    paintClock,
    paintGuards,
    paintLine,
    ring,
    toMeters,
} from './board.ts'
import type { Lane } from './board.ts'
import { advance, gather, paintCrowd, paintLayer } from './ghosts.ts'
import type { Crowd } from './ghosts.ts'
import { CREW_KINDS, clockOf, hire, makePlan, placeAt, rehearse, runNight, worstSpot } from './heist.ts'
import type { Clock, Fate, Plan, RoutePoint } from './heist.ts'
import { ALARM_S, VAN } from './level.ts'
import { addWait, extend, finish, fromVan, joinAt, passesNear } from './sketch.ts'
import type { Route } from './sketch.ts'

import './style.css'

/** The night runs this much faster than the clock on the wall. */
const SPEED = 4
const NEAR_M = 0.8
/** A finger that moves less than this has tapped. */
const DRAG_PX = 9

function find<T extends Element>(selector: string, type: new () => T): T {
    const el = document.querySelector(selector)
    if (!(el instanceof type)) {
        throw new TypeError(`The page has no ${selector}.`)
    }
    return el
}

const canvas = find('#board', HTMLCanvasElement)
const big = find('#big', HTMLElement)
const small = find('#small', HTMLElement)
const bestText = find('#best', HTMLElement)
const lastText = find('#last', HTMLElement)
const pick = find('#pick', HTMLElement)
const crewRow = find('#crews', HTMLElement)
const undoButton = find('#undo', HTMLButtonElement)
const clearButton = find('#clear', HTMLButtonElement)
const goButton = find('#go', HTMLButtonElement)
const log = find('#log', HTMLElement)

const view = createView(canvas)

/** A route with everything the screen wants to know about it. */
interface Drawn {
    readonly route: Route
    readonly plan: Plan
    readonly lane: readonly Lane[]
    readonly clock: Clock
    readonly rehearsal: Fate
}

interface Drag {
    readonly points: RoutePoint[]
    readonly from: number
    readonly old: Route | null
}

interface Marks {
    readonly crowd: Crowd
    readonly worst: ReturnType<typeof worstSpot>
}

let mode: 'plan' | 'run' | 'result' = 'plan'
let current: Drawn | null = null
let past: (Route | null)[] = []
let crewIndex = 0
let drag: Drag | null = null
let press: { id: number; x: number; y: number; mouse: boolean } | null = null
let hover: { x: number; y: number } | null = null
let marks: Marks | null = null
let timeS = 0
let best = 0
let tries = 0
let nudgeS = 0

const dollars = (amount: number): string => `$${Math.round(amount).toLocaleString('en-US')}`
const crew = (): (typeof CREW_KINDS)[number] => {
    const kind = CREW_KINDS[crewIndex]
    if (kind === undefined) {
        throw new RangeError(`There is no crew ${crewIndex}.`)
    }
    return kind
}

function dress(route: Route): Drawn {
    const plan = makePlan(route.points)
    return { route, plan, lane: lanesOf(route.points), clock: clockOf(plan, null, null), rehearsal: rehearse(plan) }
}

function speak(headline: string, detail: string, tone: '' | 'good' | 'bad' = ''): void {
    if (big.textContent !== headline) {
        big.textContent = headline
    }
    if (small.textContent !== detail) {
        small.textContent = detail
    }
    small.className = tone
}

function refresh(): void {
    undoButton.disabled = past.length === 0 || mode === 'run'
    clearButton.disabled = current === null && mode !== 'run'
    goButton.disabled = current === null
    const word = mode === 'run' ? 'Skip' : mode === 'result' ? 'Redraw' : 'Go'
    goButton.replaceChildren(word, ' ', Object.assign(document.createElement('kbd'), { textContent: 'Space' }))
    for (const [i, button] of [...crewRow.children].entries()) {
        button.setAttribute('aria-pressed', String(i === crewIndex))
    }
    if (mode !== 'plan') {
        return
    }
    if (current === null) {
        speak('Drag from the van', 'to a safe. The way home draws itself.')
        return
    }
    const { plan, rehearsal, clock } = current
    const doneS = clock.arriveS.at(-1) ?? 0
    if (plan.take === 0) {
        speak(`${clockText(doneS)}, and no safe`, 'Draw the line up to a safe.', 'bad')
    } else {
        const headline = `${dollars(plan.take)} a crew, ${clockText(doneS)}`
        if (rehearsal.home) {
            speak(headline, 'On time it works. Tap the line to wait 1 s.', 'good')
        } else {
            const why = rehearsal.by < 0 ? 'Even on time, the alarm goes first.' : 'Even on time, a guard sees them:'
            speak(headline, `${why} ${rehearsal.by < 0 ? '' : clockText(rehearsal.endS)}`, 'bad')
        }
    }
}

function setRoute(route: Route | null, showFromS = 0): void {
    past.push(current?.route ?? null)
    past = past.slice(-60)
    current = route === null ? null : dress(route)
    timeS = Math.max(0, showFromS)
    refresh()
}

function undo(): void {
    if (mode === 'run' || past.length === 0) {
        return
    }
    const route = past.pop() ?? null
    current = route === null ? null : dress(route)
    mode = 'plan'
    timeS = 0
    closePick()
    refresh()
}

function clear(): void {
    closePick()
    drag = null
    mode = 'plan'
    marks = null
    if (current !== null) {
        setRoute(null)
    }
    refresh()
}

function chooseCrew(index: number): void {
    if (mode === 'run') {
        return
    }
    crewIndex = index
    mode = 'plan'
    timeS = 0
    refresh()
}

function go(): void {
    closePick()
    if (current === null || drag !== null) {
        nudgeS = 1
        return
    }
    if (mode === 'result') {
        mode = 'plan'
        timeS = 0
    } else if (mode === 'run' && marks !== null) {
        for (; timeS < marks.crowd.night.endS; timeS += 0.1) {
            advance(marks.crowd, timeS + 0.1, 0.1)
        }
    } else {
        const night = runNight(current.plan, crew())
        marks = { crowd: gather(view, current.plan, night), worst: worstSpot(night) }
        mode = 'run'
        timeS = 0
    }
    refresh()
}

function settle({ crowd }: Marks): void {
    const { night, plan } = crowd
    mode = 'result'
    tries++
    const kind = crew()
    const record = night.money > best
    best = Math.max(best, night.money)
    bestText.textContent = dollars(best)
    lastText.textContent = dollars(night.money)
    const byAlarm = night.fates.filter((fate) => !fate.home && fate.by < 0).length
    const share = kind.cut === 0 ? '' : ` − ${kind.cut * 100}%`
    const alarm = byAlarm === 0 ? '' : ` The alarm got ${byAlarm}.`
    speak(
        `${night.home} of 100 home`,
        `${night.home} × ${dollars(plan.take)}${share} = ${dollars(night.money)}.${alarm}`,
        record ? 'good' : '',
    )
    const line = document.createElement('li')
    line.append(
        Object.assign(document.createElement('span'), { textContent: `${tries}. ${kind.name}, ${night.home} home` }),
        Object.assign(document.createElement('span'), { textContent: dollars(night.money) }),
    )
    log.prepend(line)
    refresh()
}

// ---------------------------------------------------------------- fingers and mice

function toBoard(event: PointerEvent): { x: number; y: number } {
    const box = canvas.getBoundingClientRect()
    return {
        x: (event.clientX - box.left - view.left) / view.scale,
        y: (event.clientY - box.top - view.top) / view.scale,
    }
}

function closePick(): void {
    pick.hidden = true
    pick.replaceChildren()
}

function waitAt(at: number): void {
    closePick()
    if (current === null) {
        return
    }
    const arriveS = current.clock.arriveS[at] ?? 0
    setRoute(addWait(current.route, at), arriveS - 4)
}

function tap(x: number, y: number, mouse: boolean): void {
    if (current === null) {
        nudgeS = 1
        return
    }
    const { lane, clock, plan } = current
    const passes = passesNear(lane, x, y, NEAR_M)
    const nearest = passes.toSorted((a, b) => a.d - b.d)[0]
    if (nearest === undefined) {
        return
    }
    if (passes.length === 1 || mouse) {
        waitAt(nearest.at)
        return
    }
    // Going in and coming out lie closer together than a fingertip: ask.
    pick.replaceChildren(
        ...passes.slice(0, 4).map(({ at }) => {
            const button = document.createElement('button')
            button.type = 'button'
            const way = plan.lootAt < 0 ? 'At' : at > plan.lootAt ? 'Coming out at' : 'Going in at'
            button.textContent = `${way} ${clockText(clock.arriveS[at] ?? 0)}: wait 1 s`
            button.addEventListener('click', () => waitAt(at))
            return button
        }),
    )
    pick.hidden = false
    const halfW = pick.offsetWidth / 2 + 6
    const halfH = pick.offsetHeight / 2 + 6
    const px = Math.max(halfW, Math.min(view.widthPx - halfW, view.left + x * view.scale))
    const py = Math.max(halfH, Math.min(view.heightPx - halfH, view.top + y * view.scale - halfH - 14))
    pick.style.left = `${px}px`
    pick.style.top = `${py}px`
}

/** Decides what a drag that begins here means: a new line, more of this one, or a piece of it again. */
function beginDrag(x: number, y: number): Drag | null {
    const route = current?.route ?? null
    if (route === null) {
        return { points: fromVan(), from: 0, old: null }
    }
    const tip = route.points[route.drawn - 1]
    const atVan = Math.hypot(x - VAN.x, y - VAN.y) < 1.2
    const tipAtVan = tip === undefined || Math.hypot(tip.x - VAN.x, tip.y - VAN.y) < 1.2
    if (tip !== undefined && !tipAtVan && Math.hypot(x - tip.x, y - tip.y) < NEAR_M) {
        return { points: route.points.slice(0, route.drawn), from: route.drawn - 1, old: null }
    }
    if (atVan) {
        return { points: fromVan(), from: 0, old: null }
    }
    const nearest = passesNear(current?.lane ?? [], x, y, NEAR_M).toSorted((a, b) => a.d - b.d)[0]
    if (nearest === undefined) {
        return null
    }
    return { points: route.points.slice(0, nearest.at + 1), from: nearest.at, old: route }
}

canvas.addEventListener('pointerdown', (event) => {
    if (press !== null || mode === 'run' || event.button !== 0) {
        return
    }
    closePick()
    if (mode === 'result') {
        mode = 'plan'
        timeS = 0
        refresh()
    }
    canvas.setPointerCapture(event.pointerId)
    press = { id: event.pointerId, x: event.clientX, y: event.clientY, mouse: event.pointerType === 'mouse' }
})

canvas.addEventListener('pointermove', (event) => {
    const at = toBoard(event)
    if (press === null) {
        hover = event.pointerType === 'mouse' && mode === 'plan' ? at : null
        return
    }
    if (event.pointerId !== press.id) {
        return
    }
    hover = null
    if (drag === null) {
        if (Math.hypot(event.clientX - press.x, event.clientY - press.y) < DRAG_PX) {
            return
        }
        const box = canvas.getBoundingClientRect()
        drag = beginDrag((press.x - box.left - view.left) / view.scale, (press.y - box.top - view.top) / view.scale)
        if (drag === null) {
            press = null
            nudgeS = 1
            return
        }
    }
    extend(drag.points, at.x, at.y)
})

function release(event: PointerEvent, cancelled: boolean): void {
    if (press === null || event.pointerId !== press.id) {
        return
    }
    const { mouse } = press
    press = null
    if (drag === null) {
        if (!cancelled) {
            const at = toBoard(event)
            tap(at.x, at.y, mouse)
        }
        return
    }
    const { points, from, old } = drag
    drag = null
    if (points.length > from + 1) {
        setRoute(finish(points, old, from))
    }
}

canvas.addEventListener('pointerup', (event) => release(event, false))
canvas.addEventListener('pointercancel', (event) => release(event, true))
canvas.addEventListener('pointerleave', () => {
    hover = null
})

undoButton.addEventListener('click', undo)
clearButton.addEventListener('click', clear)
goButton.addEventListener('click', go)

globalThis.addEventListener('keydown', (event) => {
    if (event.repeat || event.metaKey || event.altKey || (event.ctrlKey && event.key !== 'z')) {
        return
    }
    const key = event.key.toLowerCase()
    if (key === ' ') {
        // Also when a button has the focus: Space is always Go.
        event.preventDefault()
        go()
    } else if (key === 'z') {
        undo()
    } else if (key === 'r') {
        clear()
    } else if (key === '1' || key === '2' || key === '3') {
        chooseCrew(Number(key) - 1)
    }
})
globalThis.addEventListener('keyup', (event) => {
    if (event.key === ' ') {
        event.preventDefault()
    }
})

// Each crew's card shows how far apart fifty of them arrive at the end of the same half minute.
for (const [i, kind] of CREW_KINDS.entries()) {
    const button = document.createElement('button')
    button.type = 'button'
    const dots = hire(7, 50)
        .map((temper) => {
            const off = temper.pace * kind.paceSd * 30 + (temper.stop[0] ?? 0) * kind.stopSd * 5
            return `<circle cx="${(50 + off * 4.2).toFixed(1)}" cy="6" r="1.7" opacity="0.5"/>`
        })
        .join('')
    const cut = kind.cut === 0 ? 'free' : `takes ${kind.cut * 100}%`
    const strip = `<svg viewBox="0 0 100 12" aria-hidden="true">${dots}</svg>`
    button.innerHTML = `<b>${kind.name}</b><small>${cut}</small>${strip}`
    button.addEventListener('click', () => chooseCrew(i))
    crewRow.append(button)
}

// ---------------------------------------------------------------- the picture

const NO_ALERT = [0, 0] as const
const man = { x: 0, y: 0 }

function paintMarks(ctx: CanvasRenderingContext2D, { crowd, worst }: Marks, strong: boolean): void {
    ctx.strokeStyle = strong ? 'rgb(255 90 82 / 90%)' : 'rgb(255 90 82 / 60%)'
    ctx.lineWidth = 0.05
    ctx.beginPath()
    for (const fate of crowd.night.fates) {
        if (!fate.home) {
            ctx.moveTo(fate.x - 0.09, fate.y - 0.09)
            ctx.lineTo(fate.x + 0.09, fate.y + 0.09)
            ctx.moveTo(fate.x + 0.09, fate.y - 0.09)
            ctx.lineTo(fate.x - 0.09, fate.y + 0.09)
        }
    }
    ctx.stroke()
    if (worst !== null) {
        ring(ctx, worst.x, worst.y, 1.2, INK.red, 0.1)
        label(ctx, `${worst.count} caught here`, worst.x, worst.y + (worst.y < 2 ? 1.65 : -1.6), INK.red)
    }
}

function paintPlan(ctx: CanvasRenderingContext2D): void {
    if (drag !== null) {
        const tip = drag.points.at(-1) ?? VAN
        if (drag.old !== null && current !== null) {
            paintLine(ctx, current.plan, current.lane, current.route.drawn, 0.25)
            const join = drag.old.points[drag.points.length - drag.from < 4 ? -1 : joinAt(tip, drag.old, drag.from)]
            if (join !== undefined) {
                ring(ctx, join.x, join.y, 0.5, INK.text, 0.06)
            }
        }
        const plan = makePlan(drag.points)
        paintLine(ctx, plan, lanesOf(drag.points), drag.points.length, 1)
        ring(ctx, tip.x, tip.y, 0.42, INK.text, 0.1)
        return
    }
    if (current === null) {
        const beat = 0.5 + 0.5 * Math.sin(timeS * 1.6)
        ring(ctx, VAN.x, VAN.y, 1.35 + beat * 0.25, `rgb(143 193 255 / ${0.35 + beat * 0.5})`, 0.1)
        return
    }
    const { plan, lane, clock, rehearsal, route } = current
    paintLine(ctx, plan, lane, route.drawn, 1)
    const tip = lane[route.drawn - 1]
    if (tip !== undefined && route.drawn < lane.length) {
        ring(ctx, tip.x, tip.y, 0.3, INK.text, 0.08)
    }
    if (hover !== null) {
        const over = passesNear(lane, hover.x, hover.y, NEAR_M).toSorted((a, b) => a.d - b.d)[0]
        const p = lane[over?.at ?? -1]
        if (p !== undefined) {
            ring(ctx, p.x, p.y, 0.24, INK.text, 0.07)
        }
    }
    if (!rehearsal.home) {
        const p = lane[placeAt(plan, clock, rehearsal.endS, 0, man)]
        if (p !== undefined) {
            ring(ctx, man.x, man.y, 0.55, INK.red, 0.12)
            label(ctx, rehearsal.by < 0 ? 'alarm' : 'seen here', man.x, man.y + 0.98, INK.red)
        }
    }
    // The crew that is never late walks the plan, so that the guards are seen where they will be.
    const shownS = rehearsal.home ? timeS : Math.min(timeS, rehearsal.endS)
    placeAt(plan, clock, shownS, 0, man)
    ctx.fillStyle = shownS < timeS ? INK.red : INK.text
    ctx.strokeStyle = '#0c1019'
    ctx.lineWidth = 0.08
    ctx.beginPath()
    ctx.arc(man.x, man.y, 0.26, 0, Math.PI * 2)
    ctx.fill()
    ctx.stroke()
}

function paint(): void {
    const { ctx } = view
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    ctx.drawImage(view.still, 0, 0)
    toMeters(ctx, view)
    if (mode === 'plan') {
        if (marks !== null) {
            paintLayer(view, marks.crowd.flow, 0.3)
        }
        paintGuards(ctx, timeS, NO_ALERT)
        if (marks !== null) {
            paintMarks(ctx, marks, false)
        }
        paintPlan(ctx)
    } else if (marks !== null) {
        paintGuards(ctx, timeS, marks.crowd.alert)
        paintCrowd(view, marks.crowd, timeS)
        if (mode === 'result') {
            paintMarks(ctx, marks, true)
        }
        if (marks.crowd.home > 0) {
            label(ctx, `${marks.crowd.home} home`, VAN.x, VAN.y + 0.83, INK.gold, 0.62)
        }
    }
    paintClock(ctx, timeS)
    if (nudgeS > 0) {
        const where = current === null ? 'Drag from the van' : 'Drag from the van or the line'
        label(ctx, where, 6.5, 13, INK.text, 0.7)
    }
}

function step(dtS: number): void {
    nudgeS = Math.max(0, nudgeS - dtS / 1.6)
    if (mode === 'run' && marks !== null) {
        const { crowd } = marks
        const next = timeS + dtS * SPEED
        advance(crowd, next, dtS * SPEED)
        timeS = next
        speak(`${crowd.home} home, ${crowd.caught} caught`, `${100 - crowd.home - crowd.caught} still out there`)
        // A breath after the last one, before the number.
        if (timeS > crowd.night.endS + SPEED * 0.6) {
            settle(marks)
        }
    } else if (mode === 'plan' && drag !== null) {
        const plan = makePlan(drag.points)
        timeS = clockOf(plan, null, null).leaveS.at(-1) ?? 0
        speak(`${clockText(timeS)} so far`, 'The guards stand where they will then.')
    } else if (mode === 'plan') {
        timeS += dtS * (current === null ? 2 : SPEED)
        const doneS = current === null ? ALARM_S - 1 : (current.clock.arriveS.at(-1) ?? 0) + 2
        if (timeS > doneS) {
            timeS = 0
        }
    }
}

let beforeMs = 0
function frame(nowMs: number): void {
    const dtS = Math.min(0.05, Math.max(0, (nowMs - beforeMs) / 1000))
    beforeMs = nowMs
    if (fit(view) && marks !== null) {
        // The wakes were drawn for another size.
        marks = null
        if (mode !== 'plan') {
            mode = 'plan'
            timeS = 0
            refresh()
        }
    }
    step(dtS)
    paint()
    requestAnimationFrame(frame)
}

refresh()
requestAnimationFrame(frame)
