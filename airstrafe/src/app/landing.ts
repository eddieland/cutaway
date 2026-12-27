import { Color, Mesh, PlaneGeometry, Vector3 } from 'three'
import type { Camera, Scene } from 'three'
import { max, smoothstep, uniform, uv, vec4 } from 'three/tsl'
import { MeshBasicNodeMaterial } from 'three/webgpu'

import { needed } from '../core/flight.ts'
import type { Landing } from '../core/flight.ts'
import { clamp } from '../core/math.ts'

/**
 * A point of light on the ramp where the player is going, in a ring. In the air it is where they will come down, and the
 * ring closes as they get there. On a ramp it is half a second ahead, and only while they leave the line. It is in the
 * world and not on the screen: the eyes are there already. It faces the eye, because a ramp is seen from nearly along
 * its own face. On the blunt front of a ramp it is red, with a bar across it, for eyes that do not tell the colors.
 */
export interface LandingMark {
    /** Null puts it out. */
    draw: (landing: Landing | null, camera: Camera, elapsedMs: number) => void
    clear: () => void
}

const LIT = new Color(0xff_f4_dc)
const WRONG = new Color(0xff_4a_3a)
/** The square it is drawn in, as a share of its distance: as large on the screen far off as near, and never in the way. */
const SIZE = 0.052
/** The ring is this large at first, as a share of the square, and this large at the touch. */
const OPEN = 0.86
const CLOSED = 0.3
const CLOSES_FROM_MS = 900
const COMES_MS = 90
const GOES_MS = 110
/** It follows a hand that turns, without the hand's own trembling. */
const FOLLOWS_MS = 55
/** Off the surface, by its own size: half of it would be inside the ramp. */
const CLEAR = 0.25

export const createLandingMark = (scene: Scene): LandingMark => {
    const tint = uniform(new Color())
    const strength = uniform(0)
    const barred = uniform(0)
    const open = uniform(OPEN)
    const material = new MeshBasicNodeMaterial()
    material.fog = false
    material.transparent = true
    material.depthWrite = false
    // It can lie behind the end of the ramp the player still rides, and that is when it is needed most.
    material.depthTest = false
    const at = uv().sub(0.5).mul(2)
    const round = at.length()
    const ring = smoothstep(0.1, 0.05, round.sub(open).abs())
    const point = smoothstep(0.2, 0.13, round)
    const glow = smoothstep(0.75, 0, round).pow(2).mul(0.45)
    const bar = smoothstep(0.1, 0.05, at.x.add(at.y).abs()).mul(smoothstep(open, open.sub(0.05), round)).mul(barred)
    material.colorNode = vec4(tint, max(max(ring, bar), max(point, glow)).mul(strength))
    const mesh = new Mesh(new PlaneGeometry(2, 2), material)
    mesh.name = 'surf-landing'
    mesh.frustumCulled = false
    mesh.renderOrder = 4
    mesh.visible = false
    scene.add(mesh)

    const goal = new Vector3()
    const up = new Vector3()
    let shown = 0
    let on: Landing['on'] | null = null

    return {
        clear() {
            shown = 0
            on = null
            mesh.visible = false
        },
        draw(landing, camera, elapsedMs) {
            const wanted = landing === null ? 0 : needed(landing)
            shown = shown < wanted ? Math.min(wanted, shown + elapsedMs / COMES_MS) : Math.max(wanted, shown - elapsedMs / GOES_MS)
            mesh.visible = shown > 0
            if (landing !== null) {
                const { at: spot, normal, ms } = landing
                goal.set(spot.x, spot.y, spot.z)
                const size = goal.distanceTo(camera.position) * SIZE
                goal.addScaledVector(up.set(normal.x, normal.y, normal.z), size * CLEAR)
                // The front of the next ramp is another place, and not one it slides to.
                mesh.position.lerp(goal, (on === 'front') === (landing.on === 'front') && on !== null ? 1 - Math.exp(-elapsedMs / FOLLOWS_MS) : 1)
                mesh.scale.setScalar(size)
                ;({ on } = landing)
                open.value = CLOSED + (OPEN - CLOSED) * clamp(ms / CLOSES_FROM_MS, 0, 1)
                tint.value.copy(on === 'front' ? WRONG : LIT)
                barred.value = on === 'front' ? 1 : 0
            } else if (shown === 0) {
                on = null
            }
            mesh.quaternion.copy(camera.quaternion)
            strength.value = shown
        },
    }
}
