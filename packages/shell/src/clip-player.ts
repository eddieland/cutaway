import { el } from './dom.ts'

/**
 * Plays the gallery's clips. Each clip is a short muted film over a still that is already there; the film is only
 * fetched when it is about to play.
 *
 * - With a mouse, a clip plays while the pointer or keyboard focus is on its card.
 * - On a touch screen, the one clip nearest the middle of the screen plays, once most of it is in view. Never more
 *   than one at a time, so scrolling a phone through the gallery does not start thirty downloads.
 * - Nothing plays by itself when the viewer asks for reduced motion or to save data.
 */
export interface ClipPlayer {
    /** Attach a clip to the element that holds its still. `hoverTarget` is what the pointer must be over. */
    add: (holder: HTMLElement, src: string, hoverTarget: HTMLElement) => void
    /** Pause everything, for when the gallery is hidden behind an exhibit. */
    pauseAll: () => void
    dispose: () => void
}

interface Clip {
    readonly holder: HTMLElement
    readonly src: string
    video: HTMLVideoElement | null
    /** How much of it is on screen, 0 to 1, and how far its middle is from the screen's, in pixels. */
    ratio: number
    offCenterPx: number
}

/** How much of a clip must be on screen before it plays by itself. */
const IN_VIEW = 0.6

function prefers(query: string): boolean {
    return typeof matchMedia === 'function' && matchMedia(query).matches
}

function savingData(): boolean {
    const connection: unknown = Reflect.get(navigator, 'connection')
    return typeof connection === 'object' && connection !== null && Reflect.get(connection, 'saveData') === true
}

export function createClipPlayer(): ClipPlayer {
    const hover = prefers('(hover: hover) and (pointer: fine)')
    const autoplay = !hover && !prefers('(prefers-reduced-motion: reduce)') && !savingData()
    const clips = new Map<Element, Clip>()
    const lifetime = new AbortController()
    let playing: Clip | null = null

    function videoFor(clip: Clip): HTMLVideoElement {
        if (clip.video !== null) {
            return clip.video
        }
        const video = el('video', 'cw-clip')
        video.muted = true
        video.loop = true
        video.playsInline = true
        video.preload = 'none'
        video.setAttribute('aria-hidden', 'true')
        video.addEventListener('playing', () => clip.holder.classList.add('is-playing'))
        // A browser that cannot play the film keeps the still.
        video.addEventListener('error', () => {
            clip.holder.classList.remove('is-playing')
            video.remove()
        })
        video.src = clip.src
        clip.holder.append(video)
        clip.video = video
        return video
    }

    function play(clip: Clip): void {
        if (playing === clip) {
            return
        }
        stop()
        playing = clip
        const video = videoFor(clip)
        video.currentTime = 0
        // A refused play (a browser's own autoplay rule) just leaves the still.
        void video.play().catch(() => {
            clip.holder.classList.remove('is-playing')
        })
    }

    function stop(): void {
        if (playing === null) {
            return
        }
        playing.video?.pause()
        playing.holder.classList.remove('is-playing')
        playing = null
    }

    /** The touch screen's rule: the clip nearest the middle, of those mostly in view. */
    function pickInView(): void {
        let best: Clip | null = null
        for (const clip of clips.values()) {
            if (clip.ratio >= IN_VIEW && (best === null || clip.offCenterPx < best.offCenterPx)) {
                best = clip
            }
        }
        if (best === null) {
            stop()
        } else {
            play(best)
        }
    }

    const observer = autoplay
        ? new IntersectionObserver(
              (entries) => {
                  for (const entry of entries) {
                      const clip = clips.get(entry.target)
                      if (clip === undefined) {
                          continue
                      }
                      clip.ratio = entry.isIntersecting ? entry.intersectionRatio : 0
                      const box = entry.boundingClientRect
                      clip.offCenterPx = Math.abs(box.top + box.height / 2 - innerHeight / 2)
                  }
                  pickInView()
              },
              { threshold: [0, 0.3, IN_VIEW, 0.8, 1] },
          )
        : null

    // Crossing a threshold is not the only change that matters: as the page scrolls, a different clip in view
    // becomes the one nearest the middle. Measured at most once a frame, and only for clips mostly in view.
    let measureQueued = false
    if (autoplay) {
        addEventListener(
            'scroll',
            () => {
                if (measureQueued) {
                    return
                }
                measureQueued = true
                requestAnimationFrame(() => {
                    measureQueued = false
                    for (const clip of clips.values()) {
                        if (clip.ratio >= IN_VIEW) {
                            const box = clip.holder.getBoundingClientRect()
                            clip.offCenterPx = Math.abs(box.top + box.height / 2 - innerHeight / 2)
                        }
                    }
                    pickInView()
                })
            },
            { passive: true, signal: lifetime.signal },
        )
    }

    return {
        add(holder, src, hoverTarget) {
            const clip: Clip = { holder, src, video: null, ratio: 0, offCenterPx: Infinity }
            clips.set(holder, clip)
            if (hover) {
                const { signal } = lifetime
                hoverTarget.addEventListener('pointerenter', () => play(clip), { signal })
                hoverTarget.addEventListener('focusin', () => play(clip), { signal })
                const leave = (): void => {
                    if (playing === clip) {
                        stop()
                    }
                }
                hoverTarget.addEventListener('pointerleave', leave, { signal })
                hoverTarget.addEventListener('focusout', leave, { signal })
            }
            observer?.observe(holder)
        },
        pauseAll: stop,
        dispose() {
            stop()
            observer?.disconnect()
            lifetime.abort()
            for (const clip of clips.values()) {
                clip.video?.removeAttribute('src')
                clip.video?.load()
                clip.video?.remove()
            }
            clips.clear()
        },
    }
}
