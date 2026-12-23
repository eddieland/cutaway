import type { DataTexture } from 'three'
import {
    abs,
    attribute,
    clamp,
    cos,
    float,
    fract,
    instanceIndex,
    ivec2,
    mix,
    normalGeometry,
    positionGeometry,
    select,
    sin,
    step,
    storage,
    textureLoad,
    uint,
    uniform,
    vec3,
    vec4,
} from 'three/tsl'
import { MeshBasicNodeMaterial } from 'three/webgpu'
import type { Node, StorageBufferAttribute } from 'three/webgpu'

import type { DriverStep } from './driver-step.tsl.ts'
import { lensMask, lit, swatch } from './stage.tsl.ts'
import type { StageUniforms } from './stage.tsl.ts'

export interface CarUniforms {
    /** How much larger than life a car is drawn, so that it can be seen from across the track. */
    readonly size: { value: number }
    /** And the watched car, number 0. */
    readonly watchedSize: { value: number }
}

/** A family's color: neighbors in number are far apart in hue. */
function familyCoat(family: Node<'float'>): Node<'vec3'> {
    const hue = fract(family.mul(0.618_034).add(0.08))
    const pure = clamp(
        abs(
            fract(vec3(hue, hue.add(2 / 3), hue.add(1 / 3)))
                .mul(6)
                .sub(3),
        ).sub(1),
        0,
        1,
    )
    return mix(vec3(1, 0.98, 0.95), pure, 0.82)
}

function carMaterial(
    stage: StageUniforms,
    car: { x: Node<'float'>; z: Node<'float'>; heading: Node<'float'>; family: Node<'float'>; crashed: Node<'float'> },
): { material: MeshBasicNodeMaterial; uniforms: CarUniforms } {
    const material = new MeshBasicNodeMaterial()
    const size = uniform(1)
    const watchedSize = uniform(1)
    const c = cos(car.heading).toVar()
    const s = sin(car.heading).toVar()
    const turned = (v: Node<'vec3'>): Node<'vec3'> => vec3(v.x.mul(c).sub(v.z.mul(s)), v.y, v.x.mul(s).add(v.z.mul(c)))
    // A wreck lies flat, under the cars still going, and a little smaller.
    const scale = mix(select(instanceIndex.equal(uint(0)), watchedSize, size), size.mul(0.8), car.crashed)
    const squash = vec3(1, mix(float(1), float(0.25), car.crashed), 1)
    material.positionNode = turned(positionGeometry.mul(squash).mul(scale)).add(vec3(car.x, 0.05, car.z))

    const normal = turned(normalGeometry).toVarying()
    const paint = attribute<'float'>('paint', 'float').toVarying()
    const coat = familyCoat(car.family).toVarying()
    const wrecked = car.crashed.toVarying()
    const painted = mix(mix(coat, swatch(0x1b1830), step(0.5, paint)), swatch(0xfff4e6), step(1.5, paint))
    const shaded = lit(stage, painted, normal).mul(0.92)
    const gone = mix(swatch(0x1e1a38), coat, 0.16)
    const color = mix(shaded, gone, wrecked)
    // Under the Lens the cars dim, so that the distances they steer by can be read.
    material.colorNode = vec4(mix(color, color.mul(0.55), lensMask(stage)), 1)
    material.fog = false
    return { material, uniforms: { size, watchedSize } }
}

/** Script's cars: texel N is x, z, heading, and the family times two, plus one for a wreck. */
export function createTextureCarMaterial(stage: StageUniforms, cars: DataTexture, width: number) {
    const w = uint(width)
    const texel = textureLoad(cars, ivec2(instanceIndex.mod(w).toInt(), instanceIndex.div(w).toInt())).toVar()
    const half = texel.w.mul(0.5)
    return carMaterial(stage, {
        x: texel.x,
        z: texel.y,
        heading: texel.z,
        family: half.floor(),
        crashed: step(0.25, half.fract()),
    })
}

/** The GPU's cars, read from the buffers `createDriverStep` writes. */
export function createStorageCarMaterial(stage: StageUniforms, gpu: DriverStep, families: StorageBufferAttribute) {
    const car = storage(gpu.cars, 'vec4', gpu.capacity).toReadOnly().element(instanceIndex).toVar()
    const run = storage(gpu.runs, 'vec4', gpu.capacity).toReadOnly().element(instanceIndex)
    const family = storage(families, 'uint', gpu.capacity).toReadOnly().element(instanceIndex)
    return carMaterial(stage, { x: car.x, z: car.y, heading: car.z, family: family.toFloat(), crashed: run.z })
}
