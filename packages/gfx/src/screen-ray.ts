import { Vector3 } from 'three'
import type { PerspectiveCamera } from 'three'

const eye = new Vector3()
const ray = new Vector3()

/**
 * The line of sight through a point on screen, for picking what a tap landed on: origin then direction, six
 * numbers into `out`. `ndc` runs -1..1, y up.
 */
export function screenRay(camera: PerspectiveCamera, ndcX: number, ndcY: number, out: Float32Array): void {
    eye.setFromMatrixPosition(camera.matrixWorld)
    ray.set(ndcX, ndcY, 0.5).unproject(camera).sub(eye).normalize()
    out[0] = eye.x
    out[1] = eye.y
    out[2] = eye.z
    out[3] = ray.x
    out[4] = ray.y
    out[5] = ray.z
}
