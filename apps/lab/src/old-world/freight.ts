import { fabric } from './materials.ts'
import { Mesh, oak, timber } from './mesh.ts'
import { cut } from './tailoring.ts'

export const loads = ['Free', 'Shoulder sack', 'Full pack', 'Side basket', 'Seated', 'Wheel pole'] as const

export function freight(load: number) {
    const m = new Mesh()
    m.bone = 36
    if (load === 1) {
        m.surface = fabric.cloth
        cut(
            m,
            0xe9ce92,
            7,
            [1.034, 0.133, 0.122, 0.357, -0.249],
            [1.195, 0.209, 0.151, 0.374, -0.281],
            [1.525, 0.186, 0.166, 0.375, -0.167],
            [1.723, 0.102, 0.158, 0.377, -0.087],
            [1.679, 0.092, 0.155, 0.373, 0.129],
        )
        m.tube([0.373, 1.664, 0.14], [0.335, 1.459, 0.277], 0.128, 0.058, 0xf6d69d, 6)
        m.tube([0.334, 1.52, 0.239], [0.335, 1.472, 0.275], 0.081, 0.072, timber, 6)
    } else if (load === 2) {
        m.surface = fabric.straw
        cut(
            m,
            oak,
            8,
            [0.886, 0.218, 0.154, 0, -0.466],
            [1.375, 0.377, 0.244, 0, -0.555],
            [2.048, 0.41, 0.292, 0, -0.692],
        )
        for (let j = 0; j < 5; j++) {
            const w = 0.238 + Math.min(1, j * 0.49) * 0.172
            const h = 0.916 + 0.273 * j
            cut(
                m,
                0x76432b,
                8,
                [h, w, 0.174 + j * 0.031, 0, -0.469 - j * 0.053],
                [h + 0.038, w + 0.014, 0.182 + j * 0.031, 0, -0.469 - j * 0.053],
            )
        }
        for (const side of [-1, 1]) {
            m.tube([side * 0.149, 1.416, -0.554], [side * 0.172, 2.19, -0.686], 0.115, 0.113, 0xdfaa56, 6)
            m.tube([side * 0.235, 1.59, -0.51], [side * 0.192, 1.553, 0.111], 0.044, 0.041, timber, 5)
            m.tube([side * 0.192, 1.553, 0.111], [side * 0.224, 1.188, 0.201], 0.041, 0.031, 0xa36234, 5)
            m.tube([side * 0.224, 1.188, 0.201], [side * 0.226, 1.066, -0.454], 0.031, 0.053, timber, 5)
        }
    } else if (load === 3) {
        m.bone = 31
        m.surface = fabric.straw
        cut(m, 0xd3974f, 8, [-0.569, 0.173, 0.237, 0, 0], [-0.273, 0.216, 0.276, 0, 0])
        cut(m, timber, 8, [-0.309, 0.227, 0.288, 0, 0], [-0.265, 0.228, 0.288, 0, 0])
        m.tube([0, 0, -0.107], [0, 0, 0.107], 0.026, 0.026, timber, 5)
        for (const s of [-1, 1]) {
            m.tube([0, 0, s * 0.095], [0, -0.091, s * 0.226], 0.025, 0.023, oak, 5)
            m.tube([0, -0.091, s * 0.226], [0, -0.28, s * 0.25], 0.023, 0.026, oak, 5)
            m.tube([s * 0.062, -0.285, s * 0.084], [s * 0.062, -0.194, s * 0.084], 0.113, 0.059, 0xffeec6, 6)
        }
    }
    return m
}

// Rotate the wheel's upright spoke into the fist. The flag end trails behind
// the shoulder, leaving the short bare length projecting in front of the hand.
export function onShoulder(spoke: Mesh) {
    const v = spoke.vertices
    for (let i = 0; i < v.length; i += 9) {
        const x = v[i] ?? 0,
            y = v[i + 1] ?? 0,
            z = v[i + 2] ?? 0
        v[i] = 0.278 + z
        v[i + 1] = 0.798 - x
        v[i + 2] = 0.095 + 0.91 - y
        v[i + 8] = 11 * 32 + (v[i + 8] ?? 0)
    }
    return spoke
}
