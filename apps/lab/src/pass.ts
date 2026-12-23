import { FrameSeries, matchesOnly, passMarkdown } from '@cutaway/core'
import type { PassExhibit, PassFacts, PassGuided, PassReport, PassSoak, ProbeResult } from '@cutaway/core'
import { readAdapterFacts } from '@cutaway/gfx'
import type { ArtKit, Gfx, RayRateProbe } from '@cutaway/gfx'
import { CATALOG, mountExhibit } from '@cutaway/kit'
import type { ExhibitMeta, MountedExhibit } from '@cutaway/kit'
import { createPassScreen, report as sendToBridge } from '@cutaway/shell'
import type { PassScreen, PassSummary } from '@cutaway/shell'

import { REGISTRY } from './registry.ts'

/**
 * The device pass, `/?pass`: one tap, then the phone is put down. It reads what the device says about
 * itself, runs the GPU probes (spikes S1 and S4), measures every exhibit in its first capture shot's state,
 * soaks one exhibit (spike S0), and ends on a summary with the Markdown to paste into the docs.
 *
 *   ?pass                 everything: about nine minutes
 *   ?pass=probes          facts and probes only
 *   &warm=3&measure=10    seconds per exhibit before and during measurement
 *   &soak=300&soakx=conveyor  seconds of soak (0 for none) and which exhibit
 *   &only=frustum,lights  only exhibits whose id contains one of these
 *   &pending=1            only what still waits for a phone: exhibits with no device-pass row in their notes,
 *                         and the roadmap's unticked spikes that need a hand (a guided step each, before the rest)
 *   &guide=0              skip the guided steps
 *   &needs=full           only exhibits of this tier (pass-check measures the `full` ones off screen)
 *   &device=Pixel+8       the device's name; &auto=1 starts without the tap (for the headless check)
 *
 * performance.now() and timers are used freely here: this page measures, it does not simulate.
 */

export interface PassEnv {
    readonly gfx: Gfx
    /** Null when only the probes are wanted: no exhibit can then be mounted. */
    readonly artKit: ArtKit | null
    /** The element that holds the canvas while an exhibit is mounted. */
    readonly host: HTMLElement
    readonly root: HTMLElement
    readonly assetsUrl: string
    readonly query: URLSearchParams
    /** The GPU probes' results. Boot runs them before the first frame is drawn. */
    readonly probes: readonly ProbeResult[]
    /** Spike SR2's million rays, already run cold with the probes. The pass runs it again warm and after the soak. */
    readonly rayRate: RayRateProbe | null
    /** Dev server only: also append the report to `.lab/device.ndjson`. */
    readonly bridge: boolean
}

/** What the headless check reads from the page. */
export interface PassProbe {
    done: boolean
    report: PassReport | null
    markdown: string
}

declare global {
    // oxlint-disable-next-line eslint/no-var, vars-on-top -- only `var` declares a property of globalThis
    var cutawayPass: PassProbe | undefined
}

/** Written into the build by `vite.config.ts`, from each exhibit's NOTES.md and the roadmap. */
declare const CUTAWAY_PENDING: { readonly exhibits: readonly string[]; readonly spikes: readonly string[] }

/**
 * Spikes that need a hand and an opinion. Each opens an exhibit as a visitor finds it, says what to try, and then
 * asks yes or no. They run first, while the phone is still being held.
 */
interface GuidedStep {
    readonly spike: string
    readonly id: string
    readonly query: string
    readonly title: string
    readonly text: string
    readonly questions: readonly string[]
}

const GUIDED_STEPS: readonly GuidedStep[] = [
    {
        spike: 'SW3',
        id: 'infinite',
        query: 'dig=1',
        title: 'Walk and dig with one thumb',
        text:
            'Steer with the stick, and tap the ground to dig as you go, using the same thumb. A block you dug gets ' +
            'a blue outline. Try it for half a minute, then tap Done.',
        questions: [
            'With the thumb that steers, can you tap to dig without the walk stopping for more than a moment?',
            'Did the taps dig where you aimed?',
        ],
    },
    {
        spike: 'SW1',
        id: 'blocks',
        query: '',
        title: 'Dig the hill',
        text: 'Tap the hill a few times to dig holes in it. Then tap Done.',
        questions: ['Did each hole appear at once, within a frame or two of the tap?'],
    },
]

const STORE_KEY = 'cutaway-device-pass'
/** Give up waiting for an exhibit's content after this long, and measure what is there. */
const READY_TIMEOUT_MS = 60_000
const EMPTY = { frames: 0, p50Ms: 0, p95Ms: 0, maxMs: 0, longFrames: 0 }

const sleep = (ms: number): Promise<void> =>
    new Promise((resolve) => {
        setTimeout(resolve, ms)
    })

const nextFrame = (): Promise<number> =>
    new Promise((resolve) => {
        requestAnimationFrame(resolve)
    })

function numberParam(query: URLSearchParams, name: string, fallback: number): number {
    const value = Number.parseFloat(query.get(name) ?? '')
    return Number.isFinite(value) && value >= 0 ? value : fallback
}

/** A first guess at the device's name, for the viewer to correct. */
function guessLabel(userAgent: string): string {
    const android = /Android [\d.]+; ([^;)]+)/u.exec(userAgent)?.[1]
    if (android !== undefined) {
        return android.trim()
    }
    for (const name of ['iPhone', 'iPad', 'Macintosh', 'Windows', 'CrOS', 'Linux']) {
        if (userAgent.includes(name)) {
            return name
        }
    }
    return 'this device'
}

/** The display's refresh rate, from the median gap between animation frames on an idle page. */
async function measureRefreshHz(): Promise<number> {
    const gaps: number[] = []
    let last = await nextFrame()
    for (let i = 0; i < 40; i++) {
        // oxlint-disable-next-line no-await-in-loop -- one frame after another is the measurement
        const now = await nextFrame()
        gaps.push(now - last)
        last = now
    }
    const median = gaps.toSorted((a, b) => a - b)[gaps.length >> 1] ?? 16.7
    return 1000 / Math.max(1, median)
}

function heapMb(): number {
    const memory: unknown = 'memory' in performance ? performance.memory : null
    if (typeof memory === 'object' && memory !== null && 'usedJSHeapSize' in memory) {
        const used = memory.usedJSHeapSize
        return typeof used === 'number' ? used / 1_048_576 : -1
    }
    return -1
}

async function readFacts(env: PassEnv, label: string): Promise<PassFacts> {
    const { gfx } = env
    const memory: unknown = 'deviceMemory' in navigator ? navigator.deviceMemory : 0
    return {
        label,
        userAgent: navigator.userAgent,
        backend: gfx.backend,
        tier: gfx.tier,
        ...readAdapterFacts(gfx.renderer),
        gpuTiming: gfx.gpuTiming,
        devicePixelRatio: globalThis.devicePixelRatio,
        pixelRatio: Math.min(2, globalThis.devicePixelRatio),
        screenCss: [screen.width, screen.height],
        canvasCss: [env.host.clientWidth, env.host.clientHeight],
        cores: navigator.hardwareConcurrency,
        memoryGb: typeof memory === 'number' ? memory : 0,
        refreshHz: await measureRefreshHz(),
    }
}

function isStoredReport(value: unknown): value is PassReport {
    return typeof value === 'object' && value !== null && 'facts' in value && 'exhibits' in value && 'probes' in value
}

function loadStored(): PassReport | null {
    try {
        const parsed: unknown = JSON.parse(localStorage.getItem(STORE_KEY) ?? 'null')
        return isStoredReport(parsed) ? parsed : null
    } catch {
        return null
    }
}

/** Keep what has been measured so far: if the tab dies in the soak, that is itself the soak's answer. */
function store(report: PassReport): void {
    try {
        localStorage.setItem(STORE_KEY, JSON.stringify(report))
    } catch {
        // Private browsing or a full quota: the run simply cannot be recovered after a crash.
    }
}

function summarize(report: PassReport, interrupted: boolean): PassSummary {
    const lines: PassSummary['lines'][number][] = []
    const { facts } = report
    lines.push({
        text: `${facts.label}: ${facts.backend}, ${facts.tier} tier, ${facts.adapter || 'adapter not reported'}`,
        tone: 'ok',
    })
    for (const probe of report.probes) {
        const tone = probe.status === 'pass' ? 'ok' : probe.status === 'skipped' ? 'warn' : 'bad'
        lines.push({ text: `${probe.name}: ${probe.status}. ${probe.detail}`, tone })
    }
    for (const step of report.guided ?? []) {
        const said = step.answers.map((item) => `${item.question} ${item.answer}.`).join(' ')
        lines.push({ text: `${step.spike}: ${said}`, tone: 'ok' })
    }
    const failed = report.exhibits.filter((run) => run.status === 'error')
    const slow = report.exhibits.filter((run) => run.status === 'ok' && run.frame.p95Ms > 1000 / 60 + 2)
    const measured = report.exhibits.filter((run) => run.status === 'ok').length
    if (report.exhibits.length > 0) {
        const which = slow.length === 0 ? '' : ` (${slow.map((run) => run.number).join(', ')})`
        lines.push({
            text:
                `${measured} of ${report.exhibits.length} exhibits measured; ` +
                `${slow.length} with a 95th-percentile frame over budget${which}`,
            tone: slow.length === 0 ? 'ok' : 'warn',
        })
    }
    for (const run of failed) {
        lines.push({ text: `${run.number} ${run.title}: ${run.detail}`, tone: 'bad' })
    }
    const { soak } = report
    if (soak !== null) {
        const medians = `${soak.start.p50Ms.toFixed(1)} ms at the start, ${soak.end.p50Ms.toFixed(1)} ms at the end`
        lines.push({
            text:
                soak.status === 'ok'
                    ? `Soak, ${Math.round(soak.seconds)} s of ${soak.number}: median ${medians}`
                    : `Soak: ${soak.detail}`,
            tone: soak.status === 'ok' && soak.end.p50Ms < soak.start.p50Ms * 1.25 ? 'ok' : 'warn',
        })
    }
    if (interrupted) {
        lines.push({
            text: 'This run did not finish: the page was closed, reloaded or lost its tab before the end.',
            tone: 'bad',
        })
    }
    return {
        title: interrupted ? 'Last run, interrupted' : 'Done. Copy this into the docs.',
        lines,
        head: ['Exhibit', 'p50', 'p95', 'max', 'long', 'cpu p50', 'gpu', 'draws', 'ratio'],
        rows: report.exhibits.map((run) =>
            run.status === 'ok'
                ? [
                      `${run.number} ${run.title}`,
                      run.frame.p50Ms.toFixed(1),
                      run.frame.p95Ms.toFixed(1),
                      run.frame.maxMs.toFixed(1),
                      `${run.frame.longFrames}/${run.frame.frames}`,
                      run.cpu.p50Ms.toFixed(1),
                      run.gpuMs < 0 ? 'n/a' : run.gpuMs.toFixed(1),
                      String(run.counters['drawCalls'] ?? 0),
                      run.pixelRatio.toFixed(2),
                  ]
                : [`${run.number} ${run.title}`, run.status, '', '', '', '', '', '', ''],
        ),
        markdown: passMarkdown(report),
    }
}

interface Mounted {
    readonly mounted: MountedExhibit
    readonly frame: FrameSeries
    readonly cpu: FrameSeries
}

/**
 * States measured beside each exhibit's first shot, on a device with the full tier: the compute path of an exhibit
 * whose first shot is its script path. Each is (exhibit, shot name).
 */
const COMPUTE_STATES: readonly { readonly id: string; readonly shot: string }[] = [
    { id: 'flow', shot: 'gpu' },
    { id: 'survival-of-the-furthest', shot: 'gpu' },
]

/**
 * States measured beside a traced exhibit's first shot, on any tier. The first shot is the picture settled, which
 * traces nothing (Track R, rule 2); in `moving` the camera turns, every frame traces, and the trace is the size the
 * ray budget gives this device.
 */
const TRACED_STATES: readonly { readonly id: string; readonly shot: string }[] = [
    { id: 'one-ray', shot: 'moving' },
    { id: 'twenty-questions', shot: 'moving' },
    { id: 'line-of-sight', shot: 'moving' },
    { id: 'a-thousand-guesses', shot: 'moving' },
]

async function mountForPass(
    env: PassEnv,
    meta: ExhibitMeta,
    shotIndex: number | string,
    capacity: number,
    query = '',
): Promise<Mounted> {
    const load = REGISTRY[meta.id]
    const { artKit } = env
    if (load === undefined || artKit === null) {
        throw new Error('not in the registry, or the art kit is not loaded')
    }
    const module = await load()
    const frame = new FrameSeries(capacity)
    const cpu = new FrameSeries(capacity)
    const shot =
        typeof shotIndex === 'string'
            ? shotIndex
            : shotIndex < 0
              ? ''
              : (Object.keys(module.shots ?? {})[shotIndex] ?? '')
    const mounted = await mountExhibit(module, {
        gfx: env.gfx,
        artKit,
        host: env.host,
        assetsUrl: env.assetsUrl,
        query,
        mode: 'exhibit',
        // Nothing of the exhibit's goes into the address bar: a reload must come back to the pass.
        keepParams: [...env.query.keys()],
        onBack: () => {},
        sendReport: () => Promise.resolve(''),
        copyLink: () => Promise.resolve(''),
        measure: {
            shot,
            onFrame(frameMs, cpuMs) {
                frame.push(frameMs)
                cpu.push(cpuMs)
            },
        },
    })
    return { mounted, frame, cpu }
}

async function measureExhibit(
    env: PassEnv,
    meta: ExhibitMeta,
    warmS: number,
    measureS: number,
    status: (phase: string, doneS: number) => void,
    shotName?: string,
): Promise<PassExhibit> {
    const base = { id: meta.id, number: meta.number, title: meta.title }
    const blank = { frame: EMPTY, cpu: EMPTY, gpuMs: -1, pixelRatio: 0, headlineLabel: '', counters: {} }
    if (meta.needs === 'full' && env.gfx.tier !== 'full') {
        return { ...base, ...blank, shot: '', status: 'skipped', detail: 'needs the full tier' }
    }
    let run: Mounted | null = null
    try {
        status('loading', 0)
        // Room for a 240 Hz screen.
        run = await mountForPass(env, meta, shotName ?? 0, Math.ceil(measureS * 250) + 64)
        const { mounted, frame, cpu } = run
        const readyBy = performance.now() + READY_TIMEOUT_MS
        while (!mounted.ready() && performance.now() < readyBy) {
            // oxlint-disable-next-line no-await-in-loop -- polling the exhibit
            await sleep(100)
        }
        const late = mounted.ready() ? '' : 'content had not all arrived after 60 s'
        const passes = mounted.passes()
        passes.measure(Math.ceil(measureS * 250) + 64)
        status('warming up', 0)
        await sleep(warmS * 1000)
        frame.clear()
        cpu.clear()
        passes.clearMeasurement()
        // The last exhibit's GPU time must not be reported as this one's.
        env.gfx.gpuMs = -1
        let hidden = document.hidden
        const onHide = (): void => {
            hidden = true
        }
        document.addEventListener('visibilitychange', onHide)
        for (let s = 0; s < measureS; s++) {
            status('measuring', warmS + s)
            // oxlint-disable-next-line no-await-in-loop -- a second at a time, so the status line counts
            await sleep(Math.min(1, measureS - s) * 1000)
        }
        document.removeEventListener('visibilitychange', onHide)
        const shot = mounted.shotName()
        return {
            ...base,
            shot,
            status: 'ok',
            detail: [late, hidden ? 'the tab was hidden during the measurement' : ''].filter(Boolean).join('; '),
            frame: frame.summary(),
            cpu: cpu.summary(),
            gpuMs: env.gfx.gpuMs,
            passSource: passes.source,
            passes: passes.summary(),
            pixelRatio: mounted.pixelRatio(),
            headlineLabel: mounted.headlineLabel(),
            counters: mounted.counters(),
        }
    } catch (error) {
        return { ...base, ...blank, shot: '', status: 'error', detail: String(error).slice(0, 200) }
    } finally {
        run?.mounted.dispose()
    }
}

async function soakExhibit(
    env: PassEnv,
    meta: ExhibitMeta,
    soakS: number,
    status: (doneS: number) => void,
): Promise<PassSoak> {
    const base = { id: meta.id, number: meta.number, title: meta.title, seconds: soakS }
    let run: Mounted | null = null
    try {
        // No shot: the exhibit as a visitor finds it, playing itself.
        run = await mountForPass(env, meta, -1, Math.ceil(soakS * 250) + 64)
        const { mounted, frame } = run
        await sleep(1000)
        frame.clear()
        const heapStartMb = heapMb()
        const pixelRatioStart = mounted.pixelRatio()
        // The frame index at each half-minute mark.
        const marks = [0]
        const halves = Math.max(1, Math.round(soakS / 30))
        for (let h = 0; h < halves; h++) {
            status(h * 30)
            // oxlint-disable-next-line no-await-in-loop -- half a minute at a time
            await sleep((soakS / halves) * 1000)
            marks.push(frame.length)
        }
        const minuteP50Ms: number[] = []
        for (let m = 0; m + 2 < marks.length; m += 2) {
            minuteP50Ms.push(frame.summary(marks[m], marks[m + 2]).p50Ms)
        }
        return {
            ...base,
            status: 'ok',
            detail: '',
            start: frame.summary(marks[0], marks[1]),
            end: frame.summary(marks.at(-2), marks.at(-1)),
            minuteP50Ms,
            pixelRatioStart,
            pixelRatioEnd: mounted.pixelRatio(),
            heapStartMb,
            heapEndMb: heapMb(),
        }
    } catch (error) {
        return {
            ...base,
            status: 'error',
            detail: String(error).slice(0, 200),
            start: EMPTY,
            end: EMPTY,
            minuteP50Ms: [],
            pixelRatioStart: 0,
            pixelRatioEnd: 0,
            heapStartMb: -1,
            heapEndMb: -1,
        }
    } finally {
        run?.mounted.dispose()
    }
}

/** One guided step: open the exhibit, let the human try, ask, and keep what the exhibit counted meanwhile. */
async function runGuided(
    env: PassEnv,
    screen: PassScreen,
    step: GuidedStep,
    meta: ExhibitMeta,
    position: string,
): Promise<PassGuided> {
    const state = step.query === '' ? step.id : `${step.id}?${step.query}`
    let run: Mounted | null = null
    try {
        const mountedAtMs = performance.now()
        // No shot: the exhibit as a visitor finds it, taking touches.
        run = await mountForPass(env, meta, -1, 64, step.query)
        const { mounted } = run
        const tag = `Spike ${step.spike} · ${position}`
        const tried = screen.ask({ tag, title: step.title, text: step.text, choices: ['Done'] })
        let readyMs = -1
        while (readyMs < 0 && performance.now() - mountedAtMs < READY_TIMEOUT_MS) {
            if (mounted.ready()) {
                readyMs = performance.now() - mountedAtMs
            } else {
                // oxlint-disable-next-line no-await-in-loop -- polling the exhibit
                await sleep(50)
            }
        }
        await tried
        const seconds = (performance.now() - mountedAtMs) / 1000
        const counters = mounted.counters()
        const answers = []
        for (const question of step.questions) {
            // oxlint-disable-next-line no-await-in-loop -- one question after another
            const answer = await screen.ask({ tag, title: question, text: '', choices: ['Yes', 'No'] })
            answers.push({ spike: step.spike, question, answer: answer.toLowerCase() })
        }
        return { spike: step.spike, state, seconds, readyMs, answers, counters }
    } catch (error) {
        const answers = [{ spike: step.spike, question: 'The step failed:', answer: String(error).slice(0, 200) }]
        return { spike: step.spike, state, seconds: 0, readyMs: -1, answers, counters: {} }
    } finally {
        run?.mounted.dispose()
    }
}

/** Keep the screen on. Only works after a tap, which the Start button is. */
async function holdScreen(): Promise<void> {
    try {
        if ('wakeLock' in navigator) {
            await navigator.wakeLock.request('screen')
        }
    } catch {
        // Refused (low battery, no gesture): the pass still runs for as long as the screen stays on.
    }
}

export async function runDevicePass(env: PassEnv): Promise<void> {
    const { query } = env
    const probesOnly = query.get('pass') === 'probes'
    const warmS = numberParam(query, 'warm', 3)
    const measureS = numberParam(query, 'measure', 10)
    const soakS = probesOnly ? 0 : numberParam(query, 'soak', 300)
    const only = query.get('only') ?? ''
    const soakId = CATALOG.find((meta) => meta.id.includes(query.get('soakx') ?? 'the-conveyor'))
    const needs = query.get('needs')
    const pendingOnly = query.get('pending') === '1'
    const waiting = (id: string): boolean => !pendingOnly || CUTAWAY_PENDING.exhibits.includes(id)
    const exhibits = probesOnly
        ? []
        : CATALOG.filter(
              (meta) =>
                  meta.id in REGISTRY &&
                  matchesOnly(meta.id, only) &&
                  waiting(meta.id) &&
                  (needs === null || meta.needs === needs),
          )
    const tracedStates =
        probesOnly || needs === 'full'
            ? []
            : TRACED_STATES.filter((s) => s.id in REGISTRY && matchesOnly(s.id, only) && waiting(s.id))
    const computeStates = [
        ...(probesOnly || pendingOnly || env.gfx.tier !== 'full'
            ? []
            : COMPUTE_STATES.filter((s) => matchesOnly(s.id, only))),
        ...tracedStates,
    ]
    // The guided steps belong to the pending spikes, so a pass of everything is still one tap and no questions.
    const guidedSteps =
        pendingOnly && query.get('guide') !== '0'
            ? GUIDED_STEPS.filter((step) => CUTAWAY_PENDING.spikes.includes(step.spike) && step.id in REGISTRY)
            : []
    const measured = exhibits.length + computeStates.length
    const totalS = measured * (warmS + measureS + 1.5) + soakS + 5
    const probe: PassProbe = { done: false, report: null, markdown: '' }
    globalThis.cutawayPass = probe

    const previous = loadStored()
    const guess = query.get('device') ?? guessLabel(navigator.userAgent)
    const gate: { start: ((name: string) => void) | null } = { start: null }
    const started = new Promise<string>((resolve) => {
        gate.start = resolve
    })
    const screen = createPassScreen(env.root, {
        title: 'Measure this device',
        intro: [
            ...(guidedSteps.length === 0
                ? []
                : [
                      `First, ${guidedSteps.length} short things to try by hand ` +
                          `(${guidedSteps.map((step) => step.spike).join(', ')}), a minute each, ` +
                          'with a yes or no after.',
                  ]),
            `${guidedSteps.length === 0 ? 'Tap Start, then' : 'Then'} put the device down. It runs ${measured} ` +
                `exhibits one after another and takes about ${Math.ceil(totalS / 60)} minutes.`,
            'Keep this tab in front. The screen is asked to stay on. At the end, one button copies the results.',
        ],
        label: guess,
        onStart: (name) => gate.start?.(name),
        ...(previous === null
            ? {}
            : {
                  previous: {
                      caption: `Show the last run (${previous.date}, ${previous.exhibits.length} exhibits)`,
                      onShow: () => screen.showSummary(summarize(previous, true)),
                  },
              }),
    })
    if (query.get('auto') === '1') {
        gate.start?.(guess)
    }
    const label = await started
    await holdScreen()

    screen.setStatus('Reading the device', 0)
    const facts = await readFacts(env, label)
    const probes = [...env.probes]
    const rays = async (when: string): Promise<void> => {
        if (env.rayRate !== null) {
            screen.setStatus(`A million rays, ${when === 'soak' ? 'after the soak' : when}`, when === 'soak' ? 1 : 0.5)
            probes.push(await env.rayRate.measure(env.gfx.renderer, env.gfx.gpuTiming, when))
        }
    }

    const runs: PassExhibit[] = []
    const guided: PassGuided[] = []
    let soak: PassSoak | null = null
    // new Date() labels the report; nothing is scheduled from it.
    const date = new Date().toISOString().slice(0, 10)
    const current = (): PassReport => ({ facts, date, warmS, measureS, probes, exhibits: runs, soak, guided })
    for (const [index, step] of guidedSteps.entries()) {
        const meta = CATALOG.find((item) => item.id === step.id)
        if (meta === undefined) {
            continue
        }
        // oxlint-disable-next-line no-await-in-loop -- one step at a time, with a person in the loop
        guided.push(await runGuided(env, screen, step, meta, `${index + 1} of ${guidedSteps.length}`))
        store(current())
    }
    if (guidedSteps.length > 0) {
        await screen.ask({
            tag: 'Device pass',
            title: 'That is everything by hand',
            text: 'Tap Go, then put the device down with this tab in front.',
            choices: ['Go'],
        })
    }
    for (const [index, meta] of exhibits.entries()) {
        const doneS = index * (warmS + measureS + 1.5)
        // oxlint-disable-next-line no-await-in-loop -- one exhibit at a time is the point
        const run = await measureExhibit(env, meta, warmS, measureS, (phase, s) => {
            const text = `${index + 1} of ${exhibits.length} · ${meta.number} ${meta.title} · ${phase}`
            screen.setStatus(text, (doneS + s) / totalS)
        })
        runs.push(run)
        store(current())
    }
    for (const [index, state] of computeStates.entries()) {
        const meta = CATALOG.find((m) => m.id === state.id)
        if (meta === undefined) {
            continue
        }
        const doneS = (exhibits.length + index) * (warmS + measureS + 1.5)
        // oxlint-disable-next-line no-await-in-loop -- one at a time, as above
        const run = await measureExhibit(
            env,
            meta,
            warmS,
            measureS,
            (phase, s) => {
                const text = `${exhibits.length + index + 1} of ${measured} · ${meta.number} ${state.shot} · ${phase}`
                screen.setStatus(text, (doneS + s) / totalS)
            },
            state.shot,
        )
        runs.push(run)
        store(current())
    }
    // Spike SR2 again, now that the exhibits have warmed the device, and once more after the soak: a tracer runs
    // the GPU flat out, and what heat does to its rate is the question.
    if (measured > 0) {
        await rays('warm')
    }
    if (soakS > 0 && soakId !== undefined) {
        const doneS = measured * (warmS + measureS + 1.5)
        soak = await soakExhibit(env, soakId, soakS, (s) => {
            const left = Math.ceil((soakS - s) / 60)
            screen.setStatus(`Soak · ${soakId.number} ${soakId.title} · about ${left} min left`, (doneS + s) / totalS)
        })
    }
    if (soak !== null) {
        await rays('soak')
    }
    env.rayRate?.dispose()
    const report = current()
    store(report)
    probe.report = report
    probe.markdown = passMarkdown(report)
    probe.done = true
    if (env.bridge) {
        sendToBridge('pass', report)
    }
    screen.showSummary(summarize(report, false))
}
