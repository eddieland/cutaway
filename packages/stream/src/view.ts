/**
 * Should this chunk be drawn? A deliberately crude view test, for exhibits whose lesson is
 * elsewhere: a chunk is drawn when its center is within `viewM` and inside a cone around
 * the view direction, widened by the chunk's own half-diagonal. (E2.2 does this properly,
 * per object, with six planes.)
 *
 * `(dxM, dzM)` is the chunk center relative to the camera; `(dirX, dirZ)` a unit vector.
 */
export function chunkInView(
    dxM: number,
    dzM: number,
    dirX: number,
    dirZ: number,
    viewM: number,
    halfDiagonalM: number,
    cosHalfAngle: number,
    sinHalfAngle: number,
): boolean {
    const distance = Math.hypot(dxM, dzM)
    if (distance > viewM + halfDiagonalM) {
        return false
    }
    if (distance <= halfDiagonalM * 2) {
        return true
    }
    // Distance from the chunk center to the cone's surface: outside if the center is further
    // than its own half-diagonal beyond the edge of the cone.
    const along = dxM * dirX + dzM * dirZ
    const across = Math.abs(dxM * dirZ - dzM * dirX)
    return across * cosHalfAngle - along * sinHalfAngle <= halfDiagonalM
}
