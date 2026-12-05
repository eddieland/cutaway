import type { DataTexture, Texture } from 'three'
import {
    Fn,
    If,
    Loop,
    abs,
    float,
    floor,
    int,
    ivec2,
    max,
    min,
    mix,
    normalize,
    select,
    sqrt,
    texture,
    textureLoad,
    uniform,
    uv,
    vec2,
    vec3,
    vec4,
} from 'three/tsl'
import { MeshBasicNodeMaterial } from 'three/webgpu'
import type { Node } from 'three/webgpu'

import { BOUNCE_LIGHT } from '@cutaway/core'
import type { RayCamera } from '@cutaway/core'

/** Texels a box takes in the data texture: its least corner, its greatest, its color. */
export const BOX_TEXELS = 3
/** The data texture is this wide. */
export const BOXES_WIDTH_PX = 256

export interface OneRayMaterial {
    readonly material: MeshBasicNodeMaterial
    /** Point the rays: the camera, and the size of the picture being traced. */
    setCamera: (camera: RayCamera) => void
    /** The break-it switch: 1 keeps the nearest box, 0 keeps the last one asked. */
    readonly nearestWins: { value: number }
    /** 1 writes which box each pixel found instead of its color, for a capture to compare with script. */
    readonly showBox: { value: number }
}

/** Bright light squeezed into the screen's range, as the script does it. */
function squeeze(light: Node<'vec3'>): Node<'vec3'> {
    return light.div(light.add(1))
}

/**
 * technique.ts in the fragment stage: for every pixel of the picture, a ray from the eye, asked of every box in a
 * data texture, the nearest kept, and the color of what was found written out. The arithmetic that decides which
 * box wins is in the script's order, so that the two give the same answer for every pixel.
 *
 * The color is stored as its square root: the target holds bytes, and a dusk picture's dark end would band
 * otherwise. `createScreenMaterial` squares it again.
 */
export function createOneRayMaterial(boxes: DataTexture, count: number): OneRayMaterial {
    const eye = uniform(vec3(0, 0, 0))
    const forward = uniform(vec3(0, 0, -1))
    const right = uniform(vec3(1, 0, 0))
    const up = uniform(vec3(0, 1, 0))
    const size = uniform(vec2(1, 1))
    const nearestWins = uniform(1)
    const showBox = uniform(0)
    const { sun, sunColor, zenith, horizon } = BOUNCE_LIGHT

    const texel = (index: Node<'int'>): Node<'vec4'> =>
        textureLoad(boxes, ivec2(index.mod(int(BOXES_WIDTH_PX)), index.div(int(BOXES_WIDTH_PX))))

    const material = new MeshBasicNodeMaterial()
    material.name = 'one-ray-rays'
    material.fog = false
    material.fragmentNode = Fn(() => {
        // Step 1. The ray through this pixel, counted from the picture's top left.
        const px = floor(uv().x.mul(size.x)).toVar()
        const py = floor(float(1).sub(uv().y).mul(size.y)).toVar()
        const u = px.add(0.5).mul(float(2).div(size.x)).sub(1).toVar()
        const v = float(1)
            .sub(py.add(0.5).mul(float(2).div(size.y)))
            .toVar()
        const direction = forward.add(right.mul(u)).add(up.mul(v)).toVar()
        const inverse = vec3(1, 1, 1).div(direction).toVar()

        // Steps 2 and 3. Every box, and keep the nearest.
        const best = float(1e30).toVar()
        const found = int(-1).toVar()
        const box = int(0).toVar()
        Loop(count, () => {
            const low = texel(box.mul(int(BOX_TEXELS))).xyz
            const high = texel(box.mul(int(BOX_TEXELS)).add(int(1))).xyz
            const t0 = low.sub(eye).mul(inverse).toVar()
            const t1 = high.sub(eye).mul(inverse).toVar()
            const enter = min(t0, t1).toVar()
            const leave = max(t0, t1).toVar()
            const wayIn = max(max(enter.x, enter.y), enter.z).toVar()
            const wayOut = min(min(leave.x, leave.y), leave.z).toVar()
            const t = max(wayIn, 0).toVar()
            const hit = wayIn.lessThanEqual(wayOut).and(wayOut.greaterThanEqual(0))
            If(hit.and(t.lessThan(best).or(nearestWins.lessThan(0.5))), () => {
                best.assign(t)
                found.assign(box)
            })
            box.addAssign(int(1))
        })

        // Step 4. The color of what was found: the sky, unless a box was.
        const skyward = max(normalize(direction).y, 0)
        const color = squeeze(mix(vec3(...horizon), vec3(...zenith), skyward)).toVar()
        If(found.greaterThanEqual(int(0)), () => {
            const point = eye.add(direction.mul(best)).toVar()
            const toLow = abs(point.sub(texel(found.mul(int(BOX_TEXELS))).xyz)).toVar()
            const toHigh = abs(point.sub(texel(found.mul(int(BOX_TEXELS)).add(int(1))).xyz)).toVar()
            // The wall the point lies on is the one it is nearest to.
            const nearest = float(1e30).toVar()
            const normal = vec3(0, 1, 0).toVar()
            const walls: [Node<'float'>, Node<'float'>, number, number, number][] = [
                [toLow.x, toHigh.x, 1, 0, 0],
                [toLow.y, toHigh.y, 0, 1, 0],
                [toLow.z, toHigh.z, 0, 0, 1],
            ]
            for (const [low, high, x, y, z] of walls) {
                If(min(low, high).lessThan(nearest), () => {
                    nearest.assign(min(low, high))
                    normal.assign(vec3(x, y, z).mul(select(low.lessThan(high), float(-1), float(1))))
                })
            }
            const facing = max(normal.dot(vec3(...sun)), 0)
            const sky = mix(vec3(...horizon), vec3(...zenith), normal.y.mul(0.5).add(0.5))
            const light = vec3(...sunColor)
                .mul(facing)
                .add(sky)
            color.assign(squeeze(texel(found.mul(int(BOX_TEXELS)).add(int(2))).xyz.mul(light)))
        })

        // Which box, plus one, as three bytes: what a capture reads back.
        const code = found.add(int(1)).toVar()
        const asBytes = vec4(
            code.mod(int(256)).toFloat(),
            code.div(int(256)).mod(int(256)).toFloat(),
            code.div(int(65536)).toFloat(),
            255,
        ).div(255)
        return select(showBox.greaterThan(0.5), asBytes, vec4(sqrt(color), 1))
    })()

    return {
        material,
        nearestWins,
        showBox,
        setCamera(camera) {
            eye.value.set(...camera.eye)
            forward.value.set(...camera.forward)
            right.value.set(...camera.right)
            up.value.set(...camera.up)
            size.value.set(camera.widthPx, camera.heightPx)
        },
    }
}

/** The traced picture on the screen held in front of the camera: each traced pixel a flat square. */
export function createScreenMaterial(picture: Texture): MeshBasicNodeMaterial {
    const material = new MeshBasicNodeMaterial()
    material.name = 'one-ray-screen'
    // A target's first row is its top one, so v is turned over, as `ScaledFrame` does.
    const stored = texture(picture, uv().flipY()).rgb
    material.colorNode = vec4(stored.mul(stored), 1)
    material.fog = false
    return material
}

/** The boxes as the observer sees them: each wall in the one color a ray would find there. */
export function createBoxesMaterial(wallColor: Node<'vec3'>): MeshBasicNodeMaterial {
    const material = new MeshBasicNodeMaterial()
    material.name = 'one-ray-boxes'
    material.colorNode = vec4(wallColor, 1)
    material.fog = false
    return material
}
