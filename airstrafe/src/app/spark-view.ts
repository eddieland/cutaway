import {
    Color,
    DynamicDrawUsage,
    InstancedBufferAttribute,
    InstancedMesh,
    Matrix4,
    PlaneGeometry,
    Quaternion,
} from 'three'
import type { Camera, Scene } from 'three'
import { Vector3 } from 'three'
import { attribute, float, max, mix, smoothstep, uv, vec3, vec4 } from 'three/tsl'
import { MeshBasicNodeMaterial } from 'three/webgpu'

import { clamp, createRandom } from '../core/math.ts'
import type { Vec3 } from '../core/math.ts'
import type { Haul, Spark } from '../core/sparks.ts'

/** Lamps, the beads of light between them, and the flying bits of a taken one: all one mesh of flat squares. */
const MOST = 200
/** How many lamps ahead are lit. More would be a crowd: these are a few seconds of road. */
const AHEAD = 14
const FAR = 6500
const SIZE = 19
const DARE_SIZE = 32
/** A lamp far off is drawn at least this large, as a share of its distance, so that a phone still shows it. */
const LEAST = 0.0125
const DARE_LEAST = 0.03
const BEADS = 4
const BITS_EACH = 12
const BIT_MS = 380

/** What a square is drawn as. */
const LAMP = 0
const DARE = 1
const BEAD = 2

const WARM = new Color(0xff_b8_62)
const WHITE = new Color(0xff_f4_dc)
/** Not blue: blue is the far side of a ramp, and the ghost. */
const ROSE = new Color(0xff_4f_7a)
const EMBER = new Color(0xd8_3a_1e)
/** How long the lamps stay dark after a break, and how many of them drop their beads. */
const DARK_MS = 450
const SNAPS = 5
/** A dare is a speck from far off, so a thin light stands over it. */
const MAST = 620

const FORWARD = new Vector3(0, 0, 1)

const createMaterial = (): MeshBasicNodeMaterial => {
    const material = new MeshBasicNodeMaterial()
    material.fog = false
    material.transparent = true
    material.depthWrite = false
    // tint: the color, and how strongly the square shows. shape: what it is, and how hot.
    const tint = attribute<'vec4'>('tint', 'vec4')
    const shape = attribute<'vec2'>('shape', 'vec2')
    const at = uv().sub(0.5).mul(2)
    const round = at.length()
    const square = at.x.abs().add(at.y.abs())
    const isDare = smoothstep(0.4, 0.6, shape.x).mul(smoothstep(1.6, 1.4, shape.x))
    const isBead = smoothstep(1.4, 1.6, shape.x)
    const out = mix(round, square, isDare)
    // A white-hot spark in a thin ring of lit steel, on dark glass. The light shows against the ramp, and the dark
    // against the sun.
    const core = smoothstep(0.3, 0.16, round)
        .add(smoothstep(0.75, 0, round).pow(2).mul(0.55))
        .clamp(0, 1)
    const ring = smoothstep(0.7, 0.76, out).mul(smoothstep(0.93, 0.87, out))
    const plate = smoothstep(1, 0.93, out)
    const light = max(core, ring)
    const lampColor = mix(vec3(0.03, 0.05, 0.08), mix(tint.xyz, vec3(1.25, 1.18, 1.02), core), light)
    const lampAlpha = max(light, plate.mul(0.5))
    const beadAlpha = smoothstep(1, 0.1, round)
    const color = mix(lampColor, tint.xyz.mul(float(1).add(shape.y)), isBead)
    material.colorNode = vec4(color, mix(lampAlpha, beadAlpha, isBead).mul(tint.w))
    return material
}

interface Bit {
    at: Vector3
    /** Against the player: it flies along with them and falls behind a little. */
    thrown: Vector3
    velocity: Vector3
    bornMs: number
    color: Color
}

export interface SparkView {
    /** Forget what still flies about from the run before. */
    clear: () => void
    show: (sparks: readonly Spark[], linked: boolean) => void
    /** Throw off the bits of a taken spark, to fly along with the player for a moment. */
    burst: (spark: Spark, eye: Vec3, velocity: Vec3, heat: number) => void
    /** The thread between the lamps snaps: its beads fall, cold, and the lamps go dark for a moment. */
    snap: (next: number, velocity: Vec3) => void
    draw: (camera: Camera, haul: Haul, heat: number, elapsedMs: number) => void
}

export const createSparkView = (scene: Scene): SparkView => {
    const geometry = new PlaneGeometry(2, 2)
    const tint = new InstancedBufferAttribute(new Float32Array(MOST * 4), 4).setUsage(DynamicDrawUsage)
    const shape = new InstancedBufferAttribute(new Float32Array(MOST * 2), 2).setUsage(DynamicDrawUsage)
    geometry.setAttribute('tint', tint)
    geometry.setAttribute('shape', shape)
    const mesh = new InstancedMesh(geometry, createMaterial(), MOST)
    mesh.name = 'surf-sparks'
    mesh.frustumCulled = false
    mesh.renderOrder = 2
    mesh.instanceMatrix.setUsage(DynamicDrawUsage)
    mesh.visible = false
    scene.add(mesh)

    let sparks: readonly Spark[] = []
    let linked = false
    let bits: Bit[] = []
    let nowMs = 0
    let used = 0
    let darkUntilMs = 0
    const random = createRandom(23)
    const matrix = new Matrix4()
    const place = new Vector3()
    const toEye = new Vector3()
    const size = new Vector3()
    const color = new Color()
    const turn = new Quaternion()
    const back = new Quaternion()
    const lean = new Quaternion()

    const put = (at: Vector3, radius: number, kind: number, of: Color, alpha: number, heat: number, thin = 1): void => {
        if (used >= MOST || alpha <= 0.01) {
            return
        }
        matrix.compose(at, turn, size.set(radius, radius * thin, 1))
        mesh.setMatrixAt(used, matrix)
        tint.setXYZW(used, of.r, of.g, of.b, alpha)
        shape.setXY(used, kind, heat)
        used += 1
    }

    return {
        show(next, link) {
            sparks = next
            linked = link
            mesh.visible = next.length > 0
        },
        clear() {
            bits = []
            darkUntilMs = 0
        },
        burst(spark, eye, velocity, heat) {
            // It is under the chin by now. The bits start ahead of the eye, on the side the spark was.
            const speed = Math.hypot(velocity.x, velocity.y, velocity.z) || 1
            const ahead = 150 / speed
            const count = spark.dare === null ? BITS_EACH : BITS_EACH * 2
            for (let i = 0; i < count; i += 1) {
                const thrown = 130 + random() * 260
                const around = random() * 2 * Math.PI
                const up = random() * 0.9 - 0.45
                bits.push({
                    at: new Vector3(
                        eye.x + velocity.x * ahead + clamp(spark.at.x - eye.x, -60, 60) * 0.5,
                        eye.y + velocity.y * ahead - 62,
                        eye.z + velocity.z * ahead + clamp(spark.at.z - eye.z, -60, 60) * 0.5,
                    ),
                    thrown: new Vector3(Math.cos(around) * thrown, up * thrown, Math.sin(around) * thrown),
                    velocity: new Vector3(velocity.x, velocity.y, velocity.z).multiplyScalar(0.86),
                    bornMs: nowMs + random() * 30,
                    color: spark.dare === null ? WARM.clone().lerp(WHITE, 0.3 + heat * 0.7) : ROSE,
                })
            }
        },
        snap(next, velocity) {
            darkUntilMs = nowMs + DARK_MS
            for (let i = Math.max(0, next - 1); i < next + SNAPS; i += 1) {
                const from = sparks[i]
                const to = sparks[i + 1]
                for (let bead = 0; from !== undefined && to !== undefined && bead < BEADS; bead += 1) {
                    const { x, y, z } = from.at
                    bits.push({
                        at: new Vector3(x, y, z).lerp(toEye.set(to.at.x, to.at.y, to.at.z), bead / BEADS),
                        thrown: new Vector3(random() * 80 - 40, -160 - random() * 260, random() * 80 - 40),
                        // Half the player's speed: they pass it as it falls, instead of leaving it behind at once.
                        velocity: new Vector3(velocity.x, 0, velocity.z).multiplyScalar(0.5),
                        bornMs: nowMs + random() * 90,
                        color: EMBER,
                    })
                }
            }
        },
        draw(camera, haul, heat, elapsedMs) {
            nowMs += elapsedMs
            if (!mesh.visible) {
                return
            }
            used = 0
            turn.copy(camera.quaternion)
            back.copy(camera.quaternion).invert()
            // Lamps, farthest first, so that near ones lie over them.
            const last = Math.min(sparks.length, haul.next + AHEAD)
            for (let i = last - 1; i >= haul.next; i -= 1) {
                const spark = sparks[i]
                if (spark === undefined || haul.taken[i] === true) {
                    continue
                }
                place.set(spark.at.x, spark.at.y, spark.at.z)
                const far = place.distanceTo(camera.position)
                // The last of them come up out of the fog, and the nearest is gone before it fills the picture.
                const alpha =
                    clamp((FAR - far) / 2500, 0, 1) *
                    clamp((haul.next + AHEAD - i) / 4, 0, 1) *
                    clamp((far - 40) / 90, 0, 1)
                const next = sparks[i + 1]
                if (linked && next !== undefined && i + 1 < last) {
                    color.copy(WARM).lerp(WHITE, heat)
                    for (let bead = 1; bead < BEADS; bead += 1) {
                        toEye.set(next.at.x, next.at.y, next.at.z)
                        toEye.lerpVectors(place, toEye, bead / BEADS)
                        const away = toEye.distanceTo(camera.position)
                        const lit = (0.12 + heat * 0.88) * alpha * clamp((away - 90) / 200, 0, 1)
                        put(toEye, Math.max(4 + heat * 7, away * (0.003 + heat * 0.005)), BEAD, color, lit, heat)
                    }
                }
                const radius = spark.dare === null ? Math.max(SIZE, far * LEAST) : Math.max(DARE_SIZE, far * DARE_LEAST)
                // Drawn a little nearer than it is, or the ramp would cut into it.
                toEye
                    .copy(camera.position)
                    .sub(place)
                    .setLength(Math.min(far * 0.5, radius))
                place.add(toEye)
                color.copy(spark.dare === null ? WARM : ROSE)
                if (linked) {
                    color.multiplyScalar((0.75 + heat * 0.6) * (nowMs < darkUntilMs ? 0.3 : 1))
                }
                if (spark.dare !== null) {
                    toEye.copy(place)
                    toEye.y += MAST * 0.5
                    // Gone by the time it would be in the way.
                    turn.copy(camera.quaternion).multiply(lean.setFromAxisAngle(FORWARD, Math.PI / 2))
                    const thin = Math.max(9, far * 0.009) / (MAST * 0.5)
                    put(toEye, MAST * 0.5, BEAD, color, alpha * clamp((far - 500) / 700, 0, 1), 0.9, thin)
                    turn.copy(camera.quaternion)
                }
                put(place, radius, spark.dare === null ? LAMP : DARE, color, alpha, heat)
            }
            bits = bits.filter((bit) => nowMs - bit.bornMs < BIT_MS)
            for (const bit of bits) {
                const age = (nowMs - bit.bornMs) / BIT_MS
                bit.at.addScaledVector(bit.velocity, elapsedMs / 1000).addScaledVector(bit.thrown, elapsedMs / 1000)
                // A streak along its own way across the picture, like the ones a grinder throws.
                const across = toEye.copy(bit.thrown).applyQuaternion(back)
                turn.copy(camera.quaternion).multiply(lean.setFromAxisAngle(FORWARD, Math.atan2(across.y, across.x)))
                put(
                    bit.at,
                    (bit.color === EMBER ? 26 : 15) * (1 - age * 0.5),
                    BEAD,
                    bit.color,
                    clamp(1.2 - age * 1.2, 0, 1),
                    1,
                    0.16,
                )
            }
            mesh.count = used
            mesh.instanceMatrix.needsUpdate = true
            tint.needsUpdate = true
            shape.needsUpdate = true
        },
    }
}
