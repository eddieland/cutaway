import { CALLS } from '../audio/ambience.ts'
import type { CallId, Scene, Season, Weather } from '../audio/ambience.ts'
import { Desk, createAudio } from '../audio/audio.ts'
import { CROWDS } from '../audio/crowd.ts'
import type { CrowdId } from '../audio/crowd.ts'
import { RATE } from '../audio/dsp.ts'
import { EFFECTS, GROUNDS, TEXTURES } from '../audio/effects.ts'
import type { EffectId } from '../audio/effects.ts'
import { TOP_HZ, measure } from '../audio/measure.ts'
import type { Measures, Picture } from '../audio/measure.ts'
import { MOODS } from '../audio/music.ts'
import type { Mood } from '../audio/music.ts'
import { VOICE_KINDS, renderVoice } from '../audio/voice.ts'
import type { VoiceKind } from '../creature/types.ts'
import { looksFromWord } from '../looks/words.ts'

// A page of buttons that play everything: lab.html?view=sounds&word=marmalade
// tools/listen.ts opens the same page, and calls `globalThis.listen` to have sounds rendered and measured.

const EFFECT_IDS = Object.keys(EFFECTS) as EffectId[]
const CALL_IDS = Object.keys(CALLS) as CallId[]
const SEASONS: readonly Season[] = ['spring', 'summer', 'autumn', 'winter']
const WEATHERS: readonly Weather[] = ['clear', 'cloud', 'fog', 'wind', 'rain', 'storm', 'snow']

/**
 * Lays one sound out on a desk, by name, and says how many seconds to render. The names:
 * voice:<word>:<kind>[:age[:feeling[:take]]], babble:<word>:<text>, effect:<id>[:ground, texture, or weight], crowd:<id>, rumble,
 * call:<id>, scene:<season>:<weather>:<hour>[:ring], mood:<mood>[:seconds], day (a bit of everything, together), crush (far too much, at once).
 */
function lay(desk: Desk, name: string): number {
    const [what = '', a = '', b = '', c = '', d = '', e = '0'] = name.split(':')
    switch (what) {
        case 'voice': {
            const feeling = d ? { [d]: 1 } : {}
            const age = c ? Number(c) : 0.6
            const data = renderVoice(
                looksFromWord(a).voice,
                b as VoiceKind,
                { age, strength: 0.75, feeling },
                Number(e),
            )
            desk.engine.play(desk.engine.mono(data), { to: 'voice' })
            return data.length / RATE + 0.5
        }
        case 'babble': {
            return desk.babble(looksFromWord(a).voice, b, {}) + 0.5
        }
        case 'effect': {
            const ground = GROUNDS.find((g) => g === b)
            const texture = TEXTURES.find((t) => t === b)
            const weight = Number(b || 'x')
            return (
                desk.play(a as EffectId, {
                    ...(ground ? { ground } : {}),
                    ...(texture ? { texture } : {}),
                    ...(Number.isNaN(weight) ? {} : { weight }),
                }) + 0.5
            )
        }
        case 'crowd': {
            return desk.crowd(a as CrowdId, {}) + 0.6
        }
        case 'rumble': {
            for (let i = 0; i <= 40; i++) {
                desk.engine.offsetS = i * 0.1
                desk.rumble(i / 40)
            }
            desk.rumble(0)
            return 4.8
        }
        case 'call': {
            for (let take = 0; take < CALLS[a as CallId].takes; take++) {
                const { ambience } = desk
                desk.engine.offsetS = ambience.call(a as CallId, take, desk.engine.offsetS)
            }
            return desk.engine.offsetS + 0.5
        }
        case 'scene': {
            const place = d ? 'ring' : 'hollow'
            desk.ambience.setScene({ season: a as Season, weather: b as Weather, hour: Number(c), place })
            desk.ambience.tick(40)
            return 40
        }
        case 'mood': {
            const length = Number(b || 40)
            desk.music.setMotif(looksFromWord('marmalade').voice.motif)
            desk.music.setMood(a as Mood)
            desk.music.tick(length)
            return length
        }
        case 'crush': {
            const { voice } = looksFromWord('thunder')
            desk.music.setMood('bout-tense')
            desk.music.tick(5)
            desk.engine.offsetS = 1
            for (let i = 0; i < 4; i++) {
                desk.play('hit', { weight: 1 })
                desk.crowd('cheer', { strength: 1 })
            }
            desk.speak(voice, 'roar', { strength: 1 })
            desk.play('fanfare', {})
            desk.play('burst', {})
            return 5
        }
        case 'day': {
            day(desk)
            return 40
        }
        default: {
            throw new Error(`No sound is called ${name}`)
        }
    }
}

/** An ordinary forty seconds at the ranch, for levels and for the node count. */
function day(desk: Desk): void {
    const { voice } = looksFromWord('marmalade')
    const other = looksFromWord('thunder').voice
    desk.ambience.setScene({ season: 'spring', weather: 'cloud', hour: 8, place: 'hollow' })
    desk.ambience.tick(40)
    desk.music.setMotif(voice.motif)
    desk.music.setMood('morning')
    desk.music.tick(40)
    for (const [at, does] of [
        [1, () => desk.speak(voice, 'hello', {})],
        [8, () => desk.speak(voice, 'ask', { pan: -0.3 })],
        [11, () => desk.play('munch', { texture: 'leafy' })],
        [11.1, () => desk.speak(voice, 'munch', {})],
        [15, () => desk.speak(voice, 'happy', {})],
        [20, () => desk.speak(other, 'grumble', { far: 0.4, pan: 0.6 })],
        [24, () => desk.play('page', {})],
        [27, () => desk.play('reward', {})],
        [32, () => desk.speak(voice, 'sigh', {})],
    ] as const) {
        desk.engine.offsetS = at
        does()
    }
    for (let i = 0; i < 24; i++) {
        desk.engine.offsetS = 3 + i * 0.36
        desk.play('step', { weight: 0.6 })
    }
    desk.engine.offsetS = 0
}

interface Heard {
    measures: Measures
    /** Most nodes at once, without the mixer's own. */
    nodes: number
    /** Sixteen-bit stereo, base64. */
    pcm: string
    rate: number
}

async function render(name: string): Promise<{ heard: Heard; picture: Picture }> {
    const rate = 48_000
    // The length is only known once it is laid out, so it is laid out twice.
    const length = lay(new Desk(new OfflineAudioContext(2, 1, rate)), name)
    const ctx = new OfflineAudioContext(2, Math.ceil(length * rate), rate)
    const desk = new Desk(ctx)
    desk.engine.log = []
    lay(desk, name)
    const events = desk.engine.log.flatMap((e) => [
        { at: e.start, n: e.nodes },
        { at: Math.min(length, e.end), n: -e.nodes },
    ])
    let now = 0
    let nodes = 0
    for (const { n } of events.toSorted((a, b) => a.at - b.at || a.n - b.n)) {
        now += n
        nodes = Math.max(nodes, now)
    }
    const buffer = await ctx.startRendering()
    const left = buffer.getChannelData(0)
    const right = buffer.getChannelData(1)
    const { m, picture } = measure(left, right, rate)
    return { heard: { measures: m, nodes, pcm: pcm(left, right), rate }, picture }
}

function pcm(left: Float32Array, right: Float32Array): string {
    const data = new Int16Array(left.length * 2)
    for (let i = 0; i < left.length; i++) {
        data[i * 2] = Math.max(-1, Math.min(1, left[i])) * 32_767
        data[i * 2 + 1] = Math.max(-1, Math.min(1, right[i])) * 32_767
    }
    const bytes = new Uint8Array(data.buffer)
    let text = ''
    for (let i = 0; i < bytes.length; i += 8192) {
        text += String.fromCodePoint(...bytes.subarray(i, i + 8192))
    }
    return btoa(text)
}

/** Spectrograms in a grid, 0 to 12 kHz on a square-root scale, with the pitch track over them. */
function sheet(canvas: HTMLCanvasElement, sounds: readonly { name: string; picture: Picture }[], across: number): void {
    const width = 1500
    const cellW = Math.floor(width / across)
    const cellH = across > 2 ? 190 : 230
    canvas.width = width
    canvas.height = Math.ceil(sounds.length / across) * cellH
    canvas.style.width = `${canvas.width}px`
    canvas.style.height = `${canvas.height}px`
    const g = canvas.getContext('2d')
    if (!g) {
        return
    }
    g.fillStyle = '#181420'
    g.fillRect(0, 0, canvas.width, canvas.height)
    g.font = '13px sans-serif'
    const h = cellH - 24
    const yOf = (hz: number): number => h * (1 - Math.sqrt(hz / TOP_HZ))
    for (const [n, { name, picture }] of sounds.entries()) {
        const x0 = (n % across) * cellW
        const y0 = Math.floor(n / across) * cellH + 20
        const w = cellW - 8
        const image = g.createImageData(w, h)
        for (let y = 0; y < h; y++) {
            const row = Math.min(picture.rows - 1, Math.floor((1 - y / h) ** 2 * picture.rows))
            for (let x = 0; x < w; x++) {
                const column = Math.min(picture.columns - 1, Math.floor((x / w) * picture.columns))
                const v = Math.max(0, Math.min(1, (picture.db[column * picture.rows + row] + 95) / 72))
                const at = (y * w + x) * 4
                image.data[at] = 255 * Math.min(1, v * 1.7)
                image.data[at + 1] = 255 * Math.max(0, v * 1.8 - 0.55)
                image.data[at + 2] = 255 * (v < 0.5 ? 0.1 + v * 0.8 : 1.1 - v * 0.9)
                image.data[at + 3] = 255
            }
        }
        g.putImageData(image, x0, y0)
        g.fillStyle = '#5ff'
        for (let x = 0; x < w; x += 2) {
            const hz = picture.pitch[Math.min(picture.columns - 1, Math.floor((x / w) * picture.columns))]
            if (hz > 0) {
                g.fillRect(x0 + x, y0 + yOf(hz), 2, 2)
            }
        }
        g.fillStyle = '#fff'
        g.fillText(`${name}  ${(picture.columns / 100).toFixed(1)} s`, x0 + 4, y0 - 6)
        g.fillStyle = '#ffffff66'
        for (const hz of [250, 1000, 4000]) {
            g.fillRect(x0, y0 + yOf(hz), 6, 1)
        }
    }
}

const NAMES: Record<string, (word: string) => string[]> = {
    voices: (word) => VOICE_KINDS.map((kind) => `voice:${word}:${kind}`),
    ages: (word) =>
        ['0', '0.35', '0.6', '1'].flatMap((age) => ['hello', 'happy', 'roar'].map((k) => `voice:${word}:${k}:${age}`)),
    effects: () => [
        ...EFFECT_IDS.flatMap((id) =>
            id === 'step'
                ? GROUNDS.map((g) => `effect:step:${g}`)
                : id === 'munch'
                  ? TEXTURES.map((t) => `effect:munch:${t}`)
                  : [`effect:${id}`],
        ),
        'rumble',
    ],
    crowd: () => CROWDS.map((id) => `crowd:${id}`),
    calls: () => CALL_IDS.map((id) => `call:${id}`),
    scenes: () => [
        'scene:spring:clear:7',
        'scene:summer:clear:13',
        'scene:summer:clear:23',
        'scene:autumn:wind:15',
        'scene:winter:snow:12',
        'scene:spring:rain:10',
        'scene:summer:storm:18',
        'scene:summer:clear:14:ring',
    ],
    music: () => MOODS.filter((m) => m !== 'off').map((m) => `mood:${m}`),
}

declare global {
    var listen: ((names: string[], across: number) => Promise<Heard[]>) | undefined
    var listenNames: ((group: string, word: string) => string[]) | undefined
}

export function run(params: URLSearchParams, canvas: HTMLCanvasElement): void {
    globalThis.listenNames = (group, word) => NAMES[group]?.(word) ?? [group]
    globalThis.listen = async (names, across) => {
        const sounds = await Promise.all(names.map(async (name) => ({ name, ...(await render(name)) })))
        sheet(canvas, sounds, across)
        return sounds.map((s) => s.heard)
    }
    if (!params.has('still')) {
        buttons(params.get('word') ?? 'marmalade', canvas)
    }
}

function buttons(first: string, canvas: HTMLCanvasElement): void {
    canvas.hidden = true
    canvas.style.display = 'none'
    document.documentElement.style.overflow = 'auto'
    document.body.style.cssText = 'overflow:auto;height:auto;font:16px sans-serif;background:#f6ead2;color:#3a2438'
    const audio = createAudio()
    const page = document.createElement('main')
    page.style.cssText = 'padding:16px;max-width:900px;margin:auto'
    document.body.append(page)

    const say = { word: first, age: 0.6 }
    const scene: Scene = { hour: 9, season: 'spring', weather: 'clear', place: 'hollow' }

    const section = (title: string): HTMLElement => {
        const heading = document.createElement('h3')
        heading.textContent = title
        const row = document.createElement('div')
        row.style.cssText = 'display:flex;flex-wrap:wrap;gap:8px;align-items:center'
        page.append(heading, row)
        return row
    }
    const button = (row: HTMLElement, label: string, does: () => unknown): void => {
        const b = document.createElement('button')
        b.textContent = label
        b.style.cssText = 'min-height:44px;padding:0 14px;font:inherit;border-radius:12px;border:2px solid #7a4a32'
        b.addEventListener('click', () => {
            audio.unlock()
            does()
        })
        row.append(b)
    }
    const who = section('Voice')
    const word = document.createElement('input')
    word.value = first
    word.style.cssText = 'font:inherit;height:40px'
    word.addEventListener('input', () => {
        say.word = word.value
    })
    who.append(word)
    slider(who, 'age', 1, 0.6, (x) => {
        say.age = x
    })
    const voice = (): ReturnType<typeof looksFromWord>['voice'] => looksFromWord(say.word).voice
    for (const kind of VOICE_KINDS) {
        button(who, kind, () => audio.speak(voice(), kind, { age: say.age }))
    }
    button(who, 'babble', () => audio.babble(voice(), 'Is there any more of the red one?', { age: say.age }))
    for (const feeling of ['joy', 'fear', 'anger', 'sad', 'tired']) {
        button(who, `hello, ${feeling}`, () =>
            audio.speak(voice(), 'hello', { age: say.age, feeling: { [feeling]: 1 } }),
        )
    }

    const effects = section('Effects')
    for (const id of EFFECT_IDS) {
        if (id === 'step') {
            for (const ground of GROUNDS) {
                button(effects, `step, ${ground}`, () => audio.play('step', { ground, weight: 0.6 }))
            }
        } else if (id === 'munch') {
            for (const texture of TEXTURES) {
                button(effects, `munch, ${texture}`, () => audio.play('munch', { texture }))
            }
        } else {
            button(effects, id, () => audio.play(id))
        }
    }
    for (const id of CROWDS) {
        button(effects, `crowd: ${id}`, () => audio.crowd(id))
    }
    slider(effects, 'jar', 1, 0, (x) => audio.rumble(x))

    const place = section('Place')
    const change = (part: Partial<Scene>): void => {
        Object.assign(scene, part)
        audio.setScene(scene)
    }
    slider(place, 'hour', 24, scene.hour, (hour) => change({ hour }))
    for (const season of SEASONS) {
        button(place, season, () => change({ season }))
    }
    for (const weather of WEATHERS) {
        button(place, weather, () => change({ weather }))
    }
    button(place, 'hollow', () => change({ place: 'hollow' }))
    button(place, 'ring', () => change({ place: 'ring' }))

    const music = section('Music')
    for (const mood of MOODS) {
        button(music, mood, () => {
            audio.setMotif(voice().motif)
            audio.setMood(mood)
        })
    }

    const mix = section('Mix')
    for (const kind of ['all', 'voice', 'music', 'ambience', 'effects'] as const) {
        slider(mix, kind, 1, 1, (x) => audio.setVolume(kind, x))
    }
    button(mix, 'mute', () => {
        audio.muted = !audio.muted
    })
    const count = document.createElement('span')
    mix.append(count)
    setInterval(() => {
        count.textContent = `${audio.liveNodes()} nodes`
    }, 300)
}

function slider(row: HTMLElement, label: string, max: number, value: number, set: (x: number) => void): void {
    const box = document.createElement('label')
    const input = document.createElement('input')
    Object.assign(input, { type: 'range', min: '0', max: String(max), step: 'any', value: String(value) })
    input.addEventListener('input', () => set(Number(input.value)))
    box.append(label, input)
    row.append(box)
}
