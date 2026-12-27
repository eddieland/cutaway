// The gallery's scenes: the kit doing what a game would ask of it. They are the kit's screenshots
// and the examples to copy from.

import * as THREE from 'three'

import type { Kit, Piece, Stage, WorldName } from '../index.ts'
import { DISHES, SHOTS } from '../index.ts'

export interface Scene {
  /** The second the screenshot is taken at. */
  at: number
  /** The set, if not the street of bills; `null` for none. */
  world?: WorldName | null
  /** The picture's own shape, if it is not a phone's: in CSS pixels. */
  size?: readonly [number, number]
  /** What it may cost, if not the kit's budget. */
  sheet?: boolean
  open(kit: Kit, stage: Stage): (dt: number) => void
  /** Looks at the picture right after it is drawn, and says what is wrong with it. */
  check?(stage: Stage): string[]
}

const PI = Math.PI

/** The working view: a gun, blocks, a mob, a thief, and a cursor that cannot decide. */
const run: Scene = {
  at: 1.35,
  open: (kit, st) => lane(kit, st, 40),
}
/** As busy as a game should get: what the budget is measured on. */
const busy: Scene = {
  at: 0.8,
  open(kit, st) {
    const frame = lane(kit, st, 200)
    st.caption('<b>200</b> OF THEM')
    st.fx.rain([0, 0, -2])
    return frame
  },
}

function lane(kit: Kit, st: Stage, many: number): (dt: number) => void {
  const milo = kit.actor(st, 'milo', -0.5, -0.3).arm(kit.gun('fizzer')).play('run')
  milo.object.rotation.y = PI
  const duke = kit.actor(st, 'grumbo', 0.3, -15).play('laugh')
  duke.object.scale.setScalar(1.15)
  const pup = kit.actor(st, 'dumpling').feel('heartbreak')
  pup.object.scale.setScalar(0.78)
  duke.hold(pup.object)
  const a = kit.block(st, 50, -1.7, -8.2, 'blue')
  kit.block(st, 99, 1.7, -8.2, 'red')
  const prize = kit.pedestal(st, 'gobstopper', 1.75, -3.6)
  prize.object.scale.setScalar(0.8)
  const mob = kit.crowd(st)
  mob.mob(many, -10.4, 6)
  const hand = kit.cursor(st)
  hand.to(-0.3, -0.7)
  st.caption('HE STOLE <b>DUMPLING!</b>')
  st.rig.cut(SHOTS.run)
  milo.look(prize.object)
  st.span = 9
  let t = 0, next = 0.2
  const shots: THREE.Vector3[] = []
  return (dt) => {
    t += dt
    hand.to(0.25 + 0.3 * Math.sin(t * 3), -0.62)
    if (t > next) {
      next += 0.16
      shots.push(milo.shoot())
      st.fx.muzzle(shots.at(-1)!, 0.4)
      st.rig.shake(0.08)
    }
    for (const s of shots) {
      s.z -= 26 * dt
      if (s.z < -7.4) {
        a.set(a.value - 1)
        a.hit(0.5)
        st.fx.impact([s.x, s.y, -7.4], 0.3, ['#ffd23f', '#ffffff'])
        s.z = 1e9
      } else if (s.z < 1e8) st.fx.ball(s.x, s.y, s.z, 0.13, '#ffb52f')
    }
  }
}

/** Wrong gun. */
const panic: Scene = {
  at: 1.0,
  open(kit, st) {
    const milo = kit.actor(st, 'milo', 0, 0).play('flee').feel('scream')
    const duke = kit.actor(st, 'grumbo', -0.5, -4.6).play('loom')
    duke.object.scale.setScalar(1.15)
    kit.crowd(st).mob(24, -1.9, 6)
    st.caption('IT ONLY GOES <b>POP</b>', -2)
    st.lines(0.5, 9)
    st.vignette(0.7)
    st.rig.cut({ at: [0.55, 0.95, 3.9], to: [0, 1.4, 0], fov: 58, roll: 0.09 })
    st.rig.move({ at: [0.3, 0.95, 3.0], to: [0, 1.4, 0], fov: 58, roll: -0.06 }, 1.4)
    let next = 0
    return (dt) => {
      next -= dt
      if (next < 0) {
        next = 0.12
        const h = milo.headAt()
        st.fx.burst([h.x, h.y + 0.3, h.z + 0.3], { count: 2, color: '#8fe0ff', size: 0.05, speed: 2.6 })
      }
    }
  },
}

/** Right gun. */
const hit: Scene = {
  at: 0.62,
  open(kit, st) {
    const milo = kit.actor(st, 'milo', -0.75, 0.6).arm(kit.gun('gobstopper')).play('shoot').feel('joy', { slant: 0.5, angle: 0.6 })
    milo.object.rotation.y = PI + 0.1
    const duke = kit.actor(st, 'grumbo', 0.75, -4.9).play('loom')
    duke.object.scale.setScalar(1.1)
    const pup = kit.actor(st, 'dumpling', -1.5, -3).play('jump').feel('joy')
    pup.object.scale.setScalar(1.35)
    const mob = kit.crowd(st)
    mob.mob(54, -2.6, 6)
    const plus = kit.word(st, '+60', { size: 0.62, color: 'gold' })
    plus.object.position.set(-0.4, 3.7, -0.6)
    st.rig.cut({ at: [0.35, 2.15, 5.6], to: [0, 1.85, -4], fov: 58, roll: -0.05 })
    st.span = 9
    let t = 0, done = false
    return (dt) => {
      t += dt
      plus.face(st.rig.camera, 0.12)
      pup.object.position.y = 2.3 + Math.sin(t * 3) * 0.7
      pup.object.rotation.z = 0.35
      if (!done && t > 0.12) {
        done = true
        const m = milo.shoot()
        st.fx.muzzle(m, 1.3)
        st.caption('<b>GOBSTOPPER!!</b>', -4)
        st.flash(0.9)
        st.rig.shake(0.7)
        st.rig.punch()
        st.lines(0.6, 1)
        st.slow(0.35, 1.5)
        duke.play('hit').feel('scream', { cross: 0.8, mx: 0.3 }).bump(0.4)
        st.fx.impact([-0.1, 2.5, -3.4], 0.7)
        st.fx.ring([0.7, 0.05, -4.9], 3.6)
        plus.set('+999')
        st.fx.coins([0, 1.5, -3.5], 26)
        for (const [i, b] of mob.bodies.entries()) if (i < 34) {
          if (i % 4 === 3) mob.splat(b, st.fx)
          else mob.launch(b, (b.x + (i % 3) - 1) * 1.8, 4 + (i % 5) * 1.3, i % 6 === 0 ? 5.5 : -3 + (i % 4))
        }
      } else if (done) for (let i = 0; i < 9; i++) {
        const k = ((t - 0.12) * 2.4 + i / 9) % 1
        st.fx.ball(-0.9 + k * (1.2 + Math.sin(i * 2) * 0.9), 0.9 + k * (2 + Math.cos(i * 1.7) * 0.9), -0.6 - k * 4.4, 0.15 + 0.02 * (i % 3), ['#ff3b6b', '#ffcf1f', '#25c8ff', '#35e07a', '#a04dff'][i % 5]!)
      }
      if (done) st.fx.muzzle(milo.shoot(), 0.5)
    }
  },
}

/** So close. */
const fail: Scene = {
  at: 1.7,
  open(kit, st) {
    const milo = kit.actor(st, 'milo', 0, 0).play('crawl')
    const duke = kit.actor(st, 'grumbo', 0.7, -4.4).play('walk')
    duke.object.rotation.y = PI - 0.75
    duke.object.scale.setScalar(0.85)
    duke.feel('smug')
    const pup = kit.actor(st, 'dumpling').feel('heartbreak')
    pup.object.scale.setScalar(0.7)
    duke.hold(pup.object)
    milo.object.rotation.y = 0.12
    kit.crowd(st).mob(10, -5.6, 5, 0)
    st.caption('SO <b class="bad">CLOSE!</b>', 2)
    st.vignette(0.8)
    st.rig.cut({ at: [0.1, 2.0, 5.6], to: [0.05, 1.05, -0.6], fov: 52 })
    let next = 0.2
    return (dt) => {
      next -= dt
      if (next < 0) {
        next = 0.13
        st.fx.tears(milo.headAt(), 1, 0.12)
      }
    }
  },
}

/** Got him back. */
const win: Scene = {
  at: 1.5,
  open(kit, st) {
    const milo = kit.actor(st, 'milo', -0.1, 0).play('cheer')
    const pup = kit.actor(st, 'dumpling', 1.0, 0.55).play('cheer').feel('joy')
    pup.object.scale.setScalar(1.15)
    pup.object.rotation.y = -0.3
    const sad = kit.actor(st, 'grumbo', -1.7, -4.6).play('cry')
    sad.object.scale.setScalar(0.62)
    kit.block(st, 1, 1.9, -4, 'gold')
    milo.look(st.rig.camera)
    st.caption('GOOD <b class="good">BOY!!</b>')
    st.rig.cut({ at: [0.3, 1.0, 4.6], to: [0.15, 1.35, 0], fov: 52, roll: 0.05 })
    st.rig.move({ at: [0.1, 1.1, 3.9], to: [0.15, 1.3, 0], fov: 52, roll: -0.03 }, 1.6)
    st.fx.rain([0, 0, 0])
    let next = 1
    return (dt) => {
      if ((next -= dt) < 0) {
        next = 1.2
        st.fx.rain([0, 0, 0])
      }
    }
  },
}

/** The bad guy, enjoying it. */
const boss: Scene = {
  at: 1.3,
  open(kit, st) {
    const duke = kit.actor(st, 'grumbo', 0, 0).play('laugh')
    duke.object.scale.setScalar(1)
    const pup = kit.actor(st, 'dumpling').feel('panic')
    pup.object.scale.setScalar(0.72)
    duke.hold(pup.object)
    pup.look(st.rig.camera)
    const mob = kit.crowd(st)
    mob.mob(8, 2.1, 4)
    for (const b of mob.bodies) b.x += b.x > 0 ? 1.1 : -1.1
    st.caption('MEET <b>DUKE GRUMBO</b>', 2)
    st.vignette(0.6)
    st.rig.cut(SHOTS.boss)
    return () => {}
  },
}

/** A long way down the lane, where nothing may have run out. */
const far: Scene = {
  at: 0.5,
  open(kit, st) {
    const milo = kit.actor(st, 'milo', 0, -400).arm(kit.gun('popgun')).play('run')
    milo.object.rotation.y = PI
    st.rig.anchor.copy(milo.object.position)
    st.rig.cut(SHOTS.run)
    return () => {}
  },
  check(st) {
    const gl = st.renderer.getContext(), top = new Uint8Array(4)
    gl.readPixels(gl.drawingBufferWidth / 2, gl.drawingBufferHeight - 4, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, top)
    const [r, g, b] = top as unknown as [number, number, number]
    return b > 150 && b > r && b > g ? [] : [`the sky is rgb(${r}, ${g}, ${b})`]
  },
}

/** Everyone in a row. */
const cast: Scene = {
  at: 0.7,
  open(kit, st) {
    const milo = kit.actor(st, 'milo', -0.95, 0.3)
    milo.play('thumbs')
    const duke = kit.actor(st, 'grumbo', 0.75, -1.4).feel('smug')
    duke.object.scale.setScalar(0.72)
    const pup = kit.actor(st, 'dumpling', 0.35, 1.1).feel('joy')
    pup.object.scale.setScalar(1.2)
    const mob = kit.crowd(st)
    for (const [x, z] of [[-2.1, -0.9], [-1.3, -1.6], [2.2, 0.3], [-2.0, 1.2], [1.6, 1.2]] as const) mob.add(x, z)
    st.caption('THE <b>GANG</b>', -2)
    st.rig.cut({ at: [0.2, 1.7, 6.3], to: [0.1, 1.35, 0], fov: 50 })
    return () => {}
  },
}

const sheet = (names: readonly ['milo' | 'grumbo', string, string?][], play: (a: ReturnType<Kit['actor']>, what: string) => void): Scene => ({
  at: 0.45,
  sheet: true,
  open(kit, st) {
    names.forEach(([who, what, text], i) => {
      const x = ((i % 2) - 0.5) * 2.3, y = 6.6 - Math.floor(i / 2) * 2.2
      const a = kit.actor(st, who, x, 0)
      a.object.position.y = y
      play(a as never, what)
      const w = kit.word(st, text ?? String(i + 1), { size: 0.22 })
      w.object.position.set(x - 0.85, y + 0.25, 0.9)
    })
    st.rig.cut({ at: [0, 4.3, 14], to: [0, 4.3, 0], fov: 40 })
    st.span = 6
    return () => {}
  },
})
/** Eight feelings, and eight things to do, on one page each. */
const faces = sheet([['milo', 'calm'], ['milo', 'joy'], ['milo', 'panic'], ['milo', 'scream'], ['milo', 'smug'], ['milo', 'heartbreak'], ['milo', 'rage'], ['milo', 'dizzy']], (a, w) => (a as { feel(w: string): void }).feel(w))
const acts = sheet([['milo', 'run'], ['milo', 'flee'], ['milo', 'cheer'], ['milo', 'fall'], ['milo', 'cry'], ['milo', 'point'], ['grumbo', 'laugh'], ['grumbo', 'loom']], (a, w) => (a as { play(w: string): void }).play(w))

/** The premise in one picture: an ad, its poor hero, its paid villain, and the Hand. */
const evicted: Scene = { at: 1.0, world: 'snow', open: (kit, st) => ad(kit, st, '<b class="bad">EVICTED!</b>', kit.house()) }
const broke: Scene = { at: 1.0, open: (kit, st) => ad(kit, st, 'BROKE? HE TAKES <b class="bad">THE DOG!</b>', null) }

function ad(kit: Kit, st: Stage, shout: string, home: THREE.Group | null): () => void {
  const milo = kit.actor(st, 'milo', -0.15, 0).play('flee').feel('scream')
  const duke = kit.actor(st, 'grumbo', -1.05, -4.2).play('laugh')
  duke.object.scale.setScalar(1.12)
  if (home) {
    home.scale.setScalar(0.5)
    home.rotation.y = -0.35
    duke.hold(home, 'left', [-0.08, 0.02, 0])
  } else {
    const pup = kit.actor(st, 'dumpling').feel('heartbreak')
    pup.object.scale.setScalar(0.8)
    duke.hold(pup.object)
  }
  const hand = kit.hand(st).press(true)
  st.badge(4)
  st.caption(shout, -2)
  st.say('not the hand! it always loses', milo)
  st.vignette(0.6)
  st.rig.cut({ at: [0.35, 1.0, 5.1], to: [0.05, 1.95, 0], fov: 61, roll: 0.03 })
  return () => void hand.poke(milo)
}
/** The launcher's picture (`src/launcher/poster.webp`; `pnpm capture kit poster` makes it again): Milo in a phone, and the Hand
 *  coming in from outside. The wall around the phone is the page's own colour. */
const poster: Scene = {
  at: 0.93,
  size: [400, 420],
  open(kit, st) {
    const milo = kit.actor(st, 'milo', -0.3, 0.1).play('flee').feel('scream')
    const duke = kit.actor(st, 'grumbo', -0.95, -5.2).play('laugh')
    const pup = kit.actor(st, 'dumpling').feel('heartbreak')
    pup.object.scale.setScalar(0.8)
    duke.hold(pup.object)
    const phone = (w: number, h: number, r: number): THREE.Shape => {
      const s = new THREE.Shape(), y = 2.175
      s.moveTo(-w + r, y - h).lineTo(w - r, y - h).quadraticCurveTo(w, y - h, w, y - h + r).lineTo(w, y + h - r).quadraticCurveTo(w, y + h, w - r, y + h).lineTo(-w + r, y + h).quadraticCurveTo(-w, y + h, -w, y + h - r).lineTo(-w, y - h + r).quadraticCurveTo(-w, y - h, -w + r, y - h)
      return s
    }
    const wall = new THREE.Shape().moveTo(-20, -20).lineTo(20, -20).lineTo(20, 20).lineTo(-20, 20).lineTo(-20, -20)
    const rim = phone(1.5, 2.045, 0.34), screen = phone(1.36, 1.89, 0.22)
    wall.holes.push(rim)
    rim.holes.push(screen)
    const flat = (color: string): THREE.MeshBasicMaterial => new THREE.MeshBasicMaterial({ color, toneMapped: false, fog: false })
    const paper = new THREE.Mesh(new THREE.ShapeGeometry(wall, 12), flat('#140f2b')), edge = new THREE.Mesh(new THREE.ExtrudeGeometry(rim, { depth: 0.12, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 3, curveSegments: 12 }), flat('#4a3f86'))
    paper.position.z = edge.position.z = 0.12
    // Nothing of the street on our side of the glass.
    const table = new THREE.Mesh(new THREE.PlaneGeometry(40, 20).rotateX(-PI / 2), flat('#140f2b'))
    table.position.set(0, 0.11, 10.12)
    st.scene.add(paper, edge, table)
    st.vignette(0)
    st.caption('YOU <b class="bad">LOSE!</b>', -4)
    st.say('not the hand!', milo)
    const hand = kit.hand(st).press(true)
    st.rig.cut({ at: [0.3, 1.7, 6.6], to: [0.16, 2.02, 0], fov: 41, roll: 0.05 })
    return () => void hand.poke(milo, 3)
  },
}

/** The Duke's kitchen, a wall of its front filled in with whatever is on the menu. */
const kitchen: Scene = {
  at: 0.7,
  world: null,
  open(kit, st) {
    const g = new THREE.Group(), front = new THREE.Mesh(new THREE.BoxGeometry(7.6, 10.2, 0.2).translate(0, 5.1, -1), new THREE.MeshLambertMaterial({ color: '#3a2470' }))
    const put = (name: Piece, x: number, y: number, z = 0, s = 1): THREE.Mesh => {
      const m = kit.piece(name)
      m.position.set(x, y, z)
      m.scale.setScalar(s)
      g.add(m)
      return m
    }
    g.add(front)
    put('frame', 0, 0).castShadow = false
    put('wall', 0, 0).castShadow = false
    for (let i = 0; i < 24; i++) put(DISHES[i % 6]!, -2.4 + (i % 6) * 0.96, 3.4 + Math.floor(i / 6) * 0.62, 0, i < 6 ? 0.45 : 0.27).rotation.z = i * 0.7 - (i < 6 ? i * 0.7 : 0)
    for (const [i, y] of [7.4, 8.6].entries()) {
      const s = i ? 1 : -1, pin = new THREE.Group(), rod = kit.piece('pinRod'), tip = kit.piece('pinTip'), ring = kit.piece('pinRing')
      tip.scale.setScalar(0.12)
      rod.scale.set(0.12, 3.2, 0.12)
      rod.position.y = 0.2
      ring.position.y = 3.5
      pin.add(rod, tip, ring)
      pin.position.set(-s * 0.4, y, 0.3)
      pin.rotation.z = -s * PI / 2
      g.add(pin)
    }
    st.scene.add(g)
    const duke = kit.actor(st, 'grumbo', 1.1, -2.95).play('laugh').wear(kit.piece('toque'), [0, 0.42, 0])
    duke.object.position.y = 8.8
    const milo = kit.actor(st, 'milo', 0, 0).play('idle').feel('want').hold(kit.piece('fork'), 'left')
    milo.object.scale.setScalar(1.3)
    milo.object.position.y = 0.6
    const mob = kit.crowd(st)
    mob.sharp = 30
    mob.add(-2, 0, { y: 0.6, mood: 'rest' })
    mob.add(2, 0, { y: 0.6 })
    st.span = 9
    st.rig.cut({ at: [0, 6.6, 16.2], to: [0, 5.75, 0], fov: 50 })
    return () => {}
  },
}

export const SCENES = { evicted, broke, poster, kitchen, run, panic, hit, fail, win, boss, cast, far, faces, acts, busy } satisfies Record<string, Scene>
export type SceneName = keyof typeof SCENES
