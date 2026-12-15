import assert from 'node:assert/strict'
import { test } from 'node:test'
import { gunzipSync } from 'node:zlib'

import {
    CUT_NEAR_M,
    extractPlanes,
    lookAt,
    mat4,
    multiply,
    parseCutIsland,
    perspective,
    pixelsPerRadian,
} from '@cutaway/core'

import { bakeCut } from '../../../tools/bake/src/cut.ts'
import {
    DISTANCE_STEPS,
    FOV_DEG,
    HILL_PITCH_RAD,
    distanceAtStep,
    farDistanceM,
    hillDistanceM,
    stepAtDistance,
    wholeIslandDistanceM,
} from './pose.ts'
import { countClusters, groundHeightM, nearestGroundM, pickOneLevel } from './technique.ts'
import type { CutCounts, CutView } from './technique.ts'

// ---------------------------------------------------------------------------------------------------------------
// The lesson's last step asks the visitor to back away until one model of the whole island draws no more than
// the clusters do. Whether the "Distance" control reaches that far is a matter of this island's errors and of the
// screen, so it is counted here on the island the exhibit ships: the bake's own, made once for the file (a few
// seconds), with the frame's arithmetic from index.ts.
// ---------------------------------------------------------------------------------------------------------------

const { manifest, files } = await bakeCut()
const wire = files.get(manifest.file)
assert.ok(wire !== undefined)
const bytes = gunzipSync(wire)
const island = parseCutIsland(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), manifest)
const side = Math.sqrt(manifest.vertexCount) - 1
const chainErrorsM = Float32Array.from(manifest.chain, (level) => level.errorM)
const centerY = groundHeightM(island.positions, side, 0, 0)

const FOV_RAD = (FOV_DEG * Math.PI) / 180
/** The lesson sets the allowed error to this on its last step. */
const ALLOWED_PX = 1
/** Phones upright and on their side, the capture's desktop, a laptop and two monitors. */
const SCREENS = [
    [390, 844],
    [844, 390],
    [960, 540],
    [1440, 900],
    [1920, 1080],
    [2560, 1440],
] as const
const YAWS = [0, 0.6, 1.3, 2.4, 3, 3.927, 4.712, 5.6]

const counts: CutCounts = {
    drawn: 0,
    outside: 0,
    facingAway: 0,
    triangles: 0,
    levels: 0,
    oneLevelTriangles: 0,
    outOfStep: 0,
}
const view: CutView = {
    planes: new Float32Array(24),
    eye: new Float32Array(3),
    scale: 1,
    levelPerPart: true,
    together: true,
    level: 0,
}
const projection = mat4()
const lookFrom = mat4()
const viewProjection = mat4()

/** What the last gate reads, as a frame works it out: the clusters' triangles and the one model's. */
function atDistance(
    widthPx: number,
    heightPx: number,
    yawRad: number,
    distanceM: number,
    farPlaneM: number,
): { drawn: number; oneModel: number } {
    // The orbit's eye: round the island's center at the hill's pitch.
    const level = Math.cos(HILL_PITCH_RAD) * distanceM
    const eyeX = Math.sin(yawRad) * level
    const eyeY = centerY + Math.sin(HILL_PITCH_RAD) * distanceM
    const eyeZ = Math.cos(yawRad) * level
    perspective(projection, FOV_RAD, widthPx / heightPx, CUT_NEAR_M, farPlaneM, true)
    lookAt(lookFrom, eyeX, eyeY, eyeZ, 0, centerY, 0)
    extractPlanes(multiply(viewProjection, projection, lookFrom), true, view.planes)
    view.eye[0] = eyeX
    view.eye[1] = eyeY
    view.eye[2] = eyeZ
    const perRadian = pixelsPerRadian(heightPx, FOV_RAD)
    view.scale = perRadian / ALLOWED_PX
    countClusters(island.bounds, island.clusters, manifest.clusterCount, view, counts)
    const nearestM = nearestGroundM(island.positions, side, view.eye)
    const chainLevel = pickOneLevel(chainErrorsM, perRadian, nearestM, ALLOWED_PX, 0, 0)
    return { drawn: counts.triangles, oneModel: manifest.chain[chainLevel]?.triangles ?? 0 }
}

/** The first position of the control, from `fromStep` up to `toStep`, where the gate is met; -1 if none is. */
function firstMet(
    widthPx: number,
    heightPx: number,
    yawRad: number,
    farM: number,
    fromStep: number,
    toStep: number,
): number {
    // index.ts's far plane: past the island's far corner from the far end.
    const farPlaneM = Math.max(600, Math.ceil(farM + manifest.sizeM))
    for (let step = fromStep; step <= toStep; step++) {
        const { drawn, oneModel } = atDistance(widthPx, heightPx, yawRad, distanceAtStep(step, farM), farPlaneM)
        if (drawn > 0 && oneModel <= drawn) {
            return step
        }
    }
    return -1
}

test('on every screen, backing away along Distance reaches where one model of the island does as well', () => {
    for (const [widthPx, heightPx] of SCREENS) {
        const aspect = widthPx / heightPx
        const farM = farDistanceM(manifest.sizeM, aspect, heightPx)
        const hillStep = stepAtDistance(hillDistanceM(aspect), farM)
        for (const yawRad of YAWS) {
            const where = `${widthPx} by ${heightPx}, yaw ${yawRad}`
            const met = firstMet(widthPx, heightPx, yawRad, farM, hillStep, DISTANCE_STEPS)
            assert.notEqual(met, -1, `${where}: never met, out to ${Math.round(farM)} m`)
            // And not where the camera starts: the step has something to ask for.
            assert.ok(met > hillStep, `${where}: met at the hill`)
            // Between there and the far end the clusters pull ahead again on some sides. Not at the far end
            // itself: a visitor who goes straight to it finds the caption true whichever way the camera faces.
            const atEnd = firstMet(widthPx, heightPx, yawRad, farM, DISTANCE_STEPS, DISTANCE_STEPS)
            assert.equal(atEnd, DISTANCE_STEPS, `${where}: not met at the far end`)
        }
    }
})

test('the whole island in view and half again is not far enough on a tall canvas: the far end follows height', () => {
    // The far end as the screen's shape alone would put it: 273 m on any landscape canvas. At 1,080 px of height
    // an error covers a pixel from twice as far as at 540 px, and the clusters are still ahead at 273 m.
    const [widthPx, heightPx] = [1920, 1080]
    const byShapeM = wholeIslandDistanceM(manifest.sizeM, widthPx / heightPx) * 1.5
    assert.ok(farDistanceM(manifest.sizeM, widthPx / heightPx, heightPx) > byShapeM)
    for (const yawRad of YAWS) {
        assert.equal(firstMet(widthPx, heightPx, yawRad, byShapeM, 0, DISTANCE_STEPS), -1, `yaw ${yawRad}`)
    }
})

test('nor is half a meter a pixel: there the clusters are ahead again from some sides', () => {
    // Where the model first catches up is not where it stays caught up: its next step down, to 2,048 triangles,
    // comes later than the clusters' own. At 540 m on a canvas 1,080 px tall the model still draws 4,095.
    const [widthPx, heightPx] = [1920, 1080]
    const farPlaneM = 600 + manifest.sizeM
    let ahead = 0
    for (const yawRad of YAWS) {
        const { drawn, oneModel } = atDistance(widthPx, heightPx, yawRad, 0.5 * heightPx, farPlaneM)
        ahead += oneModel > drawn ? 1 : 0
    }
    assert.ok(ahead > 0)
})
