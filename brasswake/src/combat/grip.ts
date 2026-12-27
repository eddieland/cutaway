import { tools } from '../actors.ts'
import { Landing } from '../fall.ts'
import { fabric } from '../materials.ts'
import { gold, Mesh, oak, timber } from '../mesh.ts'

// Both grips share the resident's weapon joint. Give the bow a bent stave and the rod a hot glass tip.
export function grip(bow: boolean) {
    const m = new Mesh()
    m.bone = 13
    m.surface = fabric.plank
    if (bow) {
        for (const s of [-1, 1]) {
            m.tube([0.28, 0.79, 0.092], [0.28, 0.79 + s * 0.42, 0.12], 0.039, 0.033, oak)
            m.tube([0.28, 0.79 + s * 0.42, 0.12], [0.28, 0.79 + s * 0.74, 0.32], 0.034, 0.017, 0xffc666)
            m.tube([0.28, 0.79 + s * 0.74, 0.32], [0.28, 0.79, 0.42], 0.008, 0.008, 0xffecc7, 3)
        }
    } else {
        m.tube([0.28, 1.55, 0.09], [0.28, 0.18, 0.09], 0.038, 0.03, timber)
        m.surface = fabric.metal
        m.box(0.28, 0.13, 0.09, 0.24, 0.09, 0.24, gold, 0.61)
        m.box(0.28, -0.07, 0.09, 0.16, 0.2, 0.16, 0x3adfda, 1.28)
        m.box(0.28, -0.2, 0.09, 0.02, 0.13, 0.02, 0xa5fff9, 8)
    }
    return m
}

export const blade = new Landing(tools(4))
export const bowGrip = new Landing(grip(true))
export const rodGrip = new Landing(grip(false))
export function held(tool: number) {
    return tool === 4 ? blade : tool === 6 ? bowGrip : rodGrip
}
