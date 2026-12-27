// The feel every game shares: easing, a spring, screen shake, particles, numbers that float up,
// outlined text, a canvas that fits the stage, and a loop with a fixed step. No DOM beyond the
// canvas it is handed, and nothing random that is not passed in or cosmetic.

import { INK } from './art.ts'

export const FONT = `'Lilita One', system-ui, sans-serif`

export const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v))
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t
/** Move `a` toward `b` at the same pace whatever the frame rate. `rate` around 10 is snappy. */
export const damp = (a: number, b: number, rate: number, dt: number): number => lerp(a, b, 1 - Math.exp(-rate * dt))

/** Easing: each takes 0..1 and gives 0..1 (the back and elastic ones overshoot on the way). */
export const ease = {
  inQuad: (t: number): number => t * t,
  outQuad: (t: number): number => 1 - (1 - t) * (1 - t),
  inOutQuad: (t: number): number => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2),
  inCubic: (t: number): number => t ** 3,
  outCubic: (t: number): number => 1 - (1 - t) ** 3,
  inOutCubic: (t: number): number => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2),
  outBack: (t: number): number => 1 + 2.70158 * (t - 1) ** 3 + 1.70158 * (t - 1) ** 2,
  outElastic: (t: number): number => (t === 0 || t === 1 ? t : 2 ** (-10 * t) * Math.sin(((t * 10 - 0.75) * 2 * Math.PI) / 3) + 1),
  outBounce: (t: number): number => {
    const n = 7.5625
    const d = 2.75
    if (t < 1 / d) return n * t * t
    if (t < 2 / d) return n * (t -= 1.5 / d) * t + 0.75
    if (t < 2.5 / d) return n * (t -= 2.25 / d) * t + 0.9375
    return n * (t -= 2.625 / d) * t + 0.984375
  },
} as const

/** Does the player ask for less motion? Then shake less and skip the confetti. */
export const calm = (): boolean => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches

/** A value on a spring: set `target`, call `update`, read `value`. For squash, pops and wobble. */
export interface Spring {
  value: number
  velocity: number
  target: number
  /** Knock it: add to the velocity. */
  kick(amount: number): void
  update(dt: number): void
}

export function spring(value = 0, stiffness = 220, damping = 16): Spring {
  return {
    value,
    velocity: 0,
    target: value,
    kick(amount) {
      this.velocity += amount
    },
    update(dt) {
      // Small steps keep a stiff spring stable on a slow frame.
      let left = Math.min(dt, 0.1)
      while (left > 0) {
        const h = Math.min(left, 1 / 120)
        this.velocity += (stiffness * (this.target - this.value) - damping * this.velocity) * h
        this.value += this.velocity * h
        left -= h
      }
    },
  }
}

/** Screen shake: `add` trauma (0..1) on a hit, `update` every frame, offset the drawing by x, y. */
export interface Shake {
  x: number
  y: number
  /** Radians, small. */
  angle: number
  add(amount: number): void
  update(dt: number): void
}

export function shake(strength = 14, decay = 2.2): Shake {
  let trauma = 0
  let t = 0
  return {
    x: 0,
    y: 0,
    angle: 0,
    add(amount) {
      trauma = Math.min(1, trauma + amount)
    },
    update(dt) {
      t += dt
      trauma = Math.max(0, trauma - decay * dt)
      const k = trauma * trauma * (calm() ? 0.25 : 1)
      this.x = strength * k * Math.sin(t * 61.7)
      this.y = strength * k * Math.sin(t * 47.3 + 1.3)
      this.angle = 0.03 * k * Math.sin(t * 53.1 + 2.1)
    },
  }
}

export interface Particle {
  x: number
  y: number
  vx: number
  vy: number
  /** Seconds lived, and seconds it gets. */
  age: number
  life: number
  size: number
  color: string
  shape: 'dot' | 'square' | 'star' | 'ring'
  rot: number
  spin: number
  gravity: number
  drag: number
}

export interface Burst {
  count?: number
  colors?: readonly string[]
  /** Pixels a second, and how much that varies (0..1). */
  speed?: number
  /** The middle of the spray in radians (0 is right, -PI/2 is up) and its width. A full circle by default. */
  angle?: number
  spread?: number
  life?: number
  size?: number
  gravity?: number
  drag?: number
  shape?: Particle['shape']
}

export interface Particles {
  readonly count: number
  burst(x: number, y: number, options?: Burst): void
  /** Paper falling from above the top edge, across `width`. The win. */
  confetti(width: number, count?: number): void
  update(dt: number): void
  draw(g: CanvasRenderingContext2D): void
  clear(): void
}

export const PARTY = ['#ffd23f', '#36d96b', '#3aa0ff', '#ff4d5e', '#ff5fc8', '#a05cff', '#ffffff'] as const

/** Cosmetic particles. `random` defaults to Math.random: they never touch the rules. */
export function particles(max = 400, random: () => number = Math.random): Particles {
  const items: Particle[] = []
  const add = (p: Particle) => {
    if (items.length >= max) items.shift()
    items.push(p)
  }
  return {
    get count() {
      return items.length
    },
    burst(x, y, o = {}) {
      const { count = 12, colors = PARTY, speed = 260, angle = 0, spread = Math.PI * 2, life = 0.6, size = 6, gravity = 700, drag = 1.5, shape = 'dot' } = o
      const n = calm() ? Math.ceil(count / 3) : count
      for (let i = 0; i < n; i++) {
        const a = angle + (random() - 0.5) * spread
        const v = speed * (0.4 + random() * 0.6)
        add({
          x,
          y,
          vx: Math.cos(a) * v,
          vy: Math.sin(a) * v,
          age: 0,
          life: life * (0.6 + random() * 0.4),
          size: size * (0.6 + random() * 0.8),
          color: colors[Math.floor(random() * colors.length)] ?? '#fff',
          shape,
          rot: random() * Math.PI * 2,
          spin: (random() - 0.5) * 12,
          gravity,
          drag,
        })
      }
    },
    confetti(width, count = 90) {
      if (calm()) return
      for (let i = 0; i < count; i++) {
        add({
          x: random() * width,
          y: -20 - random() * 200,
          vx: (random() - 0.5) * 120,
          vy: 120 + random() * 220,
          age: 0,
          life: 2.2 + random() * 1.2,
          size: 7 + random() * 6,
          color: PARTY[Math.floor(random() * PARTY.length)] ?? '#fff',
          shape: 'square',
          rot: random() * Math.PI * 2,
          spin: (random() - 0.5) * 14,
          gravity: 160,
          drag: 0.6,
        })
      }
    },
    update(dt) {
      for (let i = items.length - 1; i >= 0; i--) {
        const p = items[i]!
        p.age += dt
        if (p.age >= p.life) {
          items.splice(i, 1)
          continue
        }
        const k = Math.exp(-p.drag * dt)
        p.vx *= k
        p.vy = p.vy * k + p.gravity * dt
        p.x += p.vx * dt
        p.y += p.vy * dt
        p.rot += p.spin * dt
      }
    },
    draw(g) {
      for (const p of items) {
        const t = p.age / p.life
        const s = p.size * (p.shape === 'ring' ? 1 + t * 2 : 1 - t * t * 0.7)
        g.save()
        g.globalAlpha = t < 0.7 ? 1 : (1 - t) / 0.3
        g.translate(p.x, p.y)
        g.rotate(p.rot)
        g.fillStyle = p.color
        if (p.shape === 'square') {
          // Paper turning: its width breathes as it spins.
          g.fillRect(-s / 2, (-s / 2) * Math.abs(Math.cos(p.rot * 1.7)), s, s * Math.abs(Math.cos(p.rot * 1.7)))
        } else if (p.shape === 'ring') {
          g.strokeStyle = p.color
          g.lineWidth = Math.max(1, p.size * 0.35 * (1 - t))
          g.beginPath()
          g.arc(0, 0, s, 0, Math.PI * 2)
          g.stroke()
        } else if (p.shape === 'star') {
          g.beginPath()
          for (let i = 0; i < 10; i++) {
            const r = i % 2 ? s * 0.45 : s
            g.lineTo(Math.cos((i * Math.PI) / 5) * r, Math.sin((i * Math.PI) / 5) * r)
          }
          g.closePath()
          g.fill()
        } else {
          g.beginPath()
          g.arc(0, 0, s / 2, 0, Math.PI * 2)
          g.fill()
        }
        g.restore()
      }
    },
    clear() {
      items.length = 0
    },
  }
}

export interface LabelStyle {
  fill?: string
  stroke?: string
  /** The outline's width as a share of the size. */
  weight?: number
  align?: CanvasTextAlign
  baseline?: CanvasTextBaseline
  alpha?: number
  /** Radians. */
  rotate?: number
  scale?: number
}

/** A number or a word in the chunky face, outlined so it reads on anything: the ad voice on a canvas. */
export function label(g: CanvasRenderingContext2D, text: string, x: number, y: number, size: number, style: LabelStyle = {}): void {
  const { fill = '#fff', stroke = INK, weight = 0.22, align = 'center', baseline = 'middle', alpha = 1, rotate = 0, scale = 1 } = style
  g.save()
  g.translate(x, y)
  if (rotate) g.rotate(rotate)
  if (scale !== 1) g.scale(scale, scale)
  g.globalAlpha *= alpha
  g.font = `${size}px ${FONT}`
  g.textAlign = align
  g.textBaseline = baseline
  g.lineJoin = 'round'
  g.lineWidth = size * weight
  g.strokeStyle = stroke
  g.strokeText(text, 0, 0)
  g.fillStyle = fill
  g.fillText(text, 0, 0)
  g.restore()
}

export interface Floaters {
  readonly count: number
  /** A word that pops in, drifts up and fades: "+12", "×3!", "NOPE". */
  add(text: string, x: number, y: number, style?: { size?: number; fill?: string; life?: number; rise?: number }): void
  update(dt: number): void
  draw(g: CanvasRenderingContext2D): void
  clear(): void
}

export function floaters(): Floaters {
  const items: { text: string; x: number; y: number; age: number; life: number; size: number; fill: string; rise: number }[] = []
  return {
    get count() {
      return items.length
    },
    add(text, x, y, s = {}) {
      items.push({ text, x, y, age: 0, life: s.life ?? 0.9, size: s.size ?? 28, fill: s.fill ?? '#fff', rise: s.rise ?? 60 })
      if (items.length > 60) items.shift()
    },
    update(dt) {
      for (let i = items.length - 1; i >= 0; i--) {
        const f = items[i]!
        f.age += dt
        if (f.age >= f.life) items.splice(i, 1)
      }
    },
    draw(g) {
      for (const f of items) {
        const t = f.age / f.life
        label(g, f.text, f.x, f.y - f.rise * ease.outCubic(t), f.size, {
          fill: f.fill,
          scale: t < 0.2 ? ease.outBack(t / 0.2) : 1,
          alpha: t < 0.7 ? 1 : (1 - t) / 0.3,
        })
      }
    },
    clear() {
      items.length = 0
    },
  }
}

export interface Fit {
  /** The stage in CSS pixels. Draw in these: the context is already scaled. */
  width: number
  height: number
  dpr: number
}

/** Keep a canvas the size of the stage, sharp but never more than 2 device pixels a pixel (a phone
 *  at 3 draws over twice as much for nothing you can see at 60 frames a second). Returns the
 *  live size; `ctx.signal` stops the watching. A resize keeps the last picture, stretched, until the
 *  next draw: setting a canvas's size blanks it, which would flicker, or stay blank while paused. */
export function fitCanvas(canvas: HTMLCanvasElement, stage: HTMLElement, signal: AbortSignal, onResize?: (fit: Fit) => void): Fit {
  const fit: Fit = { width: 1, height: 1, dpr: 1 }
  let first = true
  const apply = () => {
    const dpr = Math.min(2, window.devicePixelRatio || 1)
    const width = Math.max(1, stage.clientWidth)
    const height = Math.max(1, stage.clientHeight)
    if (!first && dpr === fit.dpr && width === fit.width && height === fit.height) return
    Object.assign(fit, { width, height, dpr })
    let last: HTMLCanvasElement | null = null
    if (!first && canvas.width > 0 && canvas.height > 0) {
      last = document.createElement('canvas')
      last.width = canvas.width
      last.height = canvas.height
      last.getContext('2d')?.drawImage(canvas, 0, 0)
    }
    first = false
    canvas.width = Math.round(width * dpr)
    canvas.height = Math.round(height * dpr)
    if (last) canvas.getContext('2d')?.drawImage(last, 0, 0, canvas.width, canvas.height)
    canvas.style.width = `${fit.width}px`
    canvas.style.height = `${fit.height}px`
    canvas.getContext('2d')?.setTransform(fit.dpr, 0, 0, fit.dpr, 0, 0)
    onResize?.(fit)
  }
  const observer = new ResizeObserver(apply)
  observer.observe(stage)
  signal.addEventListener('abort', () => observer.disconnect(), { once: true })
  apply()
  return fit
}

export interface Loop {
  readonly running: boolean
  start(): void
  stop(): void
}

/** The frame loop: `update` runs zero or more times a frame at a fixed `step` (so the rules are
 *  the same at any frame rate, and the same as in the tests), then `draw` once with the real time
 *  since the last frame, and how far it is into the next step (0..1), for a view that wants to
 *  smooth between steps. `stop` is `pause`; `start` is `resume`. `ctx.signal` stops it for good. */
export function loop(step: number, update: () => void, draw: (dt: number, into: number) => void, signal: AbortSignal): Loop {
  let raf = 0
  let last = 0
  let acc = 0
  const frame = (now: number) => {
    raf = requestAnimationFrame(frame)
    const dt = last ? Math.min(0.1, (now - last) / 1000) : 0
    last = now
    acc += dt
    // A long frame catches up, but never by more than a few steps: no spiral after a stall.
    let n = 0
    // `update` may stop the loop, or end the run: then nothing more runs, not even the draw.
    while (raf && acc >= step && n++ < 8) {
      acc -= step
      update()
    }
    if (!raf) return
    if (acc >= step) acc = 0
    draw(dt, acc / step)
  }
  const api: Loop = {
    get running() {
      return raf !== 0
    },
    start() {
      if (raf || signal.aborted) return
      last = 0
      raf = requestAnimationFrame(frame)
    },
    stop() {
      cancelAnimationFrame(raf)
      raf = 0
    },
  }
  signal.addEventListener('abort', () => api.stop(), { once: true })
  return api
}

/** A short buzz on phones that have one. Follows nothing: keep it for the big moments. */
export function buzz(ms = 12): void {
  if (calm()) return
  try {
    navigator.vibrate?.(ms)
  } catch {
    // Not allowed here; never mind.
  }
}
