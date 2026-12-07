import {
    abs,
    attribute,
    cameraPosition,
    dot,
    float,
    floor,
    length,
    max,
    mix,
    normalWorld,
    normalize,
    positionWorld,
    sin,
    smoothstep,
    vec2,
    vec3,
    vec4,
} from 'three/tsl'
import { MeshBasicNodeMaterial } from 'three/webgpu'
import type { Node } from 'three/webgpu'

import { fogged, lensMask } from '@cutaway/gfx'
import type { StageUniforms } from '@cutaway/gfx'

import { BAY_PITCH_M, LAMPS, SCREEN, STAND, WALL } from './layout.ts'

/** A floorboard is this wide and this long. */
const BOARD = { widthM: 0.16, lengthM: 2.4 } as const
/** The lamps' light, and the screens': warm from above, cool from the wall. */
const WARM = vec3(1, 0.86, 0.68)
const COOL = vec3(0.5, 0.66, 1)

/** A number from 0 to 1 that looks random and is the same for the same `seed`. */
function scatter(seed: Node<'float'>): Node<'float'> {
    return sin(seed.mul(12.9898)).mul(43_758.5453).fract()
}

/** Fold a world x into the nearest bay: 0 at that bay's middle. */
function fold(x: Node<'float'>): Node<'float'> {
    return x
        .add(BAY_PITCH_M * 8.5)
        .mod(BAY_PITCH_M)
        .sub(BAY_PITCH_M / 2)
}

/**
 * One lamp on the rail: how much of its light reaches the point `p` on a surface facing `n`. A cone of light
 * around the line from the lamp to what it is aimed at, soft at the edge, weaker with the square of the distance.
 */
function lamp(
    p: Node<'vec3'>,
    n: Node<'vec3'>,
    aim: Node<'vec3'>,
    innerCos: number,
    outerCos: number,
    power: number,
): Node<'float'> {
    const from = vec3(0, LAMPS.y, LAMPS.z)
    const toLamp = from.sub(p)
    const away = length(toLamp)
    const direction = toLamp.div(away)
    const cone = smoothstep(outerCos, innerCos, dot(direction, normalize(from.sub(aim))))
    return cone
        .mul(max(dot(n, direction), 0))
        .mul(power)
        .div(away.mul(away))
}

/**
 * The light that reaches a point of the hall on a surface facing `n`: the bay's two lamps overhead (one on the
 * plinth, one washing the wall), the glow of its screen, and a little light from everywhere. Every bay is lit the
 * same way, so the point is first folded into one bay. The worlds on the plinths are lit by this too.
 */
export function lightArriving(world: Node<'vec3'>, n: Node<'vec3'>): Node<'vec3'> {
    const p = vec3(fold(world.x), world.y, world.z)
    const onPlinth = lamp(p, n, vec3(0, STAND.heightM, STAND.z), 0.95, 0.8, 46)
    const onWall = lamp(p, n, vec3(0, SCREEN.centerY + 0.6, WALL.z), 0.93, 0.74, 22)
    const toScreen = vec3(0, SCREEN.centerY, SCREEN.z).sub(p)
    const screenAway = length(toScreen)
    const screenDirection = toScreen.div(screenAway)
    // A screen shines forwards only, and most straight ahead.
    const glow = max(dot(n, screenDirection), 0)
        .mul(max(screenDirection.z.negate(), 0))
        .mul(5)
        .div(screenAway.mul(screenAway).add(1))
    const everywhere = mix(vec3(0.035, 0.03, 0.028), vec3(0.05, 0.058, 0.075), n.y.mul(0.5).add(0.5))
    return WARM.mul(onPlinth.add(onWall)).add(COOL.mul(glow)).add(everywhere)
}

/**
 * The gallery's surfaces and its light (`lightArriving`). The floor is boards, polished enough to show the screens
 * in it; that reflection is a ray from the eye bounced off the floor and tested against the screen's rectangle.
 * No shadow maps: the dark under the plinth is drawn where it is known to be.
 */
export function createHallMaterial(stage: StageUniforms): MeshBasicNodeMaterial {
    const material = new MeshBasicNodeMaterial()
    const n = normalize(normalWorld)
    const p = vec3(fold(positionWorld.x), positionWorld.y, positionWorld.z)
    const isFloor = smoothstep(0.5, 0.9, n.y).mul(float(1).sub(smoothstep(0.01, 0.05, positionWorld.y)))

    // ----- What the surface is: its paint, or for the floor, boards -----
    const row = floor(positionWorld.z.div(BOARD.widthM))
    const along = positionWorld.x.div(BOARD.lengthM).add(scatter(row))
    const board = row.mul(7.31).add(floor(along))
    const inBoard = vec2(positionWorld.z.div(BOARD.widthM).fract(), along.fract())
    const seam = smoothstep(0, 0.05, inBoard.x).mul(smoothstep(0, 0.004, inBoard.y))
    const wood = mix(vec3(0.085, 0.052, 0.032), vec3(0.17, 0.11, 0.07), scatter(board)).mul(mix(0.35, 1, seam))
    const paint = mix(attribute('color', 'vec3'), wood, isFloor)

    // ----- The dark where light cannot get: round the plinth's foot, and where the wall meets the floor -----
    const fromPlinth = vec2(abs(p.x), abs(p.z.sub(STAND.z))).sub(STAND.halfM)
    const outside = length(max(fromPlinth, 0))
    const atFoot = mix(0.35, 1, smoothstep(0, 0.9, outside))
    const atWall = mix(0.55, 1, smoothstep(0, 0.7, positionWorld.z.sub(WALL.z)))
    const hidden = mix(float(1), atFoot.mul(atWall), isFloor)

    const arriving = lightArriving(positionWorld, n).mul(hidden)
    const matte = paint.mul(arriving)

    // ----- The polish: the screen seen in the floor -----
    const view = normalize(positionWorld.sub(cameraPosition))
    const bounced = vec3(view.x, view.y.negate(), view.z)
    const reach = float(SCREEN.z).sub(positionWorld.z).div(bounced.z.min(-0.0001))
    const hit = positionWorld.add(bounced.mul(reach))
    // The further the bounce travels, the more the boards blur it.
    const blur = reach.mul(0.12).add(0.1)
    const insideX = float(1).sub(smoothstep(SCREEN.widthM / 2, blur.add(SCREEN.widthM / 2), abs(fold(hit.x))))
    const insideY = float(1).sub(
        smoothstep(SCREEN.heightM / 2, blur.add(SCREEN.heightM / 2), abs(hit.y.sub(SCREEN.centerY))),
    )
    const facing = smoothstep(0, 0.05, bounced.z.negate())
    // The plinth stands between some of the floor and the screen: where the bounce meets its front, it stops.
    const plinthFrontZ = STAND.z + STAND.halfM
    const toFront = float(plinthFrontZ).sub(positionWorld.z).div(bounced.z.min(-0.0001))
    const atFront = positionWorld.add(bounced.mul(toFront))
    const blocked = float(1)
        .sub(smoothstep(STAND.halfM - 0.1, STAND.halfM + 0.1, abs(fold(atFront.x))))
        .mul(float(1).sub(smoothstep(STAND.heightM - 0.1, STAND.heightM + 0.1, atFront.y)))
        .mul(smoothstep(0, 0.1, positionWorld.z.sub(plinthFrontZ)))
    // Glancing looks reflect more: that is all of what makes a floor look wet from far away.
    const glancing = float(1).sub(abs(view.y)).pow(3).mul(0.3).add(0.03)
    const seen = insideX.mul(insideY).mul(facing).mul(float(1).sub(blocked))
    const mirrored = COOL.mul(
        seen
            .mul(glancing)
            .mul(isFloor)
            .mul(mix(0.6, 1, seam)),
    )

    const drawn = matte.add(mirrored)
    const dimmed = mix(drawn, drawn.mul(0.5), lensMask(stage))
    material.colorNode = vec4(fogged(stage, dimmed, positionWorld), 1)
    material.fog = false
    return material
}
