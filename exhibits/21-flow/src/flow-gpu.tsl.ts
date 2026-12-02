import {
    Fn,
    If,
    atomicAdd,
    atomicLoad,
    atomicStore,
    clamp,
    float,
    floor,
    hash,
    instanceIndex,
    int,
    select,
    storage,
    uint,
    uniform,
    vec4,
} from 'three/tsl'
import { StorageBufferAttribute } from 'three/webgpu'
import type { ComputeNode, Node } from 'three/webgpu'

/** Packed per cell: bits 0-15 distance, 16-17 step x + 1, 18-19 step y + 1, bit 20 wall. */
export const FIELD_WALL_BIT = 1 << 20

const TURN_PER_S = 9

/**
 * The compute version of the agent step (D42): the same field, solved on the CPU as before and uploaded when it
 * changes, and `sim`'s `stepAgents` moved into a kernel, one thread per agent. Each tick is three dispatches:
 * clear the per-cell counts, count agents into cells with atomic adds, and step. An agent that reaches the gate,
 * or finds a wall built where it stands, appears again in the spawn columns at a hashed place.
 */
export function createFlowGpu(capacity: number, width: number, height: number, cellM: number, spawnColumns: number) {
    const cells = width * height
    /** x, y, vx, vy per agent, in map metres. */
    const agentsA = new StorageBufferAttribute(new Float32Array(capacity * 4), 4)
    /** speed, lives, walking (1 or 0), unused. */
    const agentsB = new StorageBufferAttribute(new Float32Array(capacity * 4), 4)
    const field = new StorageBufferAttribute(new Uint32Array(cells), 1)
    const density = new StorageBufferAttribute(new Uint32Array(cells), 1)
    const dt = uniform(1 / 60)
    const spread = uniform(0.35)
    const seed = uniform(0, 'uint')

    const a = storage(agentsA, 'vec4', capacity)
    const b = storage(agentsB, 'vec4', capacity)
    const f = storage(field, 'uint', cells).toReadOnly()
    const crowd = storage(density, 'uint', cells).toAtomic()

    const cellOf = (x: Node<'float'>, y: Node<'float'>): Node<'int'> =>
        floor(y.div(cellM))
            .toInt()
            .mul(width)
            .add(floor(x.div(cellM)).toInt())
    const isWall = (cell: Node<'int'>): Node<'bool'> =>
        f.element(cell.toUint()).bitAnd(uint(FIELD_WALL_BIT)).notEqual(uint(0))

    const clear: ComputeNode = Fn(() => {
        atomicStore(crowd.element(instanceIndex), uint(0))
    })().compute(cells)

    const count: ComputeNode = Fn(() => {
        const agent = a.element(instanceIndex)
        If(b.element(instanceIndex).z.greaterThan(0.5), () => {
            atomicAdd(crowd.element(cellOf(agent.x, agent.y).toUint()), uint(1))
        })
    })().compute(capacity)

    const step: ComputeNode = Fn(() => {
        const agent = a.element(instanceIndex)
        const extra = b.element(instanceIndex)
        If(extra.z.greaterThan(0.5), () => {
            const px = agent.x.toVar()
            const py = agent.y.toVar()
            const cx = floor(px.div(cellM)).toInt().toVar()
            const cy = floor(py.div(cellM)).toInt().toVar()
            const cell = cy.mul(width).add(cx).toVar()
            const packed = f.element(cell.toUint()).toVar()
            const distance = packed.bitAnd(uint(0xffff))
            const dx = packed.shiftRight(uint(16)).bitAnd(uint(3)).toInt().sub(1).toVar()
            const dy = packed.shiftRight(uint(18)).bitAnd(uint(3)).toInt().sub(1).toVar()
            If(distance.equal(uint(0)).or(packed.bitAnd(uint(FIELD_WALL_BIT)).notEqual(uint(0))), () => {
                // Arrived, or a wall was built on this cell: appear again at the start, at a hashed place.
                const lives = extra.y.add(1)
                const key = instanceIndex
                    .mul(uint(7919))
                    .add(lives.toUint().mul(uint(104_729)))
                    .add(seed)
                const x = hash(key).mul(spawnColumns * cellM)
                const y = hash(key.add(uint(1))).mul(height * cellM)
                agent.assign(vec4(x, y, 0, 0))
                extra.assign(vec4(float(2.2).add(hash(key.add(uint(2))).mul(1.6)), lives, 1, 0))
            })
                .ElseIf(dx.equal(int(0)).and(dy.equal(int(0))), () => {
                    // Sealed in: nowhere to go.
                    agent.assign(vec4(px, py, 0, 0))
                })
                .Else(() => {
                    const diagonal = dx.notEqual(int(0)).and(dy.notEqual(int(0)))
                    const speed = extra.x.mul(select(diagonal, float(Math.SQRT1_2), float(1))).toVar()
                    // Lean away from fuller neighbours; a wall or the edge counts as being as full as here.
                    const here = atomicLoad(crowd.element(cell.toUint())).toFloat().toVar()
                    const near = (n: Node<'int'>, open: Node<'bool'>): Node<'float'> =>
                        select(open.and(isWall(n).not()), atomicLoad(crowd.element(n.toUint())).toFloat(), here)
                    const left = near(cell.sub(1), cx.greaterThan(int(0)))
                    const right = near(cell.add(1), cx.lessThan(int(width - 1)))
                    const up = near(cell.sub(width), cy.greaterThan(int(0)))
                    const down = near(cell.add(width), cy.lessThan(int(height - 1)))
                    const cap = speed.mul(0.5)
                    const wantX = dx
                        .toFloat()
                        .mul(speed)
                        .add(clamp(left.sub(right).mul(spread), cap.negate(), cap))
                    const wantY = dy
                        .toFloat()
                        .mul(speed)
                        .add(clamp(up.sub(down).mul(spread), cap.negate(), cap))
                    const turn = dt.mul(TURN_PER_S).min(1)
                    const nvx = agent.z.add(wantX.sub(agent.z).mul(turn)).toVar()
                    const nvy = agent.w.add(wantY.sub(agent.w).mul(turn)).toVar()
                    // Along x, then along y from wherever x ended up. Off the map counts as a wall.
                    const nx = px.add(nvx.mul(dt)).toVar()
                    const tx = floor(nx.div(cellM)).toInt()
                    If(
                        tx
                            .lessThan(int(0))
                            .or(tx.greaterThanEqual(int(width)))
                            .or(isWall(cy.mul(width).add(tx))),
                        () => {
                            nx.assign(px)
                        },
                    )
                    const ny = py.add(nvy.mul(dt)).toVar()
                    const ax = floor(nx.div(cellM)).toInt()
                    const ty = floor(ny.div(cellM)).toInt()
                    If(
                        ty
                            .lessThan(int(0))
                            .or(ty.greaterThanEqual(int(height)))
                            .or(isWall(ty.mul(width).add(ax))),
                        () => {
                            ny.assign(py)
                        },
                    )
                    agent.assign(vec4(nx, ny, nvx, nvy))
                })
        })
    })().compute(capacity)

    return { capacity, agentsA, agentsB, field, density, clear, count, step, uniforms: { dt, spread, seed } }
}

export type FlowGpu = ReturnType<typeof createFlowGpu>
