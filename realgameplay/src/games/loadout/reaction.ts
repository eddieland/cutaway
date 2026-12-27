// Milo runs with his back to us, and his face is half the joke, so it gets a picture of its own in
// the corner: a second small view of him alone, drawn over the first, with a colour for the mood.

import './loadout.css'

import * as THREE from 'three'

import type { Actor, Stage } from '../../kit/index.ts'

const ONLY = 1
const MOODS = { calm: '#37b6ff', bad: '#ff3f66', good: '#ffc928' } as const
export type Mood = keyof typeof MOODS

const LAMP = new THREE.Vector3(-0.8, 1.6, 0)

export interface Reaction {
  on: boolean
  /** Show that he feels something new. */
  mood(m: Mood): void
}

export function reaction(st: Stage, who: Actor, el: HTMLElement): Reaction {
  const frame = document.createElement('div')
  frame.className = 'lo-react'
  frame.hidden = true
  el.append(frame)
  const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 20)
  camera.layers.set(ONLY)
  // Him and the lights; his gun comes later and stays out of it, or it would be all we saw.
  who.object.traverse((o) => o.layers.enable(ONLY))
  st.scene.traverse((o) => o instanceof THREE.Light && o.layers.enable(ONLY))
  let sun: THREE.DirectionalLight | undefined
  st.scene.traverse((o) => void (o instanceof THREE.DirectionalLight && (sun = o)))
  const day = new THREE.Vector3(), aimed = new THREE.Vector3(), shine = new THREE.Color()
  const color = new THREE.Color(MOODS.calm), was = new THREE.Color(), head = new THREE.Vector3()
  let now: Mood = 'calm'

  const draw = st.draw.bind(st)
  st.draw = () => {
    draw()
    frame.hidden = !api.on
    if (!api.on) return
    const r = st.renderer, w = el.clientWidth, h = el.clientHeight, s = Math.round(Math.min(w * 0.27, h * 0.16)), m = 12
    frame.style.cssText = `right:${m}px;bottom:${m + 4}px;width:${s}px;height:${s}px`
    who.headAt(head)
    const a = who.object.rotation.y
    camera.position.set(head.x + Math.sin(a - 0.3) * 2.3, head.y + 0.15, head.z + Math.cos(a - 0.3) * 2.3)
    camera.lookAt(head.x, head.y + 0.06, head.z)
    const x = w - m - s + 2, y = m + 4 + 2, k = s - 4
    r.getClearColor(was)
    r.setClearColor(color)
    r.setViewport(x, y, k, k)
    r.setScissor(x, y, k, k)
    r.setScissorTest(true)
    r.shadowMap.autoUpdate = false
    // The street is lit from behind him, and his face would be mud: here the sun comes round, warm.
    if (sun) {
      day.copy(sun.position)
      aimed.copy(sun.target.position)
      shine.copy(sun.color)
      sun.position.copy(camera.position).add(LAMP)
      sun.target.position.copy(head)
      sun.color.set('#ffe3b0')
      sun.intensity *= 1.35
      sun.shadow.intensity = 0
      sun.target.updateMatrixWorld()
    }
    r.render(st.scene, camera)
    if (sun) {
      sun.position.copy(day)
      sun.target.position.copy(aimed)
      sun.color.copy(shine)
      sun.intensity /= 1.35
      sun.shadow.intensity = 1
      sun.target.updateMatrixWorld()
    }
    r.shadowMap.autoUpdate = true
    r.setScissorTest(false)
    r.setViewport(0, 0, w, h)
    r.setClearColor(was)
  }
  const api: Reaction = {
    on: false,
    mood(m) {
      color.set(MOODS[m])
      if (m === now) return
      now = m
      frame.classList.remove('pop')
      void frame.offsetWidth
      frame.classList.add('pop')
    },
  }
  return api
}
