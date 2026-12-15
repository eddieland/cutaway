import assert from 'node:assert/strict'
import { test } from 'node:test'

import type { BufferAttribute } from 'three'
import { instanceIndex, setCurrentStack, stack, uint } from 'three/tsl'
import {
    AtomicFunctionNode,
    ConstNode,
    MeshBasicNodeMaterial,
    Node,
    OperatorNode,
    StorageArrayElementNode,
    VarNode,
} from 'three/webgpu'

import { createClusterListMesh } from './cluster-draw.ts'
import {
    CLUSTER_DRAW_ARGS,
    CLUSTER_LIST_DRAWN,
    CLUSTER_LIST_FACING_AWAY,
    CLUSTER_LIST_OUTSIDE,
    createClusterDraw,
    pullTriangle,
} from './cluster-draw.tsl.ts'

const LISTS = [CLUSTER_LIST_DRAWN, CLUSTER_LIST_OUTSIDE, CLUSTER_LIST_FACING_AWAY]
const CLUSTERS = 5
const MAX_TRIANGLES = 2

/** Five clusters of at most two triangles. Only the lengths matter: no test here runs a shader. */
function smallDraw() {
    const tables = {
        clusters: new Uint32Array(CLUSTERS * 4),
        vertices: new Uint32Array(CLUSTERS * 4),
        triangleWords: new Uint32Array(Math.ceil((CLUSTERS * MAX_TRIANGLES * 3) / 4)),
    }
    const positions = new Float32Array(6 * 3)
    return { positions, tables, draw: createClusterDraw(positions, tables, MAX_TRIANGLES) }
}

/** A node, as far as walking it goes: a block of statements (a StackNode) is one too. */
interface Walkable {
    traverse: (callback: (node: Node) => void) => void
}

/** Every element read or written on `buffer` anywhere under `roots`: the nodes, each once. */
function elementsOf(roots: readonly Walkable[], buffer: BufferAttribute): StorageArrayElementNode<unknown>[] {
    const found = new Set<StorageArrayElementNode<unknown>>()
    for (const root of roots) {
        root.traverse((node) => {
            if (node instanceof StorageArrayElementNode && node.node.value === buffer) {
                found.add(node)
            }
        })
    }
    return [...found]
}

/**
 * The number an index comes to, with `leaf` giving the numbers the shader would only know when it runs (which
 * instance, what a buffer held). It reads sums and products of those and of constants, which is all an index into
 * these buffers is made of; anything else fails the test, so a rewrite of the indexing has to come back here.
 */
function indexValue(node: Node, leaf: (node: Node) => number | null): number {
    const known = leaf(node)
    if (known !== null) {
        return known
    }
    if (node instanceof VarNode && node.node instanceof Node) {
        return indexValue(node.node, leaf)
    }
    if (node instanceof ConstNode && typeof node.value === 'number') {
        return node.value
    }
    if (node instanceof OperatorNode && (node.op === '+' || node.op === '*')) {
        const a = indexValue(node.aNode, leaf)
        const b = indexValue(node.bNode, leaf)
        return node.op === '+' ? a + b : a * b
    }
    throw new Error(`an index this test cannot read: ${node.type}`)
}

/** An `If`'s block, as three keeps it until the shader is built: the function that was passed to `If`. */
function isBlock(node: object): node is { jsFunc: () => void } {
    return 'jsFunc' in node && typeof node.jsFunc === 'function'
}

/** The block of an `If`, run into a stack of its own. */
function blockOf(node: object): Node[] {
    if (!isBlock(node)) {
        throw new Error('not a block this test can run')
    }
    const block = stack()
    setCurrentStack(block)
    node.jsFunc()
    setCurrentStack(null)
    return block.nodes
}

/** For `indexValue`. The counter read 2, so this is the third cluster to arrive; and the draw's third instance. */
const thirdToArrive = (node: Node): number | null => (node instanceof AtomicFunctionNode ? 2 : null)
const thirdInstance = (node: Node): number | null => (node === instanceIndex ? 2 : null)

test('the lists and the indirect arguments are sized by the cluster count', () => {
    const { positions, tables, draw } = smallDraw()
    assert.equal(draw.count, CLUSTERS)
    assert.equal(draw.maxTriangles, MAX_TRIANGLES)
    // Any list may hold every cluster ("Cluster culling" off puts them all in one).
    assert.equal(draw.lists.count, LISTS.length * CLUSTERS)
    assert.equal(draw.args.array.length, LISTS.length * CLUSTER_DRAW_ARGS)
    assert.equal(draw.stats.count, 1)
    assert.equal(draw.reset.count, 1)
    // The tables go to the GPU as they were baked, not as copies.
    assert.equal(draw.positionBuffer.array, positions)
    assert.equal(draw.clusterBuffer.array, tables.clusters)
    assert.equal(draw.vertexBuffer.array, tables.vertices)
    assert.equal(draw.triangleBuffer.array, tables.triangleWords)
})

test("a cluster appended to a list lands where that list's draw reads it, and is counted in its arguments", () => {
    const { draw } = smallDraw()
    const material = new MeshBasicNodeMaterial()
    for (const list of LISTS) {
        // What append adds to a kernel, caught in a block of its own instead of in a kernel's.
        const kernel = stack()
        setCurrentStack(kernel)
        draw.append(uint(list))
        setCurrentStack(null)

        // The third cluster to arrive is written to place 2 of the list's stretch...
        const written = elementsOf([kernel], draw.lists).map((element) => indexValue(element.indexNode, thirdToArrive))
        assert.deepEqual(written, [list * CLUSTERS + 2])

        // ...which is where the third instance of that list's draw looks for its cluster.
        const pulled = pullTriangle(draw, list)
        const read = elementsOf([pulled.cluster], draw.lists).map((element) =>
            indexValue(element.indexNode, thirdInstance),
        )
        assert.deepEqual(read, written)

        // The counter that handed out the place is the instance count, the second u32 of the list's four
        // arguments, and the list's mesh draws from those four: its offset is theirs, in bytes.
        const counted = elementsOf([kernel], draw.args).map((element) => indexValue(element.indexNode, thirdToArrive))
        assert.deepEqual(counted, [list * CLUSTER_DRAW_ARGS + 1])
        const mesh = createClusterListMesh(draw, list, material, `test-list-${list}`)
        assert.equal(mesh.geometry.indirect, draw.args)
        assert.equal(mesh.geometry.indirectOffset, list * CLUSTER_DRAW_ARGS * 4)
    }
})

test('vertex pulling reads words 0, 1 and 3 of a cluster for the draw, and word 2 only for the caller', () => {
    const { draw } = smallDraw()
    const pulled = pullTriangle(draw, CLUSTER_LIST_DRAWN)
    // Cluster 1000, whichever it is: a read of its word w is at 4000 + w.
    const cluster = (node: Node): number | null =>
        node instanceof StorageArrayElementNode && node.node.value === draw.lists ? 1000 : null
    const wordsOf = (roots: readonly Node[]): number[] =>
        elementsOf(roots, draw.clusterBuffer)
            .map((element) => indexValue(element.indexNode, cluster) - 4000)
            .toSorted((a, b) => a - b)
    assert.deepEqual(wordsOf([pulled.position, pulled.normal, pulled.cluster]), [0, 1, 3])
    assert.deepEqual(wordsOf([pulled.word2]), [2])
    // One view of the table serves all four words: a second would be a second storage binding in the vertex stage.
    const views = new Set(
        elementsOf([pulled.position, pulled.normal, pulled.word2], draw.clusterBuffer).map((element) => element.node),
    )
    assert.equal(views.size, 1)
})

test("a kernel's own triangle count reads word 3 of its thread's cluster, through the draw's own view", () => {
    const { draw } = smallDraw()
    const [read] = elementsOf([draw.triangles], draw.clusterBuffer)
    assert.ok(read !== undefined)
    assert.equal(indexValue(read.indexNode, thirdInstance), 2 * 4 + 3)
    // The same view as the pass's own count of drawn triangles: one storage binding for the table, not two.
    const kernel = stack()
    setCurrentStack(kernel)
    draw.append(uint(CLUSTER_LIST_DRAWN))
    setCurrentStack(null)
    // The last `If` append makes is "if this is the drawn list, count its triangles".
    const last = kernel.nodes.findLast((node) => 'ifNode' in node)
    assert.ok(last !== undefined && 'ifNode' in last && typeof last.ifNode === 'object' && last.ifNode !== null)
    const views = elementsOf(blockOf(last.ifNode), draw.clusterBuffer).map((element) => element.node)
    assert.deepEqual(views, [read.node])
})

test('disposing the draw frees every buffer it made', () => {
    const { draw } = smallDraw()
    const buffers = [
        draw.positionBuffer,
        draw.clusterBuffer,
        draw.vertexBuffer,
        draw.triangleBuffer,
        draw.lists,
        draw.args,
        draw.stats,
    ]
    // The renderer frees a buffer's GPU memory when the buffer says it is disposed.
    const freed: BufferAttribute[] = []
    for (const buffer of buffers) {
        buffer.addEventListener('dispose', () => {
            freed.push(buffer)
        })
    }
    draw.dispose()
    assert.deepEqual(freed, buffers)
})

test("a list's mesh is named by the caller, never culled by three, and long enough for the largest cluster", () => {
    const { draw } = smallDraw()
    const material = new MeshBasicNodeMaterial()
    const drawn = createClusterListMesh(draw, CLUSTER_LIST_DRAWN, material, 'test-clusters')
    const ghosts = createClusterListMesh(draw, CLUSTER_LIST_OUTSIDE, material, 'test-ghosts')
    assert.equal(drawn.name, 'test-clusters')
    assert.equal(drawn.geometry.name, 'test-clusters-draw')
    assert.equal(drawn.frustumCulled, false)
    assert.equal(drawn.geometry.getAttribute('position').count, MAX_TRIANGLES * 3)
    // An instance for every cluster, as far as three knows; the indirect count is the real one.
    assert.equal(drawn.count, CLUSTERS)
    // Ghosts are seen through the drawn clusters, so they are drawn after them.
    assert.ok(ghosts.renderOrder > drawn.renderOrder)
})
