import { beatSec } from '../clock.ts'
import { defaults, rank } from './mix.ts'
import type { Note } from './mix.ts'
import { places, PlaceScore } from './place.ts'
import type { Place } from './place.ts'
import type { Message, Strike } from './processor.ts'
// oxlint-disable-next-line import/default -- Vite's worker URL loader exports the compiled module address.
import url from './processor.ts?worker&url'
import { instrument, signal } from './voices.ts'
import type { Cue } from './voices.ts'

const key = 'brasswake.sound'
export function settings() {
    const levels = { ...defaults, captions: false }
    try {
        const parts = localStorage.getItem(key)?.split(',')
        if (parts) {
            levels.effects = Math.max(0, Math.min(1, Number(parts[0]) || 0))
            levels.music = Math.max(0, Math.min(1, Number(parts[1]) || 0))
            levels.captions = parts[2] === 'yes'
        }
    } catch {
        // Private windows can refuse storage. This visit still has controls.
    }
    return levels
}
export function describe(events: Note[]) {
    return events
        .filter((n) => n.id !== 'pulse' && n.id !== 'seat' && n.lane !== 'crowd')
        .toSorted((a, b) => rank[b.lane] - rank[a.lane])
        .map((n) => n.caption ?? instrument(n.id).label)
        .join('  /  ')
}

export class Output {
    levels = settings()
    muted = false
    awake = false
    failed = false
    private audio: AudioContext | undefined
    private port: MessagePort | undefined
    private sent = new Set<Cue>()
    private pending: Message[] = []
    private score = new PlaceScore()
    private caption: HTMLElement | undefined
    private timer: ReturnType<typeof setTimeout> | undefined
    private captionTime: number | undefined
    private captionUntil = Infinity
    private previous: Place | undefined
    private priority = 0
    private last = -1

    get silentClock() {
        return !this.audio
    }
    get now() {
        return this.audio?.currentTime ?? 0
    }

    private post(message: Message) {
        if (this.port) {
            this.port.postMessage(message, [])
        } else if (this.audio && !this.failed) {
            this.pending.push(message)
        }
    }
    private async connect(audio: AudioContext) {
        await audio.audioWorklet.addModule(url)
        const node = new AudioWorkletNode(audio, 'bellwick', {
            numberOfInputs: 0,
            numberOfOutputs: 1,
            outputChannelCount: [1],
        })
        node.connect(audio.destination)
        this.port = node.port
        for (const item of this.pending) {
            this.post(item)
        }
        this.pending.length = 0
    }
    private unavailable() {
        this.failed = true
        this.pending.length = 0
        this.show('Audio unavailable · captions on', 6)
    }
    wake = () => {
        this.awake = true
        if (this.muted || this.failed || (!this.levels.music && !this.levels.effects)) {
            return
        }
        try {
            if (!this.audio) {
                this.audio = new AudioContext({ latencyHint: 'interactive' })
                void this.connect(this.audio).catch(() => this.unavailable())
                this.post({ levels: this.levels })
            }
            if (this.audio.state === 'suspended') {
                void this.audio.resume().catch(() => this.unavailable())
            }
        } catch {
            this.unavailable()
        }
    }
    save() {
        const { music, effects, captions } = this.levels
        try {
            localStorage.setItem(key, [effects, music, captions ? 'yes' : 'no'].join(','))
        } catch {
            // Keep using the in-memory levels.
        }
        this.post({ levels: this.levels })
    }
    silence() {
        this.post('clear')
    }
    clear() {
        this.silence()
        this.hideCaption()
    }
    private hideCaption() {
        clearTimeout(this.timer)
        this.captionUntil = Infinity
        this.priority = 0
        if (this.caption) this.caption.hidden = true
    }
    // Bellwick advances captions before issuing this frame's cues. Standalone
    // sound and combat pages still use a timer when they have no frame clock.
    updateCaptions(t: number) {
        this.captionTime = t
        if (t >= this.captionUntil) this.hideCaption()
    }
    toggle = () => {
        this.muted = !this.muted
        this.clear()
        this.wake()
        return this.muted
    }
    private show(line: string, priority: number) {
        if (!line || (priority < 3 && this.priority > priority)) {
            return
        }
        if (!this.caption) {
            const caption = document.createElement('div')
            caption.setAttribute('role', 'status')
            caption.id = 'brass-caption'
            caption.style.cssText =
                'position:fixed;z-index:100;top:30%;left:50%;transform:translateX(-50%);' +
                'pointer-events:none;padding:5px 10px;background:#101d24eb;color:#fff5d6;width:max-content;' +
                'max-width:85vw;font:600 14px/1.4 system-ui;text-align:center;border-radius:4px'
            this.caption = caption
            document.body.append(caption)
        }
        this.priority = priority
        this.caption.hidden = false
        this.caption.textContent = line
        clearTimeout(this.timer)
        const duration = priority >= 3 ? 610 : 1350
        if (this.captionTime === undefined) {
            this.timer = setTimeout(() => this.hideCaption(), duration)
        } else {
            this.captionUntil = this.captionTime + duration / 1000
        }
    }
    send(events: Note[], lead = 0, caption = true) {
        if (!this.awake || events.length === 0) {
            return
        }
        const at = this.now + lead
        const strikes: Strike[] = []
        let priority = 0
        for (const n of events) {
            priority = Math.max(priority, rank[n.lane])
            if (!this.muted && this.audio && !this.failed) {
                const pcm = this.sent.has(n.id) ? undefined : signal(n.id)
                this.sent.add(n.id)
                strikes.push({ note: n, pcm })
            }
        }
        if (strikes.length > 0) {
            this.post({ at, strikes })
        }
        if (caption && this.captioned()) {
            this.show(describe(events), priority)
        }
    }
    private captioned() {
        return this.levels.captions || this.muted || this.failed || !this.levels.effects
    }
    // During combat the resolver owns the next downbeat. Keep the place's phrase index and every ringing tail.
    battle(events: Note[]) {
        if (!this.awake) {
            return
        }
        if (this.previous) {
            events.push(...this.score.beat(this.previous, true))
        }
        this.send(events, 0, false)
        if (this.captioned()) {
            this.show(describe(events.filter((n) => n.lane !== 'music')), 5)
        }
    }
    environment(place: Place, t: number, fighting = false, hour = -1, traffic = false) {
        const tick = Math.floor(t / beatSec)
        if (!this.awake || fighting || this.last === tick) {
            return
        }
        this.last = tick
        const events = this.score.beat(place, false, hour, traffic)
        this.send(events, 0, this.previous === place)
        if (this.previous !== place && this.captioned()) {
            this.show(places[place], 2)
        }
        this.previous = place
    }
}
