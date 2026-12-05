import '@cutaway/shell/style.css'
import type { CapabilityTier, ProbeResult } from '@cutaway/core'
import { RayRateProbe, createGfx, loadArtKit, runGpuProbes, runWalkProbes, warmArtKit } from '@cutaway/gfx'
import type { ArtKit, Gfx } from '@cutaway/gfx'
import { CATALOG, WINGS, currentId, mountExhibit } from '@cutaway/kit'
import type { MountedExhibit } from '@cutaway/kit'
import {
    copyText,
    createArticle,
    createCapabilityCard,
    createGallery,
    createPageMeta,
    createRepoLink,
    el,
    installDeviceBridge,
    report,
} from '@cutaway/shell'
import type { GalleryCard, GalleryWing } from '@cutaway/shell'

import { ABOUT, MADE, WING_INTROS } from './landing.ts'
import type { PassEnv } from './pass.ts'
import { pieceLoader } from './pieces.ts'
import { HERO_WORDS, REGISTRY, heroFor } from './registry.ts'

/** Query parameters that belong to the app, not to an exhibit. */
const ROUTE_PARAMS = ['x', 'gl', 'tier', 'offscreen', 'hero', 'clip', 'read']
const REPO_URL = 'https://github.com/eddieland/cutaway'

if (import.meta.env.DEV) {
    installDeviceBridge()
}

const app = document.querySelector<HTMLElement>('#app') ?? document.body
const canvas = el('canvas', 'cw-canvas')
const exhibitFrame = el('div', 'cw-exhibit')
const exhibitCanvasSlot = el('div', 'cw-exhibit-canvas')
exhibitFrame.append(exhibitCanvasSlot)
exhibitFrame.hidden = true
// The canvas stays out of sight until the scene mounted on it has drawn: between scenes it holds the last one's
// frame, stretched to its new box.
canvas.classList.add('is-arriving')
// Leaving the gallery collapses the page, so the browser cannot put the scroll back by itself. route() does.
history.scrollRestoration = 'manual'

const cards: GalleryCard[] = CATALOG.map((meta) => ({
    id: meta.id,
    number: meta.number,
    title: meta.title,
    teaches: meta.teaches,
    needs: meta.needs,
    note: meta.note,
    live: meta.id in REGISTRY,
    ...(meta.id in REGISTRY ? { thumb: `./thumbs/${meta.id}.jpg`, clip: `./clips/${meta.id}.mp4` } : {}),
}))

const gallery = createGallery(app, {
    pitch: 'Rendering techniques that show their own insides.',
    sub:
        'A gallery of small WebGPU exhibits. Each one takes a single real-time technique, makes it visible ' +
        'inside the scene, and hands you the switch that turns it off.',
    about: ABOUT,
    wings: WINGS.map((wing) => {
        const intro = WING_INTROS[wing.id]
        const card = cards.find((item) => item.id === intro.exhibit && item.live)
        const entry: GalleryWing = {
            id: wing.id,
            name: wing.name,
            blurb: wing.blurb,
            cards: cards.filter((item) => CATALOG.find((m) => m.id === item.id)?.wing === wing.id),
        }
        if (card !== undefined) {
            Object.assign(entry, { intro: { card, lede: intro.lede, clip: `./clips/wing/${card.id}.mp4` } })
        }
        if (pieceLoader(wing.id) !== undefined) {
            Object.assign(entry, { piece: { title: `${wing.name}, in writing` } })
        }
        return entry
    }),
    made: MADE,
    onOpen: (id) => navigate(id),
    onRead: (wing) => navigate(null, wing),
})
app.append(exhibitFrame)
// Last in the document, so it paints over the gallery's hero and the exhibit's frame alike.
const repoLink = createRepoLink(app, REPO_URL)
const pageMeta = createPageMeta()

let gfx: Gfx | null = null
let artKit: ArtKit | null = null
let tier: CapabilityTier = 'none'
let mounted: MountedExhibit | null = null
let removeCard: (() => void) | null = null
let closeArticle: (() => void) | null = null
let routeToken = 0
/** Where the gallery was scrolled to when it was last left, to come back to. */
let galleryScrollPx = 0
/** Whether the hero is on screen. It only spends battery while it is. */
let heroVisible = true
let passProbes: ProbeResult[] = []
let rayRate: RayRateProbe | null = null
const lifetime = new AbortController()

function navigate(id: string | null, read: string | null = null): void {
    const query = new URLSearchParams(location.search)
    const next = new URLSearchParams()
    // Renderer overrides ride along; an exhibit's own parameters do not.
    for (const key of ['gl', 'tier', 'offscreen']) {
        const value = query.get(key)
        if (value !== null) {
            next.set(key, value)
        }
    }
    if (id !== null) {
        next.set('x', id)
    }
    if (read !== null) {
        next.set('read', read)
    }
    const text = next.toString()
    history.pushState(null, '', text === '' ? location.pathname : `${location.pathname}?${text}`)
    void routeOrReload()
}

const RELOADED_KEY = 'cw-reloaded-for'

/**
 * Route, and if a chunk will not load, load the page afresh once. A tab left open across a deploy still names the
 * old build's hashed files, which are gone; a fresh index.html names the new ones. Without this the gallery is put
 * away and nothing takes its place. Session storage keeps a second failure at the same address from looping.
 */
async function routeOrReload(): Promise<void> {
    try {
        await route()
        sessionStorage.removeItem(RELOADED_KEY)
    } catch (error) {
        if (sessionStorage.getItem(RELOADED_KEY) === location.href) {
            throw error
        }
        sessionStorage.setItem(RELOADED_KEY, location.href)
        location.reload()
    }
}

const sendReport = async (data: unknown): Promise<string> => {
    if (import.meta.env.DEV) {
        report('perf', data)
        return 'Report sent to .lab/device.ndjson'
    }
    return (await copyText(JSON.stringify(data))) ? 'Report copied' : 'Could not copy the report'
}
const copyLink = async (): Promise<string> =>
    (await copyText(location.href)) ? 'Link copied' : 'Copy the address bar instead'

function showCapabilityCard(title: string, needs: 'basic' | 'full'): void {
    removeCard = createCapabilityCard(exhibitFrame, {
        title,
        needs:
            needs === 'full'
                ? 'This exhibit needs WebGPU with compute shaders.'
                : 'This exhibit needs WebGPU, or at least WebGL 2.',
        has:
            tier === 'none'
                ? 'This browser offered neither.'
                : 'This browser offers the basic tier: WebGPU compatibility mode or WebGL 2, with no compute.',
        advice:
            'Try a current Chrome, Edge, Safari or Firefox on a recent phone or laptop. The exhibits marked ' +
            '“Runs almost anywhere” work here.',
        onBack: () => navigate(null),
    })
}

async function reloadOnDeviceLoss(lost: Promise<string>): Promise<void> {
    const reason = await lost
    console.warn('[lab] WebGPU device lost, reloading on WebGL 2:', reason)
    const next = new URLSearchParams(location.search)
    next.set('gl', '1')
    location.replace(`${location.pathname}?${next.toString()}`)
}

/** Show whatever the URL says: an exhibit, or the gallery with its live hero. */
async function route(): Promise<void> {
    const token = ++routeToken
    if (exhibitFrame.hidden !== false && closeArticle === null) {
        galleryScrollPx = window.scrollY
    }
    canvas.classList.add('is-arriving')
    mounted?.dispose()
    mounted = null
    removeCard?.()
    removeCard = null
    closeArticle?.()
    closeArticle = null

    const query = new URLSearchParams(location.search)
    const id = query.get('x')
    const read = id === null ? query.get('read') : null
    const loadPiece = read === null ? undefined : pieceLoader(read)
    if (read !== null && loadPiece !== undefined) {
        await showPiece(token, read, loadPiece)
        return
    }
    const meta = CATALOG.find((item) => item.id === id)
    const loader = id === null ? undefined : REGISTRY[id]
    const inExhibit = meta !== undefined && loader !== undefined
    document.body.classList.toggle('is-exhibit', inExhibit)
    exhibitFrame.hidden = !inExhibit
    // An exhibit's folder is named by its id, so the link can go straight to the code on screen.
    if (inExhibit) {
        repoLink.point(`${REPO_URL}/tree/main/exhibits/${meta.id}`, `Source of ${meta.number} ${meta.title} on GitHub`)
    } else {
        repoLink.point(REPO_URL, 'Source on GitHub')
    }
    pageMeta.set(
        inExhibit
            ? { title: `${meta.number} ${meta.title}`, description: meta.teaches, search: `?x=${meta.id}` }
            : null,
    )
    gallery.setVisible(!inExhibit)
    ;(inExhibit ? exhibitCanvasSlot : gallery.heroSlot).append(canvas)
    if (!inExhibit) {
        // Back where the viewer was: opening a card far down the page and returning does not lose their place.
        window.scrollTo(0, galleryScrollPx)
    }

    const heroLoader = REGISTRY[heroFor(tier, new URLSearchParams(location.search))]
    const load = inExhibit ? loader : heroLoader
    const blocked = tier === 'none' || (meta?.needs === 'full' && tier !== 'full')
    if (inExhibit && blocked) {
        canvas.remove()
        showCapabilityCard(`${meta.number} ${meta.title}`, meta.needs)
        return
    }
    if (gfx === null || artKit === null || load === undefined) {
        return
    }

    const loading = el('div', 'cw-loading', 'Loading')
    if (inExhibit) {
        exhibitFrame.append(loading)
    }
    try {
        const module = await load()
        if (token !== routeToken) {
            return
        }
        const next = await mountExhibit(module, {
            gfx,
            artKit,
            host: inExhibit ? exhibitCanvasSlot : gallery.heroSlot,
            assetsUrl: `${import.meta.env.BASE_URL}baked/`,
            query: location.search.slice(1),
            mode: inExhibit ? 'exhibit' : 'hero',
            keepParams: ROUTE_PARAMS,
            onBack: () => navigate(null),
            sendReport,
            copyLink,
        })
        if (token !== routeToken) {
            next.dispose()
            return
        }
        mounted = next
        if (!inExhibit) {
            next.setRunning(heroVisible)
        }
        // Two frames on: the first is the one that compiles every pipeline.
        requestAnimationFrame(() => {
            requestAnimationFrame(() => {
                if (token === routeToken) {
                    canvas.classList.remove('is-arriving')
                }
            })
        })
    } finally {
        loading.remove()
    }
}

/** A wing's written piece, as a page of its own. The gallery and its hero are put away while it is open. */
async function showPiece(token: number, wing: string, load: () => Promise<string>): Promise<void> {
    document.body.classList.remove('is-exhibit')
    exhibitFrame.hidden = true
    gallery.setVisible(false)
    canvas.remove()
    const markdown = await load()
    if (token !== routeToken) {
        return
    }
    const entry = WINGS.find((item) => item.id === wing)
    pageMeta.set({
        // The piece's own heading, which is its first line.
        title: /^# (.+)$/mu.exec(markdown)?.[1] ?? `${entry?.name ?? wing}, in writing`,
        description: `${entry?.name ?? wing}, in writing. ${entry?.blurb ?? ''}`.trim(),
        search: `?read=${wing}`,
    })
    closeArticle = createArticle(app, {
        markdown,
        wing: entry?.name ?? wing,
        onBack: () => navigate(null),
        onOpen: (id) => navigate(id),
    }).dispose
}

function passEnv(device: Gfx): Omit<PassEnv, 'artKit'> {
    return {
        gfx: device,
        host: exhibitCanvasSlot,
        root: app,
        assetsUrl: `${import.meta.env.BASE_URL}baked/`,
        query: new URLSearchParams(location.search),
        probes: passProbes,
        rayRate,
        bridge: import.meta.env.DEV,
    }
}

/**
 * The Rays track's spikes (ROADMAP, Track R), cold: SR1's three walks on this backend and, where this backend is
 * WebGPU, again on a WebGL 2 renderer made for the purpose, so that one visit answers for both; then SR2's million
 * rays, which the pass times again once the device is warm.
 */
async function rayProbes(device: Gfx): Promise<ProbeResult[]> {
    const results = await runWalkProbes(device.renderer, device.backend)
    if (device.backend === 'webgpu') {
        try {
            const second = await createGfx({ canvas: document.createElement('canvas'), forceWebGL: true })
            results.push(...(await runWalkProbes(second.renderer, second.backend)))
            second.dispose()
        } catch (error) {
            results.push({ id: 'sr1-first-webgl2', name: 'One walk a pixel', status: 'error', detail: String(error) })
        }
    }
    rayRate = new RayRateProbe()
    results.push(await rayRate.measure(device.renderer, device.gpuTiming, 'cold'))
    return results
}

/** A link from before D85 names its exhibit with a number in front. Rewrite it in place, keeping everything else. */
function adoptOldLink(): void {
    const query = new URLSearchParams(location.search)
    let changed = false
    for (const key of ['x', 'hero']) {
        const id = query.get(key)
        if (id !== null && currentId(id) !== id) {
            query.set(key, currentId(id))
            changed = true
        }
    }
    if (changed) {
        history.replaceState(null, '', `${location.pathname}?${query.toString()}`)
    }
}

async function boot(): Promise<void> {
    adoptOldLink()
    const query = new URLSearchParams(location.search)
    // ?tier=none and ?tier=basic let a capable device preview what a lesser one sees.
    const tierOverride = query.get('tier')
    gallery.heroSlot.append(canvas)
    if (tierOverride !== 'none') {
        try {
            gfx = await createGfx({
                canvas,
                forceWebGL: query.get('gl') === '1' || tierOverride === 'basic',
                // For the capture harness on a machine with no GPU: WebGPU, rendered and read back, never presented.
                offscreen: query.get('offscreen') === '1',
            })
            tier = gfx.tier
            // A lost WebGPU device leaves a blank canvas and no error. Start again on WebGL 2,
            // once: with ?gl=1 already set there is no device to lose.
            void reloadOnDeviceLoss(gfx.lost)
            // The pass's probes take seconds now that rays are among them, so the art kit downloads meanwhile.
            const kitUrl = `${import.meta.env.BASE_URL}baked/`
            const earlyKit = query.has('pass') ? loadArtKit(kitUrl, lifetime.signal) : null
            void earlyKit?.catch(() => null)
            if (query.has('pass')) {
                // Before anything is drawn: a machine with no screen to present to loses its WebGPU device at
                // the first frame (D13), and the probes are the part of the pass it can still answer.
                passProbes = await runGpuProbes(gfx.renderer, gfx.tier === 'full')
                passProbes.push(...(await rayProbes(gfx)))
            }
            if (query.get('pass') === 'probes') {
                // Facts and probes only: nothing more is loaded, and nothing is ever drawn to the canvas.
                gallery.setVisible(false)
                const { runDevicePass } = await import('./pass.ts')
                await runDevicePass({ ...passEnv(gfx), artKit: null })
                return
            }
            // The scene's own code downloads while the art kit does, not after it. `route` asks again and is
            // handed the same module, so a failure is left for it to report.
            if (!query.has('pass') && !query.has('read')) {
                void REGISTRY[query.get('x') ?? heroFor(tier, query)]?.().catch(() => null)
            }
            artKit = await (earlyKit ?? loadArtKit(kitUrl, lifetime.signal))
            warmArtKit(gfx.renderer, artKit)
        } catch (error) {
            console.warn('[lab] no usable renderer:', String(error))
            gfx = null
            tier = 'none'
        }
    }
    gallery.setTier(tier)
    const heroId = heroFor(tier, query)
    gallery.setHero(
        cards.find((card) => card.id === heroId),
        HERO_WORDS[heroId] ?? ['This scene has', 'objects;', 'are being drawn.'],
    )
    if (tier === 'none') {
        canvas.remove()
    }
    if (query.has('pass') && gfx !== null && artKit !== null) {
        // The device pass takes the page over: no gallery, no routing (docs/TOOLING.md, "The device pass").
        gallery.setVisible(false)
        document.body.classList.add('is-exhibit')
        exhibitFrame.hidden = false
        exhibitCanvasSlot.append(canvas)
        canvas.classList.remove('is-arriving')
        // Loaded only when asked for: the gallery's first frame does not pay for the pass.
        const { runDevicePass } = await import('./pass.ts')
        await runDevicePass({ ...passEnv(gfx), artKit })
        return
    }
    addEventListener('popstate', () => void routeOrReload())
    await routeOrReload()

    new IntersectionObserver((entries) => {
        heroVisible = entries.some((entry) => entry.isIntersecting)
        if (exhibitFrame.hidden !== false) {
            mounted?.setRunning(heroVisible)
        }
    }).observe(gallery.heroSlot)
    setInterval(() => {
        if (exhibitFrame.hidden === false || mounted === null) {
            return
        }
        const counters = mounted.counters()
        const drawn = counters['headline']
        const total = counters['headlineOf']
        if (drawn !== undefined && total !== undefined) {
            gallery.setHeroStat(drawn, total)
        }
    }, 250)
}

await boot()
