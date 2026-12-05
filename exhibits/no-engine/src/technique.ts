/**
 * E5.5 No Engine: a frame, as a plan. No GPU here: this file decides what will be drawn and counts what that costs
 * in commands; `raw.ts` is the renderer that carries it out, and is the other half of the lesson.
 *
 * A renderer's frame is a short list of commands sent to the GPU:
 *
 *   write the buffers that changed          the camera, which objects are in view
 *   begin a render pass                     where to draw: a color texture and a depth texture
 *     set a pipeline                        how to draw: shaders, vertex layout, depth test, culling
 *     set bind groups                       what the shaders read: uniforms, buffers, textures
 *     set vertex and index buffers          which triangles
 *     draw                                  go: this many indices, this many instances
 *   end the pass, submit
 *
 * Everything else an engine does (scene graphs, materials, sorting, caches) exists to produce that list. Here the
 * list is produced by hand, for the town of E2.2:
 *
 *   Step 1. `planDraws`     Decide the draws, once: each kind of object, cut into pieces of so many objects.
 *   Step 2. `cullTown`      Each frame, test every object against the camera and list the survivors, kind by kind.
 *   Step 3. `writeIndirect` Each frame, say how many of its objects each draw has in view.
 *   Step 4. `countCommands` What the frame comes to, command by command.
 */
import { sphereInFrustum } from '@cutaway/core'

/** The draws of a frame. Fixed once planned, so that the commands for them can be recorded and replayed. */
export interface DrawPlan {
    readonly count: number
    /** Per draw: which kind of object it draws. */
    readonly kind: Uint16Array
    /** Per draw: where its objects start in the slot list. */
    readonly firstSlot: Uint32Array
    /** Per draw: the most objects it can draw. */
    readonly capacity: Uint32Array
}

/**
 * Step 1. `kindStart[k] .. kindStart[k + 1]` are kind k's places in the slot list. Each kind becomes one draw, or
 * (to show what a draw costs) pieces of at most `perDraw` objects, each its own draw.
 */
export function planDraws(kindStart: ArrayLike<number>, perDraw: number): DrawPlan {
    const kinds = kindStart.length - 1
    // "All of them" is a piece as big as the whole list.
    const size = Math.min(perDraw, kindStart[kinds]! + 1)
    let count = 0
    for (let k = 0; k < kinds; k++) {
        count += Math.ceil((kindStart[k + 1]! - kindStart[k]!) / size)
    }
    const plan = {
        count,
        kind: new Uint16Array(count),
        firstSlot: new Uint32Array(count),
        capacity: new Uint32Array(count),
    }
    let d = 0
    for (let k = 0; k < kinds; k++) {
        const end = kindStart[k + 1]!
        for (let first = kindStart[k]!; first < end; first += size) {
            plan.kind[d] = k
            plan.firstSlot[d] = first
            plan.capacity[d] = Math.min(size, end - first)
            d += 1
        }
    }
    return plan
}

/**
 * Step 2. E2.2's loop. Objects are sorted by kind; each kind's survivors are written to the slot list from the
 * kind's own start, so a draw for that kind reads them from there. `visible[k]` is how many kind k has in view.
 * Returns the total.
 */
export function cullTown(
    planes: Float32Array,
    center: Float32Array,
    radius: Float32Array,
    kindStart: ArrayLike<number>,
    slots: Uint32Array,
    visible: Uint32Array,
): number {
    let total = 0
    for (let k = 0; k < visible.length; k++) {
        const first = kindStart[k]!
        const end = kindStart[k + 1]!
        let keep = first
        for (let i = first; i < end; i++) {
            if (sphereInFrustum(planes, center[i * 3]!, center[i * 3 + 1]!, center[i * 3 + 2]!, radius[i]!)) {
                // Never ahead of the object being read, so the list can be its own scratch space.
                slots[keep++] = i
            }
        }
        visible[k] = keep - first
        total += keep - first
    }
    return total
}

/** u32s in one indexed indirect draw's arguments. */
export const INDIRECT_U32S = 5

/**
 * Step 3. An indirect draw reads its numbers from a buffer when the GPU runs it, and not from the command that
 * asked for it. So the commands never change, and each frame only this table does: per draw, the model's index
 * count, how many instances are in view, the model's first index and first vertex, and a first instance of zero.
 * A draw whose piece of the kind is out of view draws zero instances. Returns how many draws draw anything.
 */
export function writeIndirect(
    plan: DrawPlan,
    visible: Uint32Array,
    kindStart: ArrayLike<number>,
    indexCount: Uint32Array,
    firstIndex: Uint32Array,
    baseVertex: Uint32Array,
    out: Uint32Array,
): number {
    let busy = 0
    for (let d = 0; d < plan.count; d++) {
        const k = plan.kind[d]!
        // How far into its kind this piece starts, and so how many of the kind's survivors fall to it.
        const before = plan.firstSlot[d]! - kindStart[k]!
        const instances = Math.min(plan.capacity[d]!, Math.max(0, visible[k]! - before))
        const at = d * INDIRECT_U32S
        out[at] = indexCount[k]!
        out[at + 1] = instances
        out[at + 2] = firstIndex[k]!
        out[at + 3] = baseVertex[k]!
        out[at + 4] = 0
        busy += instances > 0 ? 1 : 0
    }
    return busy
}

/** Step 4. The commands of one frame, by name. `raw.ts` counts the calls it really makes into one of these too. */
export interface CommandCounts {
    writeBuffer: number
    beginRenderPass: number
    setPipeline: number
    setBindGroup: number
    setVertexBuffer: number
    setIndexBuffer: number
    draw: number
    executeBundles: number
    submit: number
}

export function zeroCommands(): CommandCounts {
    return {
        writeBuffer: 0,
        beginRenderPass: 0,
        setPipeline: 0,
        setBindGroup: 0,
        setVertexBuffer: 0,
        setIndexBuffer: 0,
        draw: 0,
        executeBundles: 0,
        submit: 0,
    }
}

export function totalCommands(counts: CommandCounts): number {
    let total = 0
    for (const value of Object.values(counts)) {
        total += value
    }
    return total
}

/**
 * What a frame of `draws` town draws comes to. Three buffers are written (camera, slot list, indirect table); the
 * ground is a pipeline, a bind group and a draw; the town is a pipeline, the same bind group, its two buffers, and
 * then a bind group and a draw for every draw. With a bundle, everything between beginning the pass and ending it
 * was recorded earlier and is one command now.
 */
export function countCommands(draws: number, bundled: boolean): CommandCounts {
    const counts = zeroCommands()
    counts.writeBuffer = 3
    counts.beginRenderPass = 1
    counts.submit = 1
    if (bundled) {
        counts.executeBundles = 1
        return counts
    }
    counts.setPipeline = 2
    counts.setBindGroup = 2 + draws
    counts.setVertexBuffer = 1
    counts.setIndexBuffer = 1
    counts.draw = 1 + draws
    return counts
}
