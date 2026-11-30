/**
 * Just enough 4x4 matrix maths to build a camera without a graphics library, so culling can
 * be tested in plain Node. Column-major, the same layout as three's `Matrix4.elements`:
 * element (row r, column c) lives at index c * 4 + r.
 */
export type Mat4 = Float32Array

export function mat4(): Mat4 {
    const m = new Float32Array(16)
    m[0] = m[5] = m[10] = m[15] = 1
    return m
}

/**
 * Perspective projection looking down -Z. `zeroToOne` picks the clip-space depth range:
 * WebGPU maps near..far to 0..1, WebGL to -1..1. The frustum planes differ between the two.
 */
export function perspective(
    out: Mat4,
    fovYRad: number,
    aspect: number,
    nearM: number,
    farM: number,
    zeroToOne: boolean,
): Mat4 {
    const f = 1 / Math.tan(fovYRad / 2)
    out.fill(0)
    out[0] = f / aspect
    out[5] = f
    out[11] = -1
    if (zeroToOne) {
        out[10] = farM / (nearM - farM)
        out[14] = (farM * nearM) / (nearM - farM)
    } else {
        out[10] = (farM + nearM) / (nearM - farM)
        out[14] = (2 * farM * nearM) / (nearM - farM)
    }
    return out
}

/** View matrix (world to camera) for an eye at `eye` looking at `target`, Y up. */
export function lookAt(
    out: Mat4,
    eyeX: number,
    eyeY: number,
    eyeZ: number,
    targetX: number,
    targetY: number,
    targetZ: number,
): Mat4 {
    let zx = eyeX - targetX
    let zy = eyeY - targetY
    let zz = eyeZ - targetZ
    const zl = Math.hypot(zx, zy, zz) || 1
    zx /= zl
    zy /= zl
    zz /= zl
    // x = up × z, with up = (0, 1, 0)
    let xx = zz
    let xz = -zx
    const xl = Math.hypot(xx, xz) || 1
    xx /= xl
    xz /= xl
    // y = z × x
    const yx = zy * xz
    const yy = zz * xx - zx * xz
    const yz = -zy * xx
    out[0] = xx
    out[1] = yx
    out[2] = zx
    out[3] = 0
    out[4] = 0
    out[5] = yy
    out[6] = zy
    out[7] = 0
    out[8] = xz
    out[9] = yz
    out[10] = zz
    out[11] = 0
    out[12] = -(xx * eyeX + xz * eyeZ)
    out[13] = -(yx * eyeX + yy * eyeY + yz * eyeZ)
    out[14] = -(zx * eyeX + zy * eyeY + zz * eyeZ)
    out[15] = 1
    return out
}

/** out = a * b. `out` may not alias `a` or `b`. */
export function multiply(out: Mat4, a: Mat4, b: Mat4): Mat4 {
    for (let c = 0; c < 4; c++) {
        for (let r = 0; r < 4; r++) {
            let sum = 0
            for (let k = 0; k < 4; k++) {
                sum += (a[k * 4 + r] ?? 0) * (b[c * 4 + k] ?? 0)
            }
            out[c * 4 + r] = sum
        }
    }
    return out
}
