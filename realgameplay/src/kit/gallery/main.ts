// The gallery page: `/kit.html?scene=hit`. Left alone it plays the scene over and over; a capture
// freezes it and asks for one moment, always the same one.

import '@fontsource/lilita-one/400.css'

import { loadKit, type Stage } from '../index.ts'
import { SCENES, type Scene, type SceneName } from './scenes.ts'

const asked = new URLSearchParams(location.search)
const name = (asked.get('scene') ?? 'run') as SceneName
const scene: Scene = SCENES[name] ?? SCENES.run
const el = document.querySelector<HTMLElement>('#stage')!
if (scene.size) Object.assign(el.style, { width: '100vw', height: '100vh', maxWidth: 'none', aspectRatio: 'auto' })
const from = performance.now()

const kit = await loadKit({ cast: ['milo', 'grumbo', 'dumpling'], crowd: true, worlds: ['bills', 'snow'], kitchen: true })
const loaded = performance.now() - from
await document.fonts.load('40px "Lilita One"')

let over = new AbortController()
let stage: Stage
function open(): void {
  over.abort()
  over = new AbortController()
  stage = kit.stage({ stage: el, signal: over.signal }, scene.world === undefined ? {} : { world: scene.world })
  stage.frame = scene.open(kit, stage)
}
open()

declare global {
  interface Window {
    kit?: {
      scenes: string[]
      sheet: boolean
      size: readonly [number, number] | undefined
      /** Play the scene to `t` seconds (its own moment, if not said), draw it, and say what it cost. */
      moment(t?: number): { triangles: number; calls: number; quality: string | undefined; wrong: string[] }
      /** Take the WebGL context away and give it back, as a phone does to a hidden tab. Says what the
       *  stage drew before and, by itself, as soon as the context was back: two PNGs, in base64. */
      blink(): Promise<[string, string]>
      loaded: number
      opened: number
      close(): number
    }
  }
}
const still = asked.has('still')
const loop = (): void => {
  const f = stage.frame!, mine = stage
  mine.play((dt) => {
    f(dt)
    if (mine.time < scene.at + 3) return
    open()
    loop()
  })
}
if (!still) {
  loop()
  const nav = document.createElement('nav')
  nav.innerHTML = Object.keys(SCENES).map((s) => `<a href="?scene=${s}">${s}</a>`).join('')
  document.body.append(nav)
}
let opened = 0
if (still) {
  stage!.step(0)
  stage!.draw()
  opened = performance.now() - from
}
window.kit = {
  scenes: Object.keys(SCENES),
  sheet: 'sheet' in scene,
  size: scene.size,
  loaded,
  opened,
  moment(t = scene.at) {
    const n = Math.ceil(t * 60)
    for (let i = 0; i < n; i++) stage.step(1 / 60)
    stage.draw()
    return { ...stage.cost, quality: el.querySelector<HTMLElement>('.kit')?.dataset.quality, wrong: scene.check?.(stage) ?? [] }
  },
  async blink() {
    const gl = stage.renderer.getContext().getExtension('WEBGL_lose_context')!
    const told = (what: string) => new Promise((done) => stage.canvas.addEventListener(what, done, { once: true }))
    // Read at once: the browser clears what was drawn when it has shown it.
    const drawn = () => stage.canvas.toDataURL().split(',')[1]!
    stage.draw()
    const before = drawn()
    let after = ''
    // (Added after the stage's own listener, so the stage has drawn.)
    stage.canvas.addEventListener('webglcontextrestored', () => (after = drawn()), { once: true })
    const lost = told('webglcontextlost'), back = told('webglcontextrestored')
    gl.loseContext()
    await lost
    // The browser takes a restore only once the loss has been dealt with.
    await new Promise((done) => setTimeout(done))
    gl.restoreContext()
    await back
    // Drawn again by now, but a slow machine may not have put it on the page yet.
    for (let i = 0; i < 2; i++) await new Promise((done) => requestAnimationFrame(done))
    return [before, after]
  },
  close() {
    over.abort()
    // Opened too late, as by a game that waited for something while the player left: it goes at once.
    kit.stage({ stage: el, signal: over.signal }).play(() => {})
    return el.childElementCount
  },
}
