/**
 * Should this chunk be drawn? A deliberately crude view test, for exhibits whose lesson is
 * elsewhere: a chunk is drawn when its centre is within `viewM` and inside a cone around
 * the view direction, widened by the chunk's own half-diagonal. (E02 does this properly,
 * per object, with six planes.)
 *
 * `(dxM, dzM)` is the chunk centre relative to the camera; `(dirX, dirZ)` a unit vector.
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
    // Distance from the chunk centre to the cone's surface: outside if the centre is further
    // than its own half-diagonal beyond the edge of the cone.
    const along = dxM * dirX + dzM * dirZ
    const across = Math.abs(dxM * dirZ - dzM * dirX)
    return across * cosHalfAngle - along * sinHalfAngle <= halfDiagonalM
}
