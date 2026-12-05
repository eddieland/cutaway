import type { DataTexture, Texture } from 'three'
import {
    Break,
    Fn,
    If,
    Loop,
    abs,
    float,
    floor,
    int,
    ivec2,
    max,
    mix,
    normalize,
    select,
    sqrt,
    texture,
    textureLoad,
    uint,
    uniform,
    uv,
    vec2,
    vec3,
    vec4,
} from 'three/tsl'
import { MeshBasicNodeMaterial } from 'three/webgpu'
import type { Node, TextureNode } from 'three/webgpu'

import {
    BOUNCE_LIGHT,
    GUESS_SIDE,
    PALETTE,
    PATH_EXPOSURE,
    PATH_MAX_BOUNCES,
    RAY_NODE_TEXELS,
    WALK_MAX_STEPS,
} from '@cutaway/core'
import type { RayCamera, SunSettings } from '@cutaway/core'

import { createTreeWalk, scramble, signed, squeeze } from './ray-town.tsl.ts'
import { swatch } from './stage.tsl.ts'

export interface PathMaterial {
    readonly material: MeshBasicNodeMaterial
    setCamera: (camera: RayCamera) => void
    /** The sun's width, the surface offset and the step limit, from the settings script uses. */
    setSun: (settings: SunSettings) => void
    /** Which path of each pixel this draw traces, and how many times a path may leave a surface. */
    readonly sample: { value: number }
    readonly bounces: { value: number }
    /** The average so far, and the share of the result that is this draw's path: 1 keeps only the new one. */
    readonly previous: TextureNode
    readonly weight: { value: number }
    /** 1: write which boxes each pixel's path landed on as bytes, for a check. */
    readonly showCode: { value: number }
}

/**
 * `core/ray-path.ts` in the fragment stage: one path for every pixel, a draw (docs/ROADMAP.md, Track R, E5.9). The
 * path's rays are the script's to the last bit: the same hashes, the same table of directions read as the same
 * floats, the same sums in the same order. Its light is added up in 32-bit floats where script uses 64, so the
 * colors agree closely and the boxes exactly.
 *
 * The draw writes the average of the paths so far: `previous` mixed with this path's light by `weight`. Alpha is
 * the share of paths one of whose walks was cut off.
 */
export function createPathMaterial(
    tree: DataTexture,
    colors: DataTexture,
    guesses: DataTexture,
    widthPx: number,
    nodeCount: number,
    settings: SunSettings,
    blank: Texture,
): PathMaterial {
    const eye = uniform(vec3(0, 0, 0))
    const forward = uniform(vec3(0, 0, -1))
    const right = uniform(vec3(1, 0, 0))
    const up = uniform(vec3(0, 1, 0))
    const size = uniform(vec2(1, 1))
    const sunHalfWidth = uniform(0)
    const offsetM = uniform(0.01)
    const stepLimit = uniform(WALK_MAX_STEPS)
    const sample = uniform(0)
    const bounces = uniform(1)
    const weight = uniform(1)
    const showCode = uniform(0)
    const previous = texture(blank)
    const sun = vec3(...settings.sun)
    const across = vec3(...settings.across)
    const along = vec3(...settings.along)
    const { sunColor, zenith, horizon } = BOUNCE_LIGHT

    const { texel, walk } = createTreeWalk(tree, widthPx, nodeCount, stepLimit)

    const material = new MeshBasicNodeMaterial()
    material.name = 'ray-path'
    material.fog = false
    material.fragmentNode = Fn(() => {
        const px = floor(uv().x.mul(size.x)).toVar()
        const py = floor(float(1).sub(uv().y).mul(size.y)).toVar()
        const u = px.add(0.5).mul(float(2).div(size.x)).sub(1).toVar()
        const v = float(1)
            .sub(py.add(0.5).mul(float(2).div(size.y)))
            .toVar()
        const origin = vec3(eye).toVar()
        const direction = forward.add(right.mul(u)).add(up.mul(v)).toVar()
        const light = vec3(0, 0, 0).toVar()
        // How much of the light found from here on reaches the camera: each surface on the way keeps some.
        const through = vec3(1, 1, 1).toVar()
        const ranOut = int(0).toVar()
        // For the check: the boxes of the first two landings, one more than each, and whether each saw the sun.
        const boxes = ivec2(0, 0).toVar()
        const lit = ivec2(0, 0).toVar()

        const bounce = int(0).toVar()
        Loop(PATH_MAX_BOUNCES + 1, () => {
            If(bounce.toFloat().greaterThan(bounces), () => {
                Break()
            })
            const landed = walk(origin, direction, false)
            ranOut.addAssign(landed.ranOut)
            If(landed.found.lessThan(int(0)), () => {
                // The sky: the path ends, with the sky's light.
                const skyward = sqrt(max(normalize(direction).y, 0))
                light.addAssign(through.mul(mix(vec3(...horizon), vec3(...zenith), skyward)))
                Break()
            })
            const low = texel(landed.found.mul(int(RAY_NODE_TEXELS))).toVar()
            const high = texel(landed.found.mul(int(RAY_NODE_TEXELS)).add(int(1))).toVar()
            const box = high.w.toInt().toVar()

            // Where the ray landed, and the wall it landed on: the one the point is nearest to.
            const point = origin.add(direction.mul(landed.best)).toVar()
            const toLow = abs(point.sub(low.xyz)).toVar()
            const toHigh = abs(point.sub(high.xyz)).toVar()
            const nearest = float(1e30).toVar()
            const normal = vec3(0, 0, 0).toVar()
            const walls: [Node<'float'>, number, number, number][] = [
                [toLow.x, -1, 0, 0],
                [toHigh.x, 1, 0, 0],
                [toLow.y, 0, -1, 0],
                [toHigh.y, 0, 1, 0],
                [toLow.z, 0, 0, -1],
                [toHigh.z, 0, 0, 1],
            ]
            for (const [distance, x, y, z] of walls) {
                If(distance.lessThan(nearest), () => {
                    nearest.assign(distance)
                    normal.assign(vec3(x, y, z))
                })
            }
            const start = point.add(normal.mul(offsetM)).toVar()

            // Ask the sun, at a point of it this path's own hash picks.
            const seed = sample.toUint().mul(uint(8)).add(bounce.toUint()).add(uint(1))
            const h0 = scramble(
                scramble(scramble(seed.bitXor(uint(0x9e3779b9))).bitXor(px.toUint())).bitXor(py.toUint()),
            ).toVar()
            const h1 = scramble(h0.add(uint(0x9e3779b9))).toVar()
            const a = signed(h0).mul(sunHalfWidth).toVar()
            const c = signed(h1).mul(sunHalfWidth).toVar()
            const toSun = sun.add(across.mul(a)).add(along.mul(c)).toVar()
            const shadow = walk(start, toSun, true)
            ranOut.addAssign(shadow.ranOut)
            const reached = shadow.found.lessThan(int(0))
            const own = textureLoad(colors, ivec2(box.mod(int(widthPx)), box.div(int(widthPx)))).xyz.toVar()
            If(reached, () => {
                const sunlight = vec3(...sunColor).mul(max(normal.dot(sun), 0).div(Math.PI))
                light.addAssign(through.mul(own).mul(sunlight))
            })
            through.mulAssign(own)
            If(bounce.equal(int(0)), () => {
                boxes.x.assign(box.add(int(1)))
                lit.x.assign(select(reached, int(1), int(0)))
            })
            If(bounce.equal(int(1)), () => {
                boxes.y.assign(box.add(int(1)))
                lit.y.assign(select(reached, int(1), int(0)))
            })

            // Go again: a direction from the table, with the table's +z turned onto this wall.
            const pick = scramble(h1.add(uint(0x9e3779b9))).toVar()
            const side = uint(GUESS_SIDE)
            const guess = textureLoad(
                guesses,
                ivec2(pick.mod(side).toInt(), pick.div(side).mod(side).toInt()),
            ).xyz.toVar()
            const along0 = select(
                abs(normal.x).greaterThan(0.5),
                vec3(0, guess.x, guess.y),
                select(abs(normal.y).greaterThan(0.5), vec3(guess.y, 0, guess.x), vec3(guess.x, guess.y, 0)),
            )
            direction.assign(normal.mul(guess.z).add(along0))
            origin.assign(start)
            bounce.addAssign(int(1))
        })

        const cut = select(ranOut.greaterThan(int(0)), float(1), float(0))
        const old = textureLoad(previous, ivec2(px.toInt(), py.toInt()))
        const picture = mix(old, vec4(light, cut), weight).toVar()
        If(showCode.greaterThan(0.5), () => {
            const capped = select(ranOut.lessThan(int(15)), ranOut, int(15))
            picture.assign(
                vec4(
                    boxes.y.mod(int(256)).toFloat(),
                    boxes.y.div(int(256)).toFloat(),
                    boxes.x.mod(int(256)).toFloat(),
                    lit.x
                        .add(lit.y.mul(int(2)))
                        .add(capped.mul(int(16)))
                        .toFloat(),
                ).div(255),
            )
        })
        return picture
    })()

    return {
        material,
        setCamera(camera) {
            eye.value.set(...camera.eye)
            forward.value.set(...camera.forward)
            right.value.set(...camera.right)
            up.value.set(...camera.up)
            size.value.set(camera.widthPx, camera.heightPx)
        },
        setSun(next) {
            sunHalfWidth.value = next.sunHalfWidth
            offsetM.value = next.offsetM
            stepLimit.value = next.maxSteps
        },
        sample,
        bounces,
        previous,
        weight,
        showCode,
    }
}

/** Light as the screen shows it. */
const shown = (light: Node<'vec3'>): Node<'vec3'> => squeeze(light.mul(PATH_EXPOSURE))

export interface PathShowMaterials {
    /** The two averages as one picture of bytes, the square root of its color, as `TraceFrame` holds one. */
    readonly show: MeshBasicNodeMaterial
    /** How far apart the two averages are, pixel by pixel: red is the difference in brightness, green a cut-off. */
    readonly apart: MeshBasicNodeMaterial
    readonly even: TextureNode
    readonly odd: TextureNode
    /** The share of the picture each average is. */
    readonly shares: { value: { set: (x: number, y: number) => unknown } }
    /** The picture's size in pixels: a cut-off pixel is hatched by the pixel. */
    readonly size: { value: { set: (x: number, y: number) => unknown } }
}

/**
 * The two materials that read a path tracer's averages: the even-numbered paths' and the odd-numbered ones'. Shown,
 * they are one picture. Compared, they are a measure of the noise left that needs no finished picture to compare
 * with: two averages of different paths differ by as much as either is still wrong.
 */
export function createPathShowMaterials(blank: Texture): PathShowMaterials {
    const even = texture(blank)
    const odd = texture(blank)
    const shares = uniform(vec2(1, 0))
    const size = uniform(vec2(1, 1))

    const show = new MeshBasicNodeMaterial()
    show.name = 'ray-path-show'
    show.fog = false
    show.fragmentNode = Fn(() => {
        const at = uv().flipY()
        const px = floor(uv().x.mul(size.x))
        const py = floor(float(1).sub(uv().y).mul(size.y))
        const both = texture(even, at).mul(shares.x).add(texture(odd, at).mul(shares.y)).toVar()
        const color = shown(both.rgb).toVar()
        // A walk that ran out of steps is not hidden: its pixel is hatched (track rule 3).
        If(both.a.greaterThan(0), () => {
            const stripe = px.add(py).mod(4).lessThan(2)
            color.assign(select(stripe, swatch(PALETTE.falsePositive.hex), vec3(0.02, 0.02, 0.02)))
        })
        return vec4(sqrt(color), 1)
    })()

    const apart = new MeshBasicNodeMaterial()
    apart.name = 'ray-path-apart'
    apart.fog = false
    apart.fragmentNode = Fn(() => {
        const first = texture(even, uv()).toVar()
        const second = texture(odd, uv()).toVar()
        const weights = vec3(0.2126, 0.7152, 0.0722)
        const difference = abs(shown(first.rgb).dot(weights).sub(shown(second.rgb).dot(weights)))
        return vec4(difference, select(first.a.add(second.a).greaterThan(0), float(1), float(0)), 0, 1)
    })()

    return {
        show,
        apart,
        even,
        odd,
        shares,
        size,
    }
}
