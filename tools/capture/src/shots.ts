/**
 * What each capture must show. Assertions are on counts, never on milliseconds: a headless
 * software renderer is not a phone (docs/TOOLING.md, "Testing strategy").
 */
export interface ShotCheck {
    readonly exhibit: string
    readonly shot: string
    /** Extra query parameters, which override the shot's preset. */
    readonly query?: string
    /** Counter name to its allowed [min, max]. */
    readonly expect: Readonly<Record<string, readonly [number, number]>>
    /**
     * Ranges for the phone run (portrait, 390 x 844), which only an exhibit's first shot gets.
     * Counts that depend on the screen's shape differ there, so `expect` is not reused.
     */
    readonly phone?: Readonly<Record<string, readonly [number, number]>>
    /**
     * The scene must match an earlier desktop shot of the same exhibit: at most `atMost` pixels may differ by more
     * than `tolerance` levels of 255 in any channel. For a technique that is meant to change the counters and not
     * the picture. The log line also gives the count of pixels that are not exactly equal.
     */
    readonly samePixelsAs?: { readonly shot: string; readonly atMost: number; readonly tolerance: number }
    /**
     * Pictures of the exhibit's own off-screen targets that the shot must hand over (D73), by name. Each is saved
     * as `<exhibit>-<shot>.<name>.png` and must not be blank.
     */
    readonly pictures?: readonly string[]
    /** Save this one as the gallery thumbnail. */
    readonly thumb?: boolean
    /**
     * Run this shot on WebGPU, drawn off screen (D52), though its exhibit is `basic`: for the compute path of a
     * `basic` exhibit, which only a `full` device offers.
     */
    readonly webgpu?: boolean
}

export const SHOTS: readonly ShotCheck[] = [
    {
        exhibit: 'hello-xray',
        shot: 'hook',
        thumb: true,
        // One draw per model in use, twice over for the Lens wire overlay, plus island and lines.
        expect: { objects: [56, 56], drawCalls: [20, 32], underLens: [1, 56] },
        phone: { objects: [56, 56], drawCalls: [20, 32], underLens: [1, 56] },
    },
    {
        exhibit: 'hello-xray',
        shot: 'broken',
        // Batching off: at least one draw call per object.
        expect: { objects: [56, 56], drawCalls: [57, 70] },
    },
    { exhibit: 'hello-xray', shot: 'observer', expect: { drawCalls: [20, 40] } },
    // E1.2: every screen is drawn by script, so the counters are the games' own and the same on any screen shape.
    {
        exhibit: 'from-scratch',
        shot: 'hall',
        thumb: true,
        // Five games added up: most of every world is skipped, and the shooter hides a few things behind walls.
        expect: {
            headline: [200, 600],
            offScreen: [500, 900],
            hidden: [1, 12],
            requests: [40, 200],
            drawCalls: [10, 20],
        },
        phone: {
            headline: [200, 600],
            offScreen: [500, 900],
            hidden: [1, 12],
            requests: [40, 200],
            drawCalls: [10, 20],
        },
    },
    // 2D: one request a layer, whatever is on screen; only the columns in the window are drawn.
    { exhibit: 'from-scratch', shot: 'platformer', expect: { headline: [40, 90], requests: [4, 4], hidden: [0, 0] } },
    // Isometric: everything in one request, the order inside it.
    { exhibit: 'from-scratch', shot: 'isometric', expect: { headline: [150, 300], requests: [1, 1], tooFar: [0, 0] } },
    // 2.5D: one request a thing drawn, so the two numbers match.
    { exhibit: 'from-scratch', shot: 'sideOn', expect: { headline: [25, 90], requests: [25, 90], hidden: [0, 0] } },
    // Blocks: a request a chunk in view, of sixteen.
    { exhibit: 'from-scratch', shot: 'blocks', expect: { headline: [4, 14], requests: [4, 14], offScreen: [2, 12] } },
    // The shooter skips things for every reason, and draws what is left twice.
    {
        exhibit: 'from-scratch',
        shot: 'shooter',
        expect: { headline: [6, 30], hidden: [1, 12], tooFar: [1, 20], requests: [14, 64] },
    },
    { exhibit: 'from-scratch', shot: 'isometricSlow', expect: { headline: [150, 300], requests: [1, 1] } },
    { exhibit: 'from-scratch', shot: 'shooterSlow', expect: { headline: [6, 30], hidden: [1, 12] } },
    {
        exhibit: 'frozen-frustum',
        shot: 'hook',
        expect: {
            headlineOf: [50_000, 50_000],
            headline: [1500, 9000],
            tested: [50_000, 50_000],
            drawCalls: [10, 22],
        },
        // A portrait screen sees a narrower wedge of the town, so fewer objects survive.
        phone: { headline: [400, 4000], tested: [50_000, 50_000], drawCalls: [10, 22] },
    },
    {
        exhibit: 'frozen-frustum',
        shot: 'frozen',
        thumb: true,
        expect: { headline: [1500, 9000], headlineOf: [50_000, 50_000], drawCalls: [20, 50] },
    },
    {
        exhibit: 'frozen-frustum',
        shot: 'broken',
        expect: { headline: [50_000, 50_000], tested: [0, 0], falsePositives: [0, 0] },
    },
    {
        exhibit: 'frozen-frustum',
        shot: 'box',
        // Boxes are tighter than spheres: nothing is flagged, and no more is drawn than in "hook".
        expect: { falsePositives: [0, 0], headline: [1500, 9000] },
    },
    {
        exhibit: 'frozen-frustum',
        shot: 'hook',
        // URL state: explicit parameters win over the preset and reach the technique.
        query: 'cull=0&fov=75',
        expect: { headline: [50_000, 50_000] },
    },
    {
        exhibit: 'sharpen-on-approach',
        shot: 'hook',
        thumb: true,
        // Under the budget, every photograph as sharp as it wants, and every request a real range.
        expect: {
            headline: [3, 40],
            headlineOf: [40, 40],
            softer: [0, 0],
            outOfMemory: [0, 0],
            rangeIgnored: [0, 0],
            requests: [16, 60],
        },
        phone: { headline: [3, 40], softer: [0, 0], outOfMemory: [0, 0], rangeIgnored: [0, 0] },
    },
    { exhibit: 'sharpen-on-approach', shot: 'lens', expect: { headline: [3, 40], softer: [0, 0] } },
    // From the end of the wall everything is small: a few megabytes of a 40 MB budget.
    { exhibit: 'sharpen-on-approach', shot: 'far', expect: { headline: [0.5, 5], softer: [0, 0] } },
    {
        exhibit: 'sharpen-on-approach',
        shot: 'tight',
        // A 4 MB budget: held bytes stay under it, and some photographs are softer than they want.
        expect: { headline: [1, 4], headlineOf: [4, 4], softer: [1, 8], outOfMemory: [0, 0] },
    },
    {
        exhibit: 'sharpen-on-approach',
        shot: 'broken',
        // Whole files: through the 40 MB budget, stopped short of the 96 MB device limit by the out-of-memory.
        expect: { headline: [41, 96], outOfMemory: [1, 1], requests: [4, 8] },
    },
    {
        exhibit: 'the-conveyor',
        shot: 'hook',
        expect: { headline: [20, 80], headlineOf: [1024, 1024], holes: [0, 0], queued: [0, 0] },
    },
    { exhibit: 'the-conveyor', shot: 'nofog', expect: { holes: [0, 0], headline: [20, 80] } },
    {
        exhibit: 'the-conveyor',
        shot: 'observer',
        thumb: true,
        expect: { inFlight: [1, 6], headline: [1, 80] },
    },
    {
        exhibit: 'the-conveyor',
        shot: 'nocap',
        // Break it: with no cap, far more than six requests are in flight at once.
        expect: { inFlight: [12, 80], queued: [0, 0] },
    },
    {
        exhibit: 'hitch-hunter',
        shot: 'calm',
        // Every protection on: the same world loads and nothing is flagged.
        expect: { headline: [0, 0], live: [20, 80] },
    },
    { exhibit: 'hitch-hunter', shot: 'decode', thumb: true, expect: { headline: [1, 80] } },
    {
        exhibit: 'hitch-hunter',
        shot: 'upload',
        // Eight of the 32 chunks around the start are over 800 kB, which is more than the allowance by themselves
        // on the capture's pretend clock. So at least eight flags however the decodes happen to be timed.
        expect: { headline: [8, 32] },
    },
    { exhibit: 'hitch-hunter', shot: 'compile', expect: { headline: [1, 8] } },
    {
        exhibit: 'seed',
        shot: 'hook',
        thumb: true,
        // A disk of 25,445 cells at density 0.8. The walk out and back remade the cells at its rim, and all match.
        expect: {
            headline: [19_800, 20_900],
            stored: [0, 0],
            cells: [25_445, 25_445],
            seenAgain: [9000, 10_500],
            matches: [100, 100],
            drawCalls: [11, 12],
        },
        phone: { headline: [19_800, 20_900], matches: [100, 100], seenAgain: [9000, 10_500] },
    },
    { exhibit: 'seed', shot: 'lens', expect: { matches: [100, 100], headline: [19_800, 20_900] } },
    {
        exhibit: 'seed',
        shot: 'broken',
        // Break it: the cells that came back were filled from wherever the stream had got to.
        expect: { matches: [0, 2], seenAgain: [9000, 10_500], headline: [19_800, 20_900] },
    },
    // Density is a threshold on the same numbers: fewer objects, the same cells, still all matching.
    { exhibit: 'seed', shot: 'sparse', expect: { headline: [7200, 8100], matches: [100, 100] } },
    {
        exhibit: 'octaves',
        shot: 'hook',
        thumb: true,
        // 129 x 129 grid points, six octaves each. Natural terrain: slopes around a third, a town on the flat parts.
        expect: { headline: [99_846, 99_846], octaves: [6, 6], slope: [28, 42], placed: [250, 420], drawCalls: [8, 8] },
        phone: { headline: [99_846, 99_846], slope: [28, 42] },
    },
    // The reveal: one more draw per octave, each a sheet of the stack.
    { exhibit: 'octaves', shot: 'exploded', expect: { octaves: [6, 6], drawCalls: [14, 15] } },
    {
        exhibit: 'octaves',
        shot: 'blobs',
        // Break it: one octave. A sixth of the samples and about half the steepness.
        expect: { headline: [16_641, 16_641], octaves: [1, 1], slope: [12, 22] },
    },
    {
        exhibit: 'octaves',
        shot: 'static',
        // Break it again: no smoothing. Steeper by an order of magnitude, and nowhere level enough to build.
        expect: { octaves: [6, 6], slope: [400, 700], placed: [0, 30] },
    },
    { exhibit: 'octaves', shot: 'lens', expect: { octaves: [3, 3], headline: [49_923, 49_923] } },
    {
        exhibit: 'rooms',
        shot: 'hook',
        thumb: true,
        // Depth 4: sixteen leaves, sixteen rooms, all reached. Fifteen corridors are the tree; the rest are loops.
        expect: { headline: [16, 16], headlineOf: [16, 16], corridors: [15, 22], drawCalls: [7, 9] },
        phone: { headline: [16, 16], headlineOf: [16, 16] },
    },
    { exhibit: 'rooms', shot: 'plan', expect: { headline: [16, 16], drawCalls: [8, 10] } },
    {
        exhibit: 'rooms',
        shot: 'broken',
        // Break it: no connection pass. Only the chance loops are carved, and most rooms are sealed.
        expect: { headline: [1, 8], headlineOf: [16, 16], corridors: [0, 7] },
    },
    // Play: every possible loop. More corridors than the tree needs, and no more dead ends than before.
    { exhibit: 'rooms', shot: 'loops', expect: { headline: [16, 16], loops: [4, 12], deadEnds: [0, 1] } },
    { exhibit: 'rooms', shot: 'deep', expect: { headline: [20, 32], headlineOf: [20, 32] } },
    {
        exhibit: 'doorways',
        shot: 'hook',
        // Five rooms down a chain of eight doorways, of the twenty-nine the frustum alone would keep.
        expect: { headline: [5, 5], headlineOf: [64, 64], wedge: [26, 32], chain: [8, 8], drawCalls: [4, 8] },
        // A portrait screen is a narrower window to begin with: the same five rooms, fewer in the wedge.
        phone: { headline: [5, 5], headlineOf: [64, 64], wedge: [10, 16] },
    },
    { exhibit: 'doorways', shot: 'frozen', thumb: true, expect: { headline: [5, 5], chain: [8, 8] } },
    {
        exhibit: 'doorways',
        shot: 'broken',
        // Break it: frustum culling only. Every room in the wedge is drawn, through the walls.
        expect: { headline: [26, 32], doorways: [0, 0], dungeonTriangles: [2500, 9300] },
    },
    { exhibit: 'doorways', shot: 'brokenFrozen', expect: { headline: [26, 32] } },
    {
        exhibit: 'doorways',
        shot: 'door',
        // Play: one door closed part-way down the chain. The rooms past it go.
        expect: { headline: [2, 2], closed: [1, 1], chain: [2, 2] },
    },
    { exhibit: 'doorways', shot: 'lens', expect: { headline: [5, 5] } },
    { exhibit: 'doorways', shot: 'walk', expect: { headline: [1, 6], dungeonTriangles: [50, 1500] } },
    {
        exhibit: 'blocks',
        shot: 'hook',
        thumb: true,
        // 128 chunks back from the workers: the surface is under 1% of the faces that cubes would need.
        expect: {
            chunks: [128, 128],
            headline: [85_000, 100_000],
            headlineOf: [12_000_000, 13_000_000],
            blocks: [2_000_000, 2_200_000],
            drawCalls: [100, 125],
            triangles: [170_000, 200_000],
        },
        phone: { chunks: [128, 128], headline: [85_000, 100_000] },
    },
    { exhibit: 'blocks', shot: 'cut', expect: { chunks: [128, 128], headline: [85_000, 100_000] } },
    {
        exhibit: 'blocks',
        shot: 'broken',
        // Break it: eight chunks of 128 built as whole cubes, and the face count goes up tenfold.
        expect: { chunks: [128, 128], headline: [800_000, 1_100_000], triangles: [1_600_000, 2_200_000] },
    },
    {
        exhibit: 'bigger-quads',
        shot: 'hook',
        thumb: true,
        // E6.3's 93,391 faces as 30,846 quads: a third of the triangles and of the vertices.
        expect: {
            chunks: [128, 128],
            headline: [58_000, 66_000],
            headlineOf: [180_000, 192_000],
            vertices: [116_000, 132_000],
            plainVertices: [360_000, 384_000],
            triangles: [58_000, 66_000],
            drawCalls: [100, 125],
        },
        phone: { chunks: [128, 128], headline: [58_000, 66_000], headlineOf: [180_000, 192_000] },
    },
    {
        exhibit: 'bigger-quads',
        shot: 'again',
        // The control for the comparison below: the same mesh, drawn in another page, is the same picture exactly.
        expect: { chunks: [128, 128] },
        samePixelsAs: { shot: 'hook', atMost: 0, tolerance: 0 },
    },
    { exhibit: 'bigger-quads', shot: 'lens', expect: { chunks: [128, 128], headline: [58_000, 66_000] } },
    {
        exhibit: 'bigger-quads',
        shot: 'broken',
        // Break it: one quad per face. Three times the triangles and no T-junctions. The picture is the same but for
        // single pixels along edges, where a merged quad's long edge and its neighbors' short ones round
        // differently: 2,057 of 518,400 on the software renderer. That is the technique's failure mode, measured.
        expect: {
            chunks: [128, 128],
            headline: [180_000, 192_000],
            headlineOf: [180_000, 192_000],
            vertices: [360_000, 384_000],
            tJunctions: [0, 0],
            triangles: [180_000, 192_000],
        },
        samePixelsAs: { shot: 'hook', atMost: 3200, tolerance: 2 },
    },
    { exhibit: 'bigger-quads', shot: 'brokenLens', expect: { headline: [180_000, 192_000] } },
    {
        exhibit: 'bigger-quads',
        shot: 'colors',
        // Play: moss merges into the grass around it. Fewer quads than the hook, and no longer the right picture.
        expect: { headline: [54_000, 59_500], headlineOf: [180_000, 192_000] },
    },
    {
        exhibit: 'bigger-quads',
        shot: 'rough',
        // Play: craggy ground has more faces and merges badly, so most of the saving goes.
        expect: { headline: [220_000, 260_000], headlineOf: [330_000, 370_000] },
    },
    {
        exhibit: 'infinite',
        shot: 'hook',
        thumb: true,
        // The load region around the start, made in the workers: nothing missing, nothing downloaded, no frame flagged.
        expect: { headline: [20, 60], downloaded: [0, 0], holes: [0, 0], queued: [0, 0], hitches: [0, 0] },
        phone: { headline: [20, 60], downloaded: [0, 0], holes: [0, 0] },
    },
    // The reveal, caught mid-load: at most one chunk being generated per worker.
    { exhibit: 'infinite', shot: 'observer', expect: { inFlight: [1, 3], downloaded: [0, 0] } },
    { exhibit: 'infinite', shot: 'settled', expect: { headline: [20, 60], holes: [0, 0], hitches: [0, 0] } },
    {
        exhibit: 'infinite',
        shot: 'broken',
        // Break it: the same 29 chunks, generated inside the frame at a pretend 5 ms each. One flag per frame that
        // made any, however the three-at-a-time schedule happens to fall.
        expect: { headline: [20, 60], hitches: [8, 29], downloaded: [0, 0], holes: [0, 0] },
    },
    // No edge: 300 km from the start, the same counts.
    { exhibit: 'infinite', shot: 'far', expect: { headline: [20, 60], holes: [0, 0], downloaded: [0, 0] } },
    {
        exhibit: 'meshlets',
        shot: 'hook',
        thumb: true,
        // The whole moon in view, so nothing is outside; about half its clusters face away. The GPU's count agrees.
        expect: {
            headlineOf: [327_680, 327_680],
            headline: [100_000, 230_000],
            outside: [0, 0],
            facingAway: [1500, 3500],
            clusters: [5120, 5120],
            disagree: [0, 0],
        },
        phone: { headline: [100_000, 230_000], disagree: [0, 0] },
    },
    {
        exhibit: 'meshlets',
        shot: 'frozen',
        expect: { headline: [100_000, 230_000], facingAway: [1500, 3500], disagree: [0, 0] },
    },
    { exhibit: 'meshlets', shot: 'lens', expect: { headline: [100_000, 230_000], disagree: [0, 0] } },
    {
        exhibit: 'meshlets',
        shot: 'broken',
        // Every cluster drawn: all 327,680 triangles.
        expect: { headline: [327_680, 327_680], clustersDrawn: [5120, 5120], facingAway: [0, 0], disagree: [0, 0] },
    },
    {
        exhibit: 'meshlets',
        shot: 'close',
        // Close in with the cone test off: only the frustum culls, and it culls a lot.
        expect: { outside: [500, 5000], facingAway: [0, 0], disagree: [0, 0] },
    },
    {
        exhibit: 'meshlets',
        shot: 'small',
        // Twice the clusters, each smaller: more of them culled, a tighter fit.
        expect: { clusters: [10_240, 10_240], headline: [100_000, 230_000], disagree: [0, 0] },
    },
    {
        exhibit: 'meshlets',
        shot: 'padded',
        // 3,363 clusters is 52 workgroups and 35 threads: the 29 threads past the last cluster must count nothing,
        // which three's own shader sees to (r187).
        expect: { clusters: [3363, 3363], headline: [100_000, 230_000], disagree: [0, 0] },
    },
    {
        exhibit: 'near-and-far',
        shot: 'hook',
        thumb: true,
        // From the hill: a level for each part draws an eighth of what one level for the island would, and one
        // model of the whole island, judged from the nearest ground, would draw all of it. The GPU's counts are
        // technique.ts's, and what is in its three lists is one surface. 17,617 clusters leave 47 threads past
        // the last one. The camera is still and the counts are exact on this adapter (21,412 and 164,989; 12,903
        // and 97,199 on the phone, whose hill is 54 m off): the ranges leave a few parts in a hundred for a pose
        // retuned on purpose.
        expect: {
            headlineOf: [524_288, 524_288],
            headline: [20_500, 22_300],
            oneLevel: [160_000, 170_000],
            chain: [524_288, 524_288],
            levels: [7, 7],
            outOfStep: [0, 0],
            swaps: [0, 0],
            disagree: [0, 0],
            openEdges: [0, 0],
        },
        phone: {
            headlineOf: [524_288, 524_288],
            headline: [12_350, 13_450],
            oneLevel: [93_800, 100_600],
            chain: [524_288, 524_288],
            levels: [7, 7],
            outOfStep: [0, 0],
            swaps: [0, 0],
            disagree: [0, 0],
            openEdges: [0, 0],
        },
    },
    {
        exhibit: 'near-and-far',
        shot: 'frozen',
        // The reveal: the observer over the frozen camera. Freezing changes no count: the camera that chooses is
        // where it was, and the two ghost lists are drawn for the observer alone.
        expect: {
            headline: [20_500, 22_300],
            oneLevel: [160_000, 170_000],
            levels: [7, 7],
            outOfStep: [0, 0],
            swaps: [0, 0],
            disagree: [0, 0],
            openEdges: [0, 0],
        },
    },
    {
        exhibit: 'near-and-far',
        shot: 'broken',
        // Break it, frozen: one level for the island, the one its nearest ground needs. What is drawn is that
        // number (164,989, both), and a whole level is still one surface.
        expect: {
            headline: [163_500, 166_500],
            oneLevel: [163_500, 166_500],
            levels: [1, 1],
            outOfStep: [0, 0],
            swaps: [0, 0],
            disagree: [0, 0],
            openEdges: [0, 0],
        },
    },
    {
        exhibit: 'near-and-far',
        shot: 'plain',
        // The island as a visitor sees it, with no Lens: shaded from its heights.
        expect: {
            headline: [20_500, 22_300],
            levels: [7, 7],
            outOfStep: [0, 0],
            swaps: [0, 0],
            disagree: [0, 0],
            openEdges: [0, 0],
        },
    },
    {
        exhibit: 'near-and-far',
        shot: 'same',
        // One level for the island, and nearly the same picture: the shading is read from the heights, not from
        // the triangles. Eight times the triangles move the surface by under a pixel, which shows where a
        // ridge stands against further ground and along the contour lines: 11,753 of 518,400 pixels differ by
        // more than 2 of 255 on the software renderer.
        expect: {
            headline: [163_500, 166_500],
            levels: [1, 1],
            outOfStep: [0, 0],
            swaps: [0, 0],
            disagree: [0, 0],
            openEdges: [0, 0],
        },
        samePixelsAs: { shot: 'plain', atMost: 13_000, tolerance: 2 },
    },
    {
        exhibit: 'near-and-far',
        shot: 'coarse',
        // Eight pixels allowed: a coarser cut (7,658 triangles), and still one surface.
        expect: {
            headline: [7300, 8000],
            oneLevel: [84_000, 90_000],
            levels: [7, 7],
            outOfStep: [0, 0],
            swaps: [0, 0],
            disagree: [0, 0],
            openEdges: [0, 0],
        },
    },
    {
        exhibit: 'near-and-far',
        shot: 'torn',
        // The second break, at the same eight pixels: each cluster judged by its own sphere. 526 answer
        // differently from their group, the lists no longer make one surface (956 open edges), and fewer
        // triangles are drawn than `coarse` draws: the two headline ranges do not meet.
        expect: {
            headline: [1600, 1750],
            outOfStep: [500, 550],
            openEdges: [900, 1010],
            levels: [8, 8],
            swaps: [0, 0],
            disagree: [0, 0],
        },
    },
    {
        exhibit: 'near-and-far',
        shot: 'far',
        // The far end of the distance, 378 m on this canvas: here one model of the whole island draws less than
        // the clusters do (2,048 against 2,869), and the two ranges do not meet, so this fails if that stops
        // being so.
        expect: {
            headline: [2750, 2990],
            chain: [2048, 2048],
            oneLevel: [7700, 8400],
            levels: [3, 3],
            outOfStep: [0, 0],
            swaps: [0, 0],
            disagree: [0, 0],
            openEdges: [0, 0],
        },
    },
    {
        exhibit: 'near-and-far',
        shot: 'near',
        // 16 px allowed from the nearest and lowest the camera goes: 18 clusters are in the cut because their
        // error is under the near plane's floor, not because of how far off they are. No other shot stands where
        // that half of the rule decides anything; with it taken out of the kernel, this one reads disagree 6.
        expect: {
            headline: [6600, 7170],
            chain: [16_384, 16_384],
            oneLevel: [24_700, 26_800],
            levels: [7, 7],
            outOfStep: [0, 0],
            swaps: [0, 0],
            disagree: [0, 0],
            openEdges: [0, 0],
        },
    },
    {
        exhibit: 'first-frame',
        shot: 'hook',
        thumb: true,
        // 3G, three seconds in: the page and the layout are here, so the town is gray blocks. Staged, the first
        // frame came in under two seconds; as one bundle it would be over five.
        expect: {
            stage: [2, 2],
            headline: [1700, 2100],
            stagedFirstMs: [1700, 2100],
            bundleFirstMs: [4900, 5500],
            arrivedKb: [255, 285],
        },
        phone: { stage: [2, 2], stagedFirstMs: [1700, 2100], bundleFirstMs: [4900, 5500] },
    },
    { exhibit: 'first-frame', shot: 'shapes', expect: { stage: [3, 3] } },
    { exhibit: 'first-frame', shot: 'done', expect: { stage: [5, 5], arrivedKb: [880, 940] } },
    { exhibit: 'first-frame', shot: 'dock', expect: { stage: [3, 3], drawCalls: [8, 40] } },
    {
        exhibit: 'first-frame',
        shot: 'broken',
        // Break it: the same moment with one big bundle. Nothing has arrived, so nothing is drawn but the crate.
        expect: { stage: [0, 0], arrivedKb: [0, 0], headline: [4900, 5500] },
    },
    { exhibit: 'first-frame', shot: 'brokenDock', expect: { stage: [0, 0], arrivedKb: [0, 0] } },
    {
        exhibit: 'first-frame',
        shot: 'fast',
        // 4G with three requests at once: first frame well under half a second.
        expect: { stagedFirstMs: [350, 500], bundleFirstMs: [900, 1150], stage: [2, 4] },
    },
    {
        exhibit: 'divide-the-world',
        shot: 'hook',
        thumb: true,
        // Half a million objects, and a few thousand tests find the few thousand in view. One draw per kind.
        expect: {
            headlineOf: [500_000, 500_000],
            headline: [1500, 12_000],
            drawn: [3000, 30_000],
            drawCalls: [10, 22],
        },
        phone: { headlineOf: [500_000, 500_000], headline: [800, 12_000] },
    },
    { exhibit: 'divide-the-world', shot: 'boxes', expect: { headline: [1500, 12_000], boxes: [40, 560] } },
    { exhibit: 'divide-the-world', shot: 'grid', expect: { headline: [1500, 12_000], boxes: [40, 560] } },
    {
        exhibit: 'divide-the-world',
        shot: 'broken',
        // Break it: one test per object that exists, for the same picture.
        expect: { headline: [500_000, 500_000], drawn: [3000, 30_000], groupsIn: [0, 0] },
    },
    { exhibit: 'divide-the-world', shot: 'coarse', expect: { headline: [6000, 40_000], boxes: [10, 300] } },
    { exhibit: 'divide-the-world', shot: 'lens', expect: { boxes: [20, 560] } },
    {
        exhibit: 'draw-call-tax',
        shot: 'hook',
        thumb: true,
        // 20,000 objects of three kinds: three draw calls, plus the lawn and the plot's lines.
        expect: { headline: [3, 3], objects: [20_000, 20_000], drawCalls: [4, 7] },
        phone: { headline: [3, 3], drawCalls: [4, 7] },
    },
    { exhibit: 'draw-call-tax', shot: 'some', expect: { headline: [40, 40], drawCalls: [41, 45] } },
    {
        exhibit: 'draw-call-tax',
        shot: 'broken',
        // Break it: ten objects per call, the cap. Two thousand draw calls for the same 20,000 objects.
        expect: { headline: [2000, 2000], objects: [20_000, 20_000], drawCalls: [2001, 2005] },
        // The same picture: only the plot's own mark, which says where the slider is, has moved.
        samePixelsAs: { shot: 'hook', atMost: 600, tolerance: 2 },
    },
    { exhibit: 'draw-call-tax', shot: 'plot', expect: { points: [10, 11], headline: [2000, 2000] } },
    {
        exhibit: 'the-sieve',
        shot: 'hook',
        thumb: true,
        // A million tested on the GPU; the count read back agrees with the CPU's for the same planes.
        expect: {
            headlineOf: [1_000_000, 1_000_000],
            headline: [1000, 60_000],
            tested: [1_000_000, 1_000_000],
            disagree: [0, 0],
            uploadKb: [0, 0],
        },
        phone: { headlineOf: [1_000_000, 1_000_000], headline: [500, 60_000], disagree: [0, 0] },
    },
    {
        exhibit: 'the-sieve',
        shot: 'frozen',
        expect: { headlineOf: [1_000_000, 1_000_000], headline: [1000, 60_000], disagree: [0, 0] },
    },
    {
        exhibit: 'the-sieve',
        shot: 'broken',
        // The same answer, written by script: the survivors' list goes up instead.
        expect: { headlineOf: [1_000_000, 1_000_000], headline: [1000, 60_000], uploadKb: [4, 240] },
    },
    {
        exhibit: 'the-sieve',
        shot: 'plot',
        // Eleven counts on each path.
        expect: { points: [22, 22] },
    },
    {
        exhibit: 'hide-and-seek',
        shot: 'hook',
        thumb: true,
        // Tens of thousands in the frustum, a few thousand not behind a building, and nothing a frame late.
        expect: { inView: [30_000, 150_000], headline: [500, 10_000], occluded: [20_000, 150_000], late: [0, 0] },
        phone: { inView: [10_000, 150_000], headline: [200, 10_000], late: [0, 0] },
    },
    { exhibit: 'hide-and-seek', shot: 'lens', expect: { headline: [500, 10_000], occluded: [20_000, 150_000] } },
    {
        exhibit: 'hide-and-seek',
        shot: 'broken',
        // No occlusion test: everything in the frustum is drawn, and nothing is counted hidden.
        expect: { inView: [30_000, 150_000], headline: [30_000, 150_000], occluded: [0, 0], late: [0, 0] },
    },
    {
        exhibit: 'hide-and-seek',
        shot: 'popin',
        // One phase, mid head-turn: what the turn uncovers is missing for a frame.
        expect: { late: [1, 100_000], secondPhase: [0, 0] },
    },
    {
        exhibit: 'hide-and-seek',
        shot: 'fixed',
        // Two phases at the same moment: the second phase draws what the first missed, and nothing is late.
        expect: { late: [0, 0], secondPhase: [1, 100_000] },
    },
    {
        exhibit: 'far-enough',
        shot: 'hook',
        // A few meters from a building's front: the near town in full, the far town already simpler, and nothing
        // switching while the camera only sways.
        expect: {
            headlineOf: [5_266_771, 5_266_771],
            headline: [900_000, 2_000_000],
            switches: [0, 0],
            fading: [0, 0],
            drawCalls: [40, 86],
        },
        // The error is judged against the canvas's height, and a portrait phone's is taller: more detail.
        phone: { headline: [1_300_000, 2_800_000], switches: [0, 0], drawCalls: [40, 86] },
    },
    {
        exhibit: 'far-enough',
        shot: 'lens',
        thumb: true,
        expect: { headline: [500_000, 1_200_000], dropped: [5000, 20_000] },
    },
    { exhibit: 'far-enough', shot: 'mid', expect: { headline: [500_000, 1_200_000], switches: [0, 0] } },
    {
        exhibit: 'far-enough',
        shot: 'midfull',
        // Break it: LOD off. Every triangle of every object, and nothing left out.
        expect: { headline: [5_266_771, 5_266_771], dropped: [0, 0] },
        // The same view with and without the technique is not the same pixels (46,939 of 518,400 differ visibly:
        // the town fills the frame and every pixel is an edge). The bound is there to catch it getting worse, as
        // it was when simplified buildings lost their roofs.
        samePixelsAs: { shot: 'mid', atMost: 56_000, tolerance: 16 },
    },
    {
        exhibit: 'far-enough',
        shot: 'far',
        // A kilometer back: under 1% of the triangles, most objects too small to draw at all.
        expect: { headline: [15_000, 50_000], dropped: [44_000, 49_500], drawCalls: [6, 20], switches: [0, 0] },
    },
    {
        exhibit: 'far-enough',
        shot: 'farfull',
        expect: { headline: [5_266_771, 5_266_771] },
        // At a kilometer the whole town is about 3,000 pixels.
        samePixelsAs: { shot: 'far', atMost: 1800, tolerance: 16 },
    },
    {
        exhibit: 'far-enough',
        shot: 'steady',
        // The camera sways, and with hysteresis nothing changes level.
        expect: { switches: [0, 0], fading: [0, 0], headline: [400_000, 900_000] },
    },
    {
        exhibit: 'far-enough',
        shot: 'nohyst',
        // Break it: one threshold. The sway alone flips objects on a boundary to and fro.
        expect: { switches: [30, 2000], headline: [250_000, 700_000] },
    },
    {
        exhibit: 'far-enough',
        shot: 'fading',
        // Mid-flight: objects in the middle of a switch are drawn at both levels.
        expect: { fading: [300, 5000], switches: [500, 10_000] },
    },
    {
        exhibit: 'far-enough',
        shot: 'nofade',
        // Break it: no cross-fade. The same switches, and nothing ever fading.
        expect: { fading: [0, 0], switches: [500, 10_000] },
    },
    {
        exhibit: 'horizon',
        shot: 'hook',
        // Three kilometers all round in under a quarter of a percent of what full chunks would take, with every
        // stand-in inside the four pixels allowed and nothing missing.
        expect: {
            headlineOf: [444_860_477, 444_860_477],
            headline: [500_000, 1_500_000],
            tiles: [70, 180],
            worstPx: [1, 4.001],
            waiting: [0, 0],
            missing: [0, 0],
            memoryMb: [30, 80],
            drawCalls: [35, 120],
        },
        // A taller screen asks for more detail at the same error in pixels.
        phone: { tiles: [80, 240], worstPx: [1, 4.001], missing: [0, 0], memoryMb: [30, 80], drawCalls: [35, 140] },
    },
    {
        exhibit: 'horizon',
        shot: 'lens',
        thumb: true,
        expect: { tiles: [70, 180], worstPx: [1, 4.001], missing: [0, 0] },
    },
    {
        exhibit: 'horizon',
        shot: 'observer',
        // Every tile in both views, so about twice the draw calls of the walk.
        expect: { tiles: [40, 120], worstPx: [1, 4.001], waiting: [0, 0], missing: [0, 0], drawCalls: [100, 300] },
    },
    {
        exhibit: 'horizon',
        shot: 'street',
        // Down in the street the walk reaches real chunks, and the budget still holds.
        expect: { tiles: [70, 200], worstPx: [1, 4.001], waiting: [0, 0], missing: [0, 0], memoryMb: [40, 80] },
    },
    {
        exhibit: 'horizon',
        shot: 'loading',
        // Caught mid-load on a slow network: something coarse is drawn while its children are on the way. The
        // counts depend on how far the workers have got, so only that much is asserted.
        expect: { tiles: [1, 120], waiting: [1, 400] },
    },
    {
        exhibit: 'horizon',
        shot: 'broken',
        // Break it: no stand-ins. The budget is spent on chunks near the camera and most of the disk is missing.
        expect: { tiles: [100, 220], missing: [900, 1400], memoryMb: [50, 66], worstPx: [0, 0] },
    },
    {
        exhibit: 'horizon',
        shot: 'brokenfar',
        // The same at a kilometer, from above: no more chunks than before, and four times the hole.
        expect: { tiles: [100, 220], missing: [4800, 5500], drawCalls: [200, 600] },
    },
    {
        exhibit: 'where-the-milliseconds-go',
        shot: 'hook',
        // Four passes, each timed apart: GPU time from timestamp queries, off screen on the software adapter. Any
        // time above zero passes; milliseconds are never asserted.
        expect: {
            passes: [4, 4],
            timed: [4, 4],
            shadowMs: [1e-4, 1e6],
            sceneMs: [1e-4, 1e6],
            bloomMs: [1e-4, 1e6],
            compositeMs: [1e-4, 1e6],
            passDraws: [20, 60],
        },
        phone: { passes: [4, 4], timed: [4, 4], shadowMs: [1e-4, 1e6], compositeMs: [1e-4, 1e6] },
    },
    {
        exhibit: 'where-the-milliseconds-go',
        shot: 'exploded',
        thumb: true,
        expect: { passes: [4, 4], timed: [4, 4], shadowMs: [1e-4, 1e6], compositeMs: [1e-4, 1e6] },
    },
    {
        exhibit: 'where-the-milliseconds-go',
        shot: 'no-shadows',
        // The shadow pass is gone from the plan, and nothing was ever timed under its name.
        expect: { passes: [3, 3], timed: [3, 3], shadowMs: [0, 0], sceneMs: [1e-4, 1e6] },
    },
    {
        exhibit: 'where-the-milliseconds-go',
        shot: 'no-post',
        expect: { passes: [2, 2], timed: [2, 2], bloomMs: [0, 0], compositeMs: [0, 0], sceneMs: [1e-4, 1e6] },
    },
    {
        exhibit: 'where-the-milliseconds-go',
        shot: 'untimed',
        // Break it: one label for the whole frame. Its total is known; no pass is.
        expect: { passes: [4, 4], timed: [1, 1], shadowMs: [0, 0], sceneMs: [0, 0], headline: [1, 1e9] },
    },
    { exhibit: 'where-the-milliseconds-go', shot: 'lens', expect: { passes: [4, 4], timed: [4, 4] } },
    {
        exhibit: 'the-tour',
        shot: 'hook',
        thumb: true,
        // Street level, chapter 1: a crowd in view, some of it behind the city, the far ones as boxes.
        expect: { headlineOf: [8000, 8000], headline: [1000, 7000], outside: [500, 7000], occluded: [1, 3000] },
        phone: { headlineOf: [8000, 8000], headline: [300, 7000], outside: [500, 7800] },
    },
    {
        exhibit: 'the-tour',
        shot: 'horizon',
        // High above, looking out: the tile tree's stand-ins, and no chunk at full detail.
        expect: { cityTriangles: [100_000, 1_200_000], chunks: [0, 20] },
    },
    {
        exhibit: 'the-tour',
        shot: 'no-stand-ins',
        // Break it: chunks only, out to the view distance. Far more triangles than the tree needs.
        expect: { cityTriangles: [1_200_000, 6_000_000], chunks: [100, 2000] },
    },
    {
        exhibit: 'the-tour',
        shot: 'crowd',
        expect: { headline: [500, 7000], outside: [500, 7500], blocked: [0, 200] },
    },
    {
        exhibit: 'the-tour',
        shot: 'no-frustum',
        // Break it: nothing is outside the view any more, so nearly all 8,000 are drawn.
        expect: { outside: [0, 0], headline: [7500, 8000] },
    },
    {
        exhibit: 'the-tour',
        shot: 'no-flow',
        // Break it: two seconds of heading straight for the square, and the crowd piles up against the buildings.
        expect: { blocked: [500, 8000] },
    },
    { exhibit: 'the-tour', shot: 'observer', expect: { headline: [500, 7500], frameDraws: [100, 400] } },
    { exhibit: 'the-tour', shot: 'hidden', expect: { occluded: [50, 4000], headline: [500, 7500] } },
    {
        exhibit: 'the-tour',
        shot: 'no-occlusion',
        // Break it: the same view; nothing counted behind the city, and those walkers drawn.
        expect: { occluded: [0, 0], headline: [550, 8000] },
    },
    { exhibit: 'the-tour', shot: 'far', expect: { tooSmall: [500, 8000], boxes: [500, 8000] } },
    {
        exhibit: 'the-tour',
        shot: 'no-detail',
        // Break it: every walker at full detail, however far: no boxes, nobody too small.
        expect: { tooSmall: [0, 0], boxes: [0, 0], headline: [7000, 8000] },
    },
    { exhibit: 'the-tour', shot: 'exploded', expect: { headlineOf: [8000, 8000] } },
    {
        exhibit: 'many-lights',
        shot: 'hook',
        thumb: true,
        // 256 lights, a few in each lit cell; the addon's lists agree with technique.ts's count.
        expect: { headlineOf: [256, 256], headline: [1, 12], cells: [2000, 40_000], disagree: [0, 0] },
        phone: { headlineOf: [256, 256], headline: [1, 12] },
    },
    { exhibit: 'many-lights', shot: 'lens', expect: { headline: [1, 12], disagree: [0, 0] } },
    { exhibit: 'many-lights', shot: 'frozen', expect: { headline: [1, 12] } },
    {
        exhibit: 'many-lights',
        shot: 'broken',
        // One cell, holding every light in view.
        expect: { cells: [1, 1], occupied: [1, 1], headline: [60, 256], disagree: [0, 0] },
    },
    {
        exhibit: 'many-lights',
        shot: 'coarse',
        // Big cells, many lights: fuller cells, and some at the addon's cap.
        expect: { headlineOf: [512, 512], most: [20, 64], disagree: [0, 0] },
    },
    {
        exhibit: 'fewer-pixels',
        shot: 'hook',
        // The screen's own resolution: every pixel drawn. The fog is one draw call however thick.
        expect: {
            headline: [518_400, 518_400],
            headlineOf: [518_400, 518_400],
            ratio: [1, 1],
            layers: [12, 12],
            drawCalls: [18, 30],
        },
        // A device pixel ratio of 2, photographed at 1: a quarter of the pixels the phone has.
        phone: { headline: [329_160, 329_160], headlineOf: [1_316_640, 1_316_640], drawCalls: [18, 30] },
    },
    {
        exhibit: 'fewer-pixels',
        shot: 'scaled',
        // Half the pixel ratio is a quarter of the pixels, and nothing else about the frame changes.
        expect: {
            headline: [129_600, 129_600],
            headlineOf: [518_400, 518_400],
            ratio: [0.5, 0.5],
            drawCalls: [18, 30],
        },
    },
    {
        exhibit: 'fewer-pixels',
        shot: 'lens',
        thumb: true,
        // The comparison draws the scene twice: once at each resolution.
        expect: { headline: [129_600, 129_600], ratio: [0.5, 0.5], drawCalls: [40, 60] },
    },
    {
        exhibit: 'fewer-pixels',
        shot: 'locked',
        // Break it: the governor off. Native resolution under the thickest fog.
        expect: { headline: [518_400, 518_400], ratio: [1, 1], layers: [96, 96], changes: [0, 0] },
    },
    {
        exhibit: 'bounce',
        shot: 'hook',
        thumb: true,
        expect: { headline: [1080, 1080], headlineOf: [1080, 1080], stale: [0, 0] },
        phone: { headline: [1080, 1080], headlineOf: [1080, 1080] },
    },
    { exhibit: 'bounce', shot: 'lens', expect: { headline: [1080, 1080] } },
    { exhibit: 'bounce', shot: 'broken', expect: { shadowLight: [0, 0] } },
    { exhibit: 'bounce', shot: 'leak', expect: { headline: [1080, 1080] } },
    { exhibit: 'bounce', shot: 'no-leak', expect: { headline: [1080, 1080] } },
    { exhibit: 'bounce', shot: 'stale', expect: { stale: [1, 1080] } },
    { exhibit: 'bounce', shot: 'relit', expect: { stale: [0, 0] } },
    { exhibit: 'bounce', shot: 'webgpu', webgpu: true, expect: { headline: [1080, 1080], leak: [20, 40] } },
    // Every probe gathered on the GPU in the frame the wall moved: none stale, and none unlike script's bake.
    {
        exhibit: 'bounce',
        shot: 'live',
        expect: { stale: [0, 0], headline: [1080, 1080], unlike: [0, 0], rays: [0, 0] },
    },
    {
        exhibit: 'bounce',
        shot: 'live-webgpu',
        webgpu: true,
        expect: { stale: [0, 0], headline: [1080, 1080], unlike: [0, 0] },
    },
    { exhibit: 'bounce', shot: 'sparse', expect: { headlineOf: [504, 504] } },
    {
        exhibit: 'no-engine',
        shot: 'hook',
        thumb: true,
        pictures: ['three', 'raw'],
        // The raw side's whole frame is about fifty commands, three's a few hundred, for the same draws; and
        // the two pictures agree on all but a few hundred of half a million pixels.
        expect: { headline: [40, 56], threeCommands: [150, 400], differ: [0, 2000], created: [0, 0] },
        phone: { headline: [40, 56], created: [0, 0] },
    },
    { exhibit: 'no-engine', shot: 'lens', expect: { headline: [40, 56], rawDraws: [15, 22] } },
    // 32 objects a draw: the same picture from hundreds of draws, two commands each.
    { exhibit: 'no-engine', shot: 'pieces', expect: { headline: [300, 1500], rawDraws: [150, 700] } },
    {
        exhibit: 'no-engine',
        shot: 'bundle',
        // Recorded once: the frame is six commands, and the picture still agrees with three's.
        expect: { headline: [6, 6], bundled: [1000, 1400], differ: [0, 2000], created: [0, 0] },
    },
    // Break it: two pipelines and two bind groups made again every frame.
    { exhibit: 'no-engine', shot: 'broken', expect: { created: [4, 4], differ: [0, 2000] } },
    { exhibit: 'no-engine', shot: 'all-raw', pictures: ['raw'], expect: { created: [0, 0] } },
    {
        exhibit: 'swarm',
        shot: 'hook',
        thumb: true,
        // Half a million stepped by one compute pass, nothing stepped or uploaded by script; one draw for the
        // swarm, then the ground, the buffer panel and the lines.
        expect: {
            headline: [500_000, 500_000],
            gpuUpdated: [500_000, 500_000],
            scriptUpdated: [0, 0],
            uploadKb: [0, 0],
            drawCalls: [3, 6],
            triangles: [1_000_000, 1_000_200],
        },
        phone: { headline: [500_000, 500_000], gpuUpdated: [500_000, 500_000], uploadKb: [0, 0] },
    },
    { exhibit: 'swarm', shot: 'lens', expect: { headline: [500_000, 500_000], gpuUpdated: [500_000, 500_000] } },
    {
        exhibit: 'swarm',
        shot: 'script',
        // The same rule in script: half a million stepped on the CPU and 15.6 MB uploaded a frame. The picture
        // is the GPU's to within rounding, which is the proof that the kernel is the script's rule.
        expect: {
            headline: [500_000, 500_000],
            gpuUpdated: [0, 0],
            scriptUpdated: [500_000, 500_000],
            uploadKb: [15_625, 15_625],
        },
        samePixelsAs: { shot: 'hook', atMost: 1500, tolerance: 48 },
    },
    {
        exhibit: 'flow',
        shot: 'hook',
        thumb: true,
        expect: { headline: [20_000, 20_000], pathCells: [0, 0], walls: [80, 300], drawCalls: [3, 6] },
        phone: { headline: [20_000, 20_000], pathCells: [0, 0] },
    },
    { exhibit: 'flow', shot: 'lens', expect: { headline: [20_000, 20_000], pathCells: [0, 0] } },
    {
        exhibit: 'flow',
        shot: 'ripple',
        // Caught mid-solve: sixty cells of the flood a tick, and not yet the whole map.
        expect: { pathCells: [60, 60], headline: [20_000, 20_000] },
    },
    {
        exhibit: 'flow',
        shot: 'broken',
        // Two hundred agents searching visit tens of thousands of cells between them, every tick.
        expect: { headline: [200, 200], headlineOf: [20_000, 20_000], pathCells: [20_000, 2_000_000] },
    },
    {
        exhibit: 'flow',
        shot: 'gpu',
        webgpu: true,
        // The compute step: ten times the default crowd, every one stepped on the GPU, the field still solved here.
        expect: { headline: [200_000, 200_000], gpuAgents: [200_000, 200_000], pathCells: [0, 0] },
    },
    {
        exhibit: 'crowd',
        shot: 'hook',
        thumb: true,
        // The crowd is one draw; the wall, the ground and the debug lines are the rest.
        expect: { headline: [3000, 3000], uploads: [0, 0], drawCalls: [4, 6], triangles: [1_200_000, 1_300_000] },
        phone: { headline: [3000, 3000], uploads: [0, 0], drawCalls: [4, 6] },
    },
    { exhibit: 'crowd', shot: 'lens', expect: { headline: [3000, 3000], drawCalls: [4, 7] } },
    { exhibit: 'crowd', shot: 'many', expect: { headline: [10_000, 10_000], drawCalls: [4, 6] } },
    {
        exhibit: 'crowd',
        shot: 'broken',
        // A skeleton, an upload and a draw call each: twenty bones for each of three hundred.
        expect: { headline: [300, 300], headlineOf: [3000, 3000], uploads: [6000, 6000], drawCalls: [303, 306] },
    },
    {
        exhibit: 'let-it-settle',
        shot: 'hook',
        thumb: true,
        // A band round the ball is awake; the other 99.5% of the table is asleep. The grain count is exact: no rule
        // makes or loses one, so every shot of this exhibit has the same total.
        expect: {
            headline: [300, 900],
            headlineOf: [113_424, 113_424],
            sliding: [40, 300],
            grains: [2_778_980, 2_778_980],
            drawCalls: [3, 6],
        },
        phone: {
            headline: [300, 900],
            headlineOf: [113_424, 113_424],
            grains: [2_778_980, 2_778_980],
            drawCalls: [3, 6],
        },
    },
    { exhibit: 'let-it-settle', shot: 'lens', expect: { headline: [300, 900], drawCalls: [3, 6] } },
    {
        exhibit: 'let-it-settle',
        shot: 'slump',
        // Every cell woke when the angle dropped; twelve ticks on, thousands are still sliding.
        expect: { headline: [20_000, 80_000], sliding: [5000, 40_000], grains: [2_778_980, 2_778_980] },
    },
    {
        exhibit: 'let-it-settle',
        shot: 'broken',
        // Every cell, every tick, and not one grain anywhere different: the picture is the hook's, pixel for pixel.
        expect: {
            headline: [113_424, 113_424],
            headlineOf: [113_424, 113_424],
            sliding: [40, 300],
            grains: [2_778_980, 2_778_980],
        },
        samePixelsAs: { shot: 'hook', atMost: 0, tolerance: 0 },
    },
    {
        exhibit: 'siege',
        shot: 'hook',
        thumb: true,
        // Two minutes into a game the hands-free player is winning: thirty towers, and the path nearly doubled.
        expect: { headline: [43, 43], towers: [30, 30], alive: [1200, 1450], lives: [52, 52], drawCalls: [30, 150] },
        phone: { headline: [43, 43], towers: [30, 30], alive: [1200, 1450] },
    },
    // A new game: nothing built, and the path is the straight one.
    { exhibit: 'siege', shot: 'start', expect: { headline: [23, 23], towers: [0, 0], underFire: [0, 0] } },
    { exhibit: 'siege', shot: 'lens', expect: { headline: [43, 43], underFire: [20, 30] } },
    {
        exhibit: 'siege',
        shot: 'broken',
        // The same thirty towers, no longer walls: the path is the straight one again.
        expect: { headline: [23, 23], towers: [30, 30] },
    },
    {
        exhibit: 'tiles-that-fit',
        shot: 'hook',
        thumb: true,
        // Town 7, finished: every cell decided, three contradictions met and undone, no holes.
        expect: {
            headline: [400, 400],
            headlineOf: [400, 400],
            holes: [0, 0],
            contradictions: [1, 6],
            backtracks: [1, 10],
        },
        phone: { headline: [400, 400], holes: [0, 0] },
    },
    // Part-way, under the Lens: most of the town still has many options.
    { exhibit: 'tiles-that-fit', shot: 'lens', expect: { headline: [40, 150], optionsLeft: [4000, 11_000] } },
    // Stopped at the first contradiction, which has just been undone.
    {
        exhibit: 'tiles-that-fit',
        shot: 'flash',
        expect: { contradictions: [1, 1], backtracks: [1, 1], holes: [0, 0] },
    },
    // Break it: the same town without backtracking keeps its contradictions as holes.
    {
        exhibit: 'tiles-that-fit',
        shot: 'broken',
        expect: { holes: [3, 8], backtracks: [0, 0], headline: [390, 397] },
    },
    // Cells chosen at random: more holes than choosing the most constrained.
    { exhibit: 'tiles-that-fit', shot: 'random', expect: { holes: [4, 14], backtracks: [0, 0] } },
    {
        exhibit: 'caves',
        shot: 'hook',
        thumb: true,
        // Seed 1: about two thousand blocks over air, and caves no path from the sky reaches.
        expect: { headline: [1000, 4000], sealed: [50, 2000], solid: [80_000, 130_000] },
        phone: { headline: [1000, 4000] },
    },
    { exhibit: 'caves', shot: 'lens', expect: { headline: [1000, 4000] } },
    // Break it: a height field. Not one block over air, and nothing sealed.
    { exhibit: 'caves', shot: 'broken', expect: { headline: [0, 0], sealed: [0, 0] } },
    // A higher threshold: less rock, more sealed air.
    { exhibit: 'caves', shot: 'hollow', expect: { solid: [50_000, 95_000], sealed: [300, 5000] } },
    {
        exhibit: 'biomes',
        shot: 'hook',
        thumb: true,
        // Seed 1: five biomes, and the worst seam at any border about a meter.
        expect: { headline: [0.3, 1.8], biomes: [3, 5], borders: [100, 1000], bushes: [100, 2000] },
        phone: { headline: [0.3, 1.8] },
    },
    { exhibit: 'biomes', shot: 'lens', expect: { headline: [0.3, 1.8] } },
    // Break it: no blending, and the same borders become cliffs.
    { exhibit: 'biomes', shot: 'broken', expect: { headline: [5, 20] } },
    // The widest blend: the seam falls further.
    { exhibit: 'biomes', shot: 'wide', expect: { headline: [0.2, 1] } },
    {
        exhibit: 'elbow-room',
        shot: 'hook',
        thumb: true,
        // 253 tiles after one lap of the hook's loop: about 16,400 kept of 64,768 candidates, none under 2 m apart,
        // and every tile that came back is the tile that left.
        expect: {
            headline: [2, 2.2],
            objects: [15_500, 17_500],
            crowded: [0, 0],
            matches: [100, 100],
            seenAgain: [150, 253],
            drawCalls: [4, 6],
        },
        phone: { headline: [2, 2.2], matches: [100, 100], seenAgain: [150, 253] },
    },
    { exhibit: 'elbow-room', shot: 'lens', expect: { headline: [2, 2.2], crowded: [0, 0] } },
    // Break it: E6.1's threshold at the same count. Three in four have a neighbor inside the radius.
    {
        exhibit: 'elbow-room',
        shot: 'clumps',
        expect: { headline: [0, 0.3], crowded: [65, 90], matches: [100, 100], objects: [15_000, 17_500] },
    },
    // Break it, the textbook cure: the spacing holds, and most tiles that came back are not the tiles that left.
    { exhibit: 'elbow-room', shot: 'darts', expect: { headline: [2, 2.2], crowded: [0, 0], matches: [0, 60] } },
    // One pass: two thirds of what three keep.
    { exhibit: 'elbow-room', shot: 'onepass', expect: { headline: [2, 2.6], objects: [9500, 12_000] } },
    {
        exhibit: 'downhill',
        shot: 'hook',
        thumb: true,
        // Seed 1 at E6.2's defaults: 7,692 cells of land, all of it draining, 99 cells raised into lakes.
        expect: { headline: [7692, 7692], lakes: [99, 99], rivers: [171, 171], upstream: [0, 0], drawCalls: [4, 8] },
        phone: { headline: [7692, 7692], rivers: [171, 171] },
    },
    // The reveal: the arrows, and one drop followed to the sea.
    { exhibit: 'downhill', shot: 'lens', expect: { headline: [7692, 7692], upstream: [133, 133], path: [20, 40] } },
    { exhibit: 'downhill', shot: 'drop', expect: { upstream: [133, 133], path: [20, 40] } },
    { exhibit: 'downhill', shot: 'arrows', expect: { upstream: [133, 133], drawCalls: [8, 9] } },
    // Break it: no flood. A quarter of the land never arrives, and most of the rivers are gone.
    { exhibit: 'downhill', shot: 'stranded', expect: { headline: [5750, 5750], lakes: [0, 0], rivers: [45, 45] } },
    { exhibit: 'downhill', shot: 'play', expect: { headline: [3000, 7000], rivers: [150, 2000] } },
    {
        exhibit: 'switchbacks',
        shot: 'hook',
        thumb: true,
        // Seed 1, five villages, ten roads asked for: 354 m built, and no stretch of it steeper than 16%.
        expect: { headline: [10, 20], road: [330, 380], villages: [5, 5], fords: [0, 3], searched: [20_000, 32_000] },
        phone: { headline: [10, 20], road: [330, 380] },
    },
    { exhibit: 'switchbacks', shot: 'lens', expect: { headline: [10, 20], road: [330, 380] } },
    // Break it: slope is free. A third less road, and the steepest stretch is three times as steep.
    { exhibit: 'switchbacks', shot: 'straight', expect: { headline: [35, 60], road: [220, 270] } },
    // Break it, second switch: no discount on built road. A third more road for the same villages.
    {
        exhibit: 'switchbacks',
        shot: 'apart',
        expect: { headline: [10, 20], road: [440, 520], searched: [40_000, 50_000] },
    },
    { exhibit: 'switchbacks', shot: 'play', expect: { headline: [10, 20], road: [380, 440] } },
    {
        exhibit: 'keys-before-locks',
        shot: 'hook',
        thumb: true,
        // Seed 1: seven corridors could hold a lock and three do. A thousand dungeons, all of them finishable.
        expect: { headline: [1000, 1000], placed: [3, 3], bridges: [7, 7], round: [0, 0], sealed: [0, 0] },
        phone: { headline: [1000, 1000], placed: [3, 3] },
    },
    { exhibit: 'keys-before-locks', shot: 'graph', expect: { headline: [1000, 1000], states: [40, 40] } },
    // Break it: keys in any room. A third of a thousand can be finished, and seed 2 strands six rooms.
    { exhibit: 'keys-before-locks', shot: 'anywhere', expect: { headline: [328, 328], sealed: [6, 6] } },
    // Break it, second switch: locks along the route. All finishable, and one of seed 3's orders nothing.
    {
        exhibit: 'keys-before-locks',
        shot: 'round',
        expect: { headline: [1000, 1000], placed: [3, 3], round: [1, 1] },
    },
    // Play: at loop chance 0.5 fewer corridors can hold a lock.
    {
        exhibit: 'keys-before-locks',
        shot: 'loops',
        expect: { headline: [1000, 1000], placed: [0, 2], round: [0, 0] },
    },
    {
        exhibit: 'a-thousand-dungeons',
        shot: 'hook',
        thumb: true,
        // 1,024 plans in one draw. With the test on none is unfit: the 70 that failed were made again, 74 times.
        expect: {
            headline: [0, 0],
            failed: [70, 70],
            again: [74, 74],
            tries: [2, 2],
            made: [1024, 1024],
            drawCalls: [1, 2],
        },
        phone: { headline: [0, 0], made: [1024, 1024] },
    },
    {
        exhibit: 'a-thousand-dungeons',
        shot: 'sorted',
        expect: { headline: [0, 0], again: [74, 74], drawCalls: [2, 4] },
    },
    // Break it: no test. Seventy plans whose far room is under six corridors away stay on the floor.
    { exhibit: 'a-thousand-dungeons', shot: 'untested', expect: { headline: [70, 70], again: [0, 0] } },
    { exhibit: 'a-thousand-dungeons', shot: 'untestedSorted', expect: { headline: [70, 70], again: [0, 0] } },
    // Play: every loop possible. Most of the far rooms are now too near.
    { exhibit: 'a-thousand-dungeons', shot: 'loops', expect: { headline: [440, 440], failed: [440, 440] } },
    {
        exhibit: 'bigger-than-a-chunk',
        shot: 'hook',
        thumb: true,
        // The load region round the start: seven structures have a chunk in it, five of them in more than one, and
        // every chunk built its part of each. Each chunk asked nine regions.
        expect: { headline: [0, 0], headlineOf: [7, 7], spanning: [5, 5], asked: [9, 9], live: [30, 50] },
        phone: { headline: [0, 0], headlineOf: [7, 7], asked: [9, 9] },
    },
    // The reveal, caught while chunks are still being generated and asking.
    { exhibit: 'bigger-than-a-chunk', shot: 'observer', expect: { headline: [0, 0], live: [1, 38] } },
    { exhibit: 'bigger-than-a-chunk', shot: 'settled', expect: { headline: [0, 0], headlineOf: [7, 7] } },
    // Break it: each chunk builds only what is anchored in it. The five that span chunks are cut, and one more is
    // missing from the only chunk of its box that is loaded.
    {
        exhibit: 'bigger-than-a-chunk',
        shot: 'broken',
        expect: { headline: [6, 6], headlineOf: [7, 7], asked: [1, 1] },
    },
    { exhibit: 'bigger-than-a-chunk', shot: 'brokenObserver', expect: { headline: [6, 6], asked: [1, 1] } },
    // Play: viaducts up to ten chunks long. The ring is twenty-five regions, and still nothing is cut.
    {
        exhibit: 'bigger-than-a-chunk',
        shot: 'long',
        expect: { headline: [0, 0], headlineOf: [5, 12], asked: [25, 25] },
    },
    {
        exhibit: 'one-ray',
        shot: 'hook',
        thumb: true,
        // Settled: nothing is traced this frame (track rule 2). The picture on screen took 480 by 270 rays, each
        // asked of every box, and the shader found the box script found for every one of them (rule 4).
        expect: { headline: [0, 0], lastRays: [129_600, 129_600], still: [3, 400], disagree: [0, 0] },
        phone: { headline: [0, 0], lastRays: [100_000, 129_600], disagree: [0, 0] },
    },
    { exhibit: 'one-ray', shot: 'squares', expect: { lastRays: [24 * 14, 24 * 14], disagree: [0, 0] } },
    { exhibit: 'one-ray', shot: 'observer', expect: { lastRays: [20 * 12, 20 * 12], disagree: [0, 0] } },
    // Break it: the last box asked wins. The shader and script still agree; both are wrong the same way.
    { exhibit: 'one-ray', shot: 'broken', expect: { lastRays: [129_600, 129_600], disagree: [0, 0] } },
    { exhibit: 'one-ray', shot: 'brokenObserver', expect: { lastRays: [20 * 12, 20 * 12], disagree: [0, 0] } },
    {
        exhibit: 'twenty-questions',
        shot: 'hook',
        thumb: true,
        // 50,000 objects and the ground. A ray asks about a hundred boxes, the shader's count and box are script's
        // for every pixel (track rule 4), no walk is cut off, and at rest nothing is traced (rule 2).
        expect: { headline: [60, 130], boxes: [50_001, 50_001], rays: [0, 0], cutOff: [0, 0], disagree: [0, 0] },
        phone: { headline: [60, 130], rays: [0, 0], disagree: [0, 0] },
    },
    { exhibit: 'twenty-questions', shot: 'heat', expect: { headline: [60, 130], disagree: [0, 0] } },
    { exhibit: 'twenty-questions', shot: 'observer', expect: { headline: [60, 130], disagree: [0, 0] } },
    // Break it: in the strip every one of 10,001 boxes is asked, and the picture is the same.
    { exhibit: 'twenty-questions', shot: 'broken', expect: { strip: [10_001, 10_001], disagree: [0, 0] } },
    // A hundred times the objects, about twice the tests.
    { exhibit: 'twenty-questions', shot: 'small', expect: { headline: [25, 70], boxes: [1001, 1001] } },
    { exhibit: 'twenty-questions', shot: 'large', expect: { headline: [60, 140], boxes: [100_001, 100_001] } },
    {
        exhibit: 'twenty-questions',
        shot: 'webgpu',
        webgpu: true,
        expect: { headline: [60, 130], disagree: [0, 0] },
    },
    // Rule 3: at 48 steps some walks are cut off, counted, and still agree with script.
    { exhibit: 'twenty-questions', shot: 'cut', expect: { cutOff: [20, 576], disagree: [0, 0] } },
    {
        exhibit: 'line-of-sight',
        shot: 'hook',
        thumb: true,
        // Settled: nothing is traced this frame (track rule 2). The picture took a first ray and four to the sun
        // for each of 480 by 270 pixels, part of the town is in shadow, and the shader's answer is script's for
        // every pixel (rule 4).
        expect: {
            headline: [0, 0],
            lastRays: [648_000, 648_000],
            perPixel: [5, 5],
            sunSeen: [20, 85],
            cutOff: [0, 0],
            disagree: [0, 0],
        },
        phone: { headline: [0, 0], perPixel: [5, 5], sunSeen: [20, 85], disagree: [0, 0] },
    },
    { exhibit: 'line-of-sight', shot: 'observer', expect: { sunSeen: [20, 85], disagree: [0, 0] } },
    // Break it: nobody asks the sun. One ray a pixel, so the budget buys the whole canvas.
    {
        exhibit: 'line-of-sight',
        shot: 'unasked',
        expect: { perPixel: [1, 1], lastRays: [518_400, 518_400], sunSeen: [100, 100], disagree: [0, 0] },
    },
    // Break it: started on the surface, most rays are stopped by the wall they are leaving.
    { exhibit: 'line-of-sight', shot: 'speckled', expect: { sunSeen: [5, 45] } },
    { exhibit: 'line-of-sight', shot: 'sharp', expect: { perPixel: [2, 2], disagree: [0, 0] } },
    { exhibit: 'line-of-sight', shot: 'wide', expect: { perPixel: [9, 9], disagree: [0, 0] } },
    { exhibit: 'line-of-sight', shot: 'webgpu', webgpu: true, expect: { perPixel: [5, 5], disagree: [0, 0] } },
    // Rule 3: at 24 steps walks are cut off, counted, and still agree with script.
    { exhibit: 'line-of-sight', shot: 'cut', expect: { cutOff: [20, 5000], disagree: [0, 0] } },
    {
        exhibit: 'a-thousand-guesses',
        shot: 'hook',
        thumb: true,
        // 64 guesses a pixel, then nothing is traced (track rule 2). The two averages are within a percent of
        // each other, and the first path of every pixel landed where script's did (rule 4).
        expect: { headline: [64, 64], rays: [0, 0], perPixel: [4, 4], noise: [0.3, 0.8], disagree: [0, 0] },
        phone: { headline: [64, 64], noise: [0.25, 0.9], disagree: [0, 0] },
    },
    // Four guesses: about four times the noise of 64.
    {
        exhibit: 'a-thousand-guesses',
        shot: 'grain',
        expect: { headline: [4, 4], noise: [1.3, 3], disagree: [0, 0] },
    },
    // The reveal: some of the chosen pixel's 64 paths found the sunlit red wall.
    {
        exhibit: 'a-thousand-guesses',
        shot: 'observer',
        expect: { headline: [64, 64], red: [2, 40], disagree: [0, 0] },
    },
    // Break it: after 16 guesses with only the last kept, the noise is still a single guess's.
    {
        exhibit: 'a-thousand-guesses',
        shot: 'last',
        expect: { headline: [16, 16], noise: [1.5, 5], disagree: [0, 0] },
    },
    // No bounces: two rays a guess, and no path comes back red.
    { exhibit: 'a-thousand-guesses', shot: 'direct', expect: { perPixel: [2, 2], red: [0, 0], disagree: [0, 0] } },
    { exhibit: 'a-thousand-guesses', shot: 'far', expect: { perPixel: [10, 10], disagree: [0, 0] } },
    // 16 guesses averaged, on the other backend: under half the noise `last` has at 16.
    {
        exhibit: 'a-thousand-guesses',
        shot: 'webgpu',
        webgpu: true,
        expect: { perPixel: [4, 4], noise: [0.5, 1.4], disagree: [0, 0] },
    },
    // Rule 3: at 24 steps walks are cut off, counted, and still agree with script.
    { exhibit: 'a-thousand-guesses', shot: 'cut', expect: { cutOff: [20, 100], disagree: [0, 0] } },
    {
        exhibit: 'only-what-changed',
        shot: 'hook',
        thumb: true,
        // A world opened from a link: 147 edits, 446 bytes, 595 characters, in three chunks.
        expect: {
            headline: [446, 446],
            edits: [147, 147],
            linkChars: [595, 595],
            fits: [1, 1],
            inPlace: [100, 100],
            touched: [3, 3],
        },
        phone: { headline: [446, 446], edits: [147, 147], fits: [1, 1] },
    },
    { exhibit: 'only-what-changed', shot: 'lens', expect: { headline: [446, 446], edits: [147, 147] } },
    // Break it: the same edits as whole chunks, 65,536 bytes each. No link holds that.
    {
        exhibit: 'only-what-changed',
        shot: 'whole',
        expect: { headline: [196_608, 196_608], edits: [147, 147], touched: [3, 3], fits: [0, 0] },
    },
    // The second switch: after the terrain update, some edits are no longer where they were made.
    {
        exhibit: 'only-what-changed',
        shot: 'update',
        // 69 of the demo's 147 edits are in columns whose ground the update did not move.
        expect: { headline: [446, 446], edits: [147, 147], inPlace: [47, 47] },
    },
    { exhibit: 'only-what-changed', shot: 'empty', expect: { headline: [1, 1], edits: [0, 0], fits: [1, 1] } },
    {
        exhibit: 'torchlight',
        shot: 'hook',
        thumb: true,
        // Seed 1: the last of three torches relit about 1,600 cells; a torch in open air would be 4,089.
        expect: { headline: [300, 4089], lit: [2000, 9000], torches: [3, 3], stale: [0, 0], lantern: [100, 12_000] },
        phone: { headline: [300, 4089] },
    },
    { exhibit: 'torchlight', shot: 'lens', expect: { headline: [300, 4089] } },
    // Break it: every change floods the whole hill again, and the lantern's steps do too.
    {
        exhibit: 'torchlight',
        shot: 'relight',
        expect: { headline: [196_608, 196_608], lantern: [196_608, 196_608] },
    },
    // Break it, the bug: the lantern has left forty steps of glow behind it.
    { exhibit: 'torchlight', shot: 'bug', expect: { stale: [1000, 30_000] } },
    // The dimmest torch reaches seven cells, not fourteen.
    { exhibit: 'torchlight', shot: 'dim', expect: { headline: [20, 575], lit: [200, 3000] } },
    {
        exhibit: 'round-the-corners',
        shot: 'hook',
        thumb: true,
        // Seed 1: 29,748 crossed cells, each with one vertex a hundredth of a block from the surface. The same hill
        // through E6.4's greedy mesher is 25,092 triangles; smooth costs more than twice that.
        expect: {
            headline: [29_748, 29_748],
            netTriangles: [59_632, 59_632],
            blockTriangles: [25_092, 25_092],
            gap: [0.005, 0.03],
            drawCalls: [30, 50],
        },
        phone: { headline: [29_748, 29_748], gap: [0.005, 0.03] },
    },
    { exhibit: 'round-the-corners', shot: 'lens', expect: { headline: [29_748, 29_748] } },
    // Break it: the same cells and the same quads, every vertex in the middle of its cell. A third of a block off.
    {
        exhibit: 'round-the-corners',
        shot: 'broken',
        expect: { headline: [29_748, 29_748], netTriangles: [59_632, 59_632], gap: [0.25, 0.4] },
    },
    { exhibit: 'round-the-corners', shot: 'brokenLens', expect: { gap: [0.25, 0.4] } },
    // Play: a tunnel bored through the hill. Not seed 1's own count, which is 29,748.
    { exhibit: 'round-the-corners', shot: 'tunnel', expect: { headline: [29_800, 36_000], gap: [0.005, 0.03] } },
    {
        exhibit: 'small-planet',
        shot: 'hook',
        thumb: true,
        // Even cells: the largest is 139% of the smallest. No step anywhere two faces meet. Six draws, one a face.
        expect: { headline: [138, 142], seam: [0, 0], cells: [13_824, 13_824], buildings: [7, 35], drawCalls: [6, 8] },
        phone: { headline: [138, 142], seam: [0, 0] },
    },
    { exhibit: 'small-planet', shot: 'cube', expect: { headline: [138, 142], seam: [0, 0] } },
    { exhibit: 'small-planet', shot: 'cross', expect: { headline: [138, 142], seam: [0, 0] } },
    // Even cells off: what pushing a plain grid onto the ball leaves behind, about five to one.
    { exhibit: 'small-planet', shot: 'uneven', expect: { headline: [490, 520], seam: [0, 0] } },
    // Break it: the flat map. The same cells, forty-six to one, and a cliff where the sheet's edges meet.
    {
        exhibit: 'small-planet',
        shot: 'broken',
        expect: { headline: [4400, 4700], seam: [30, 500], cells: [13_824, 13_824], buildings: [0, 0] },
    },
    { exhibit: 'small-planet', shot: 'seam', expect: { headline: [4400, 4700], seam: [30, 500] } },
    // E8.1: learning. The crowd runs in script here, and holds still after the shot's steps, so the counts are exact.
    {
        exhibit: 'survival-of-the-furthest',
        shot: 'hook',
        thumb: true,
        expect: { headline: [1, 192], generation: [9, 9], typical: [30, 70], drawCalls: [5, 12] },
        phone: { headline: [1, 192], generation: [9, 9], typical: [30, 70], drawCalls: [5, 12] },
    },
    { exhibit: 'survival-of-the-furthest', shot: 'strangers', expect: { generation: [0, 0] } },
    // Parents picked blindly: one lucky car gets a way round, and the typical one still falls off at the first bend.
    { exhibit: 'survival-of-the-furthest', shot: 'broken', expect: { generation: [9, 9], typical: [0, 6] } },
    { exhibit: 'survival-of-the-furthest', shot: 'lens', expect: { generation: [9, 9] } },
    {
        exhibit: 'survival-of-the-furthest',
        shot: 'gpu',
        webgpu: true,
        expect: { headline: [1, 4096], generation: [2, 2], typical: [8, 40] },
    },
    // E8.2: copies of a perfect lap crash, though they miss it by little; with slips they miss by more, and drive.
    {
        exhibit: 'do-as-i-do',
        shot: 'hook',
        thumb: true,
        expect: { headline: [1, 60], examples: [780, 850], drawCalls: [5, 12] },
        phone: { headline: [1, 60], examples: [780, 850], drawCalls: [5, 12] },
    },
    { exhibit: 'do-as-i-do', shot: 'slips', expect: { headline: [95, 100], examples: [780, 850] } },
    { exhibit: 'do-as-i-do', shot: 'wheel', expect: { headline: [0, 0], examples: [1, 20] } },
    // E8.3: full marks in practice on an oval and none of the exam's roads; practice on four roads, and nearly all.
    {
        exhibit: 'oval-champion',
        shot: 'hook',
        thumb: true,
        expect: { headline: [0, 1], practice: [100, 100], left: [0, 0], drawCalls: [5, 12] },
        phone: { headline: [0, 1], practice: [100, 100], left: [0, 0], drawCalls: [5, 12] },
    },
    { exhibit: 'oval-champion', shot: 'look', expect: { headline: [0, 1] } },
    { exhibit: 'oval-champion', shot: 'many', expect: { headline: [10, 12], practice: [95, 100], left: [4, 40] } },
    { exhibit: 'oval-champion', shot: 'lens', expect: { headline: [0, 1] } },
]
