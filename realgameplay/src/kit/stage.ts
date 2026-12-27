// Where a game happens: the renderer, the studio light, the sky, the world, the effects, the camera
// and what lies over them. It fills `ctx.stage`, runs the frames, and goes away with `ctx.signal`.

import * as THREE from 'three'

import './kit.css'
import { calm } from '../games/juice.ts'
import { CannotPlay } from '../shell/cannot.ts'
import type { RunningGame } from '../shell/types.ts'
import { Actor } from './actor.ts'
import { Rig } from './camera.ts'
import type { Crowd } from './crowd.ts'
import { Fx } from './fx.ts'
import type { Bundle } from './format.ts'
import { clock, letGo } from './material.ts'
import { Governor, STEPS } from './quality.ts'
import { sky, studio } from './studio.ts'
import { LOOKS, Snowfall, World, type WorldName } from './world.ts'

// How well this device draws is learned once, not again at every restart.
const learned = new Governor()

/** Anything the stage can look after. */
export interface Thing {
  readonly object: THREE.Object3D
  update?(dt: number): void
  dispose?(): void
}
/** `[seconds, what happens]`, in order. */
export type Beat = readonly [number, () => void]

export interface StageOptions {
  el: HTMLElement
  signal: AbortSignal
  props: Bundle
  world?: (Bundle & { name: WorldName }) | undefined
  /** Hold one quality step (0 is best) instead of stepping down when frames run slow. */
  quality?: number | undefined
}

export class Stage {
  readonly scene = new THREE.Scene()
  readonly renderer: THREE.WebGLRenderer
  readonly rig = new Rig()
  readonly fx: Fx
  readonly world: World | null
  readonly canvas = document.createElement('canvas')
  /** Seconds of story so far: slow motion slows it. */
  time = 0
  /** How far from what the camera looks at shadows are still drawn. Smaller is crisper. */
  span = 7
  /** The game's own frame, called with the seconds of story since the last one. `play` sets it. */
  frame: ((dt: number) => void) | null = null
  private readonly root = document.createElement('div')
  private readonly over: Record<'vignette' | 'lines' | 'caption' | 'bubble' | 'badge' | 'hint' | 'flash', HTMLElement>
  private readonly sun = new THREE.DirectionalLight('#fff0d2', 2.35)
  private readonly sky: THREE.Mesh
  private readonly snow: Snowfall | null
  private readonly things = new Set<Thing>()
  private readonly crowds = new Set<Crowd>()
  private readonly governor: Governor
  private readonly el: HTMLElement
  private readonly held: number | undefined
  private slowTo = 1
  private slowFor = 0
  private pace = 1
  private flashK = 0
  private linesK = 0
  private linesFor = 0
  private speaker: Actor | null = null
  private badged = ''
  private beats: { t: number; list: Beat[] } | null = null
  private raf = 0
  private last = 0
  private begun = false
  private gone = false

  constructor(o: StageOptions) {
    this.el = o.el
    this.held = o.quality
    this.governor = o.quality === undefined ? learned : new Governor(o.quality)
    this.governor.rest()
    this.root.className = 'kit'
    const over = document.createElement('div')
    over.className = 'kit-over'
    this.over = Object.fromEntries((['vignette', 'lines', 'bubble', 'caption', 'badge', 'hint', 'flash'] as const).map((k) => {
      const d = document.createElement('div')
      d.className = `kit-${k}`
      over.append(d)
      return [k, d]
    })) as unknown as Stage['over']
    this.root.append(this.canvas, over)

    const r = (this.renderer = open(this.canvas))
    o.el.append(this.root)
    r.toneMapping = THREE.NeutralToneMapping
    r.shadowMap.enabled = true
    r.shadowMap.type = THREE.PCFShadowMap
    // Counted over the shadows and the picture together: that is what the budget is about.
    r.info.autoReset = false
    const { scene, sun } = this, look = LOOKS[o.world?.name ?? 'bills']
    this.sky = sky(look)
    this.snow = look.snow ? new Snowfall() : null
    scene.environment = studio(r)
    scene.environmentIntensity = 0.5
    scene.fog = new THREE.Fog(look.fog, 42, 175)
    sun.castShadow = true
    sun.shadow.radius = 4
    sun.shadow.bias = -0.0006
    sun.shadow.normalBias = 0.035
    this.fx = new Fx(o.props.nodes)
    this.world = o.world ? new World(o.world.nodes) : null
    scene.add(this.sky, sun, sun.target, new THREE.HemisphereLight('#9fd0ff', '#ff8fb8', 0.75), this.rig.camera, this.fx.object)
    if (this.world) scene.add(this.world.object)
    if (this.snow) scene.add(this.snow.object)

    this.fit()
    // Resizing a canvas blanks it, so the picture is drawn again before the browser shows it.
    const watch = new ResizeObserver(() => {
      if (!this.fit()) return
      this.place()
      this.draw()
    })
    watch.observe(o.el)
    // A phone may take the context away from a hidden tab. Three uploads everything again when it
    // comes back, but the studio was drawn there and is gone. (Added after three's own listener.)
    this.canvas.addEventListener('webglcontextrestored', () => {
      scene.environment?.dispose()
      scene.environment = studio(r)
      this.draw()
    }, { signal: o.signal })
    const leave = () => {
      watch.disconnect()
      this.dispose()
    }
    // A game that waited for something may open its stage after the player has left.
    if (o.signal.aborted) leave()
    else o.signal.addEventListener('abort', leave, { once: true })
  }

  /** Put it in the scene and keep it updated. An actor standing in the scene gets a soft shadow under
   *  it; one that is being carried does not. */
  add<T extends Thing>(thing: T): T {
    this.things.add(thing)
    if (!thing.object.parent) this.scene.add(thing.object)
    return thing
  }
  addCrowd(crowd: Crowd): Crowd {
    this.crowds.add(crowd)
    this.scene.add(crowd.object)
    return crowd
  }
  remove(thing: Thing): void {
    if (thing === this.speaker) this.say('')
    this.things.delete(thing)
    thing.object.removeFromParent()
    thing.dispose?.()
  }

  // Drama.

  /** The ad's shout. `<b>` is yellow, `<b class="bad">` red, `good` green. Empty takes it away. */
  caption(html: string, tilt = -3): void {
    const c = this.over.caption
    c.innerHTML = html
    c.style.setProperty('--tilt', `${tilt}deg`)
    c.classList.toggle('long', (c.textContent ?? '').length > 15)
    c.classList.remove('pop')
    void c.offsetWidth
    c.classList.add('pop')
  }
  /** What Milo mutters, to us, in a small white bubble over his head: lower case, and quiet. Empty, or
   *  nobody to say it, takes it away. */
  say(text: string, who: Actor | null = this.speaker): void {
    const b = this.over.bubble
    this.speaker = text ? who : null
    b.textContent = this.speaker ? text : ''
    b.classList.remove('pop')
    void b.offsetWidth
    b.classList.add('pop')
    this.place()
  }
  /** The badge an ad wears, with a countdown that sticks at 1; `null` when it is not an ad any more. */
  badge(seconds: number | null): void {
    const text = seconds === null ? '' : `<i>Ad · 0:0${Math.max(1, Math.min(9, Math.ceil(seconds)))}</i><i>×</i>`
    if (this.badged === text) return
    this.badged = text
    this.over.badge.innerHTML = text
  }
  /** One quiet line at the bottom: what a finger would do. */
  hint(text: string): void {
    this.over.hint.textContent = text
  }
  /** Keep the bubble over whoever is speaking, inside the picture. */
  private place(): void {
    if (!this.speaker) return
    const b = this.over.bubble, w = this.el.clientWidth, h = this.el.clientHeight
    this.speaker.headAt(at)
    at.y += 0.62 * this.speaker.object.scale.y
    at.project(this.rig.camera)
    const x = ((at.x + 1) / 2) * w, y = ((1 - at.y) / 2) * h, half = b.offsetWidth / 2, edge = w * 0.03
    const left = Math.max(edge + half, Math.min(w - edge - half, x - w * 0.2))
    // Not `transform`: its pop is a `scale`, which would scale the place too.
    b.style.translate = `${(left - half).toFixed(1)}px ${Math.max(h * 0.05, y - b.offsetHeight).toFixed(1)}px`
    b.style.setProperty('--tail', `${Math.max(16, Math.min(b.offsetWidth - 16, x - left + half)).toFixed(1)}px`)
  }
  /** Slow the story down (0.25 is a hit worth watching) for this many real seconds. */
  slow(pace = 0.25, seconds = 0.6): void {
    this.slowTo = pace
    this.slowFor = seconds
  }
  flash(k = 0.8): void {
    this.flashK = calm() ? k * 0.3 : k
  }
  /** Speed lines, for a while. */
  lines(k = 0.6, seconds = 0.8): void {
    this.linesK = k
    this.linesFor = seconds
  }
  vignette(k: number): void {
    this.over.vignette.style.opacity = String(k)
  }
  /** Play a scene: each beat happens at its second of story time. A new script replaces the old. */
  script(beats: Beat[]): void {
    this.beats = { t: 0, list: [...beats].sort((a, b) => a[0] - b[0]) }
  }

  // Frames.

  /** Run. `frame` gets the seconds of story since the last one; hand the result to the shell. */
  play(frame: (dt: number) => void): Required<Pick<RunningGame, 'pause' | 'resume' | 'destroy'>> {
    this.frame = frame
    const go = () => {
      if (this.raf || this.gone) return
      this.last = 0
      this.raf = requestAnimationFrame(tick)
    }
    const tick = (now: number) => {
      this.raf = requestAnimationFrame(tick)
      const ms = this.last ? now - this.last : 0
      this.last = now
      if (ms && this.held === undefined && this.governor.frame(ms)) this.fit(true)
      this.begun = true
      this.step(Math.min(0.05, ms / 1000))
      if (!this.gone) this.draw()
    }
    const stop = () => {
      cancelAnimationFrame(this.raf)
      this.raf = 0
    }
    const pause = () => {
      stop()
      if (this.begun) return
      // Paused before the first frame (help was open while it loaded): one picture, not an empty stage.
      this.begun = true
      this.step(0)
      this.draw()
    }
    go()
    return { pause, resume: go, destroy: stop }
  }

  /** Move everything on by `dt` real seconds, without drawing. */
  step(dt: number): void {
    if (this.gone) return
    if (this.slowFor > 0) this.slowFor -= dt
    else this.slowTo = 1
    this.pace += (this.slowTo - this.pace) * (1 - Math.exp(-dt * (this.slowTo < this.pace ? 40 : 7)))
    const d = dt * this.pace
    this.time += d
    clock.uTime.value = this.time
    if (this.beats) {
      const b = this.beats
      b.t += d
      while (b.list[0] && b.list[0][0] <= b.t) b.list.shift()![1]()
    }
    this.frame?.(d)
    if (this.gone) return
    this.rig.update(dt, this.renderer.domElement.width / this.renderer.domElement.height)
    for (const t of this.things) {
      t.update?.(d)
      if (t instanceof Actor && t.object.visible && t.object.parent === this.scene) this.shadeActor(t)
    }
    for (const c of this.crowds) c.update(d, this.fx, this.rig.camera.position)
    this.fx.update(d, this.rig.camera)
    this.world?.follow(this.rig.camera.position.z)
    this.snow?.update(d, this.rig.camera.position)
    this.place()
    // The lane has no end, so nor may the sky.
    this.sky.position.copy(this.rig.camera.position)
    this.light()
    this.flashK *= Math.exp(-dt * 9)
    this.linesFor -= dt
    if (this.linesFor <= 0) this.linesK *= Math.exp(-dt * 8)
    this.over.flash.style.opacity = this.flashK > 0.01 ? this.flashK.toFixed(3) : '0'
    this.over.lines.style.opacity = this.linesK > 0.01 ? this.linesK.toFixed(3) : '0'
  }
  draw(): void {
    if (this.gone) return
    this.renderer.info.reset()
    this.renderer.render(this.scene, this.rig.camera)
  }
  /** What the last picture cost, shadows and all. */
  get cost(): { triangles: number; calls: number } {
    return { triangles: this.renderer.info.render.triangles, calls: this.renderer.info.render.calls }
  }

  private shadeActor(a: Actor): void {
    a.object.getWorldPosition(at)
    a.object.getWorldScale(size)
    const up = Math.max(0, at.y)
    this.fx.shade(at.x, at.z, a.shadow * size.x * Math.max(0.35, 1 - up * 0.2))
  }

  /** Light like a film: the key stays to the camera's left of whatever the shot looks at. */
  private light(): void {
    const { sun, span, rig } = this
    rig.camera.getWorldDirection(dir)
    const a = Math.atan2(-dir.x, -dir.z) - 0.75, el = 0.92
    const f = at.copy(rig.focus)
    f.y = Math.min(f.y, 1.5)
    sun.target.position.copy(f)
    sun.position.set(f.x + Math.sin(a) * Math.cos(el) * 30, f.y + Math.sin(el) * 30, f.z + Math.cos(a) * Math.cos(el) * 30)
    sun.target.updateMatrixWorld()
    const c = sun.shadow.camera
    if (c.right === span) return
    c.left = c.bottom = -span
    c.right = c.top = span
    c.near = 1
    c.far = 60
    c.updateProjectionMatrix()
  }

  /** The canvas the size of the stage. True if that changed anything. */
  private fit(force = false): boolean {
    const w = Math.max(1, this.el.clientWidth), h = Math.max(1, this.el.clientHeight)
    const q = STEPS[this.governor.step]!, dpr = Math.min(q.pixels, window.devicePixelRatio || 1)
    const size2 = this.renderer.getSize(sizes)
    if (!force && size2.x === w && size2.y === h && this.renderer.getPixelRatio() === dpr) return false
    this.renderer.setPixelRatio(dpr)
    this.renderer.setSize(w, h, false)
    if (this.sun.shadow.mapSize.x !== q.shadow) {
      this.sun.shadow.mapSize.set(q.shadow, q.shadow)
      this.sun.shadow.map?.dispose()
      this.sun.shadow.map = null
    }
    this.root.dataset.quality = String(this.governor.step)
    this.rig.update(0, w / h)
    return true
  }

  private dispose(): void {
    if (this.gone) return
    this.gone = true
    cancelAnimationFrame(this.raf)
    // Before the things take themselves out of the scene. The materials every stage shares go by name:
    // one may have been on something the game took away earlier.
    this.scene.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return
      o.geometry.dispose()
      for (const m of [o.material].flat() as THREE.Material[]) m.dispose()
    })
    letGo()
    for (const t of this.things) t.dispose?.()
    for (const c of this.crowds) c.dispose()
    this.fx.dispose()
    this.scene.environment?.dispose()
    this.sun.shadow.map?.dispose()
    this.renderer.dispose()
    this.renderer.forceContextLoss()
    this.root.remove()
  }
}
function open(canvas: HTMLCanvasElement): THREE.WebGLRenderer {
  try {
    return new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
  } catch (err) {
    throw new CannotPlay('This game needs WebGL, and this browser does not offer it.', { cause: err })
  }
}
const at = new THREE.Vector3(), size = new THREE.Vector3(), dir = new THREE.Vector3(), sizes = new THREE.Vector2()
