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
    /** Save this one as the gallery thumbnail. */
    readonly thumb?: boolean
}

export const SHOTS: readonly ShotCheck[] = [
    {
        exhibit: '00-hello-xray',
        shot: 'hook',
        thumb: true,
        // One draw per model in use, twice over for the Lens wire overlay, plus island and lines.
        expect: { objects: [56, 56], drawCalls: [20, 32], underLens: [1, 56] },
        phone: { objects: [56, 56], drawCalls: [20, 32], underLens: [1, 56] },
    },
    {
        exhibit: '00-hello-xray',
        shot: 'broken',
        // Batching off: at least one draw call per object.
        expect: { objects: [56, 56], drawCalls: [57, 70] },
    },
    { exhibit: '00-hello-xray', shot: 'observer', expect: { drawCalls: [20, 40] } },
    {
        exhibit: '02-frozen-frustum',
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
        exhibit: '02-frozen-frustum',
        shot: 'frozen',
        thumb: true,
        expect: { headline: [1500, 9000], headlineOf: [50_000, 50_000], drawCalls: [20, 50] },
    },
    {
        exhibit: '02-frozen-frustum',
        shot: 'broken',
        expect: { headline: [50_000, 50_000], tested: [0, 0], falsePositives: [0, 0] },
    },
    {
        exhibit: '02-frozen-frustum',
        shot: 'box',
        // Boxes are tighter than spheres: nothing is flagged, and no more is drawn than in "hook".
        expect: { falsePositives: [0, 0], headline: [1500, 9000] },
    },
    {
        exhibit: '02-frozen-frustum',
        shot: 'hook',
        // URL state: explicit parameters win over the preset and reach the technique.
        query: 'cull=0&fov=75',
        expect: { headline: [50_000, 50_000] },
    },
    {
        exhibit: '12-the-conveyor',
        shot: 'hook',
        expect: { headline: [20, 80], headlineOf: [1024, 1024], holes: [0, 0], queued: [0, 0] },
    },
    { exhibit: '12-the-conveyor', shot: 'nofog', expect: { holes: [0, 0], headline: [20, 80] } },
    {
        exhibit: '12-the-conveyor',
        shot: 'observer',
        thumb: true,
        expect: { inFlight: [1, 6], headline: [1, 80] },
    },
    {
        exhibit: '12-the-conveyor',
        shot: 'nocap',
        // Break it: with no cap, far more than six requests are in flight at once.
        expect: { inFlight: [12, 80], queued: [0, 0] },
    },
    {
        exhibit: '13-hitch-hunter',
        shot: 'calm',
        // Every protection on: the same world loads and nothing is flagged.
        expect: { headline: [0, 0], live: [20, 80] },
    },
    { exhibit: '13-hitch-hunter', shot: 'decode', thumb: true, expect: { headline: [1, 80] } },
    {
        exhibit: '13-hitch-hunter',
        shot: 'upload',
        // Eight of the 32 chunks around the start are over 800 kB, which is more than the allowance by themselves
        // on the capture's pretend clock. So at least eight flags however the decodes happen to be timed.
        expect: { headline: [8, 32] },
    },
    { exhibit: '13-hitch-hunter', shot: 'compile', expect: { headline: [1, 8] } },
    {
        exhibit: '50-seed',
        shot: 'hook',
        thumb: true,
        // A disc of 25,445 cells at density 0.8. The walk out and back remade the cells at its rim, and all match.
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
    { exhibit: '50-seed', shot: 'lens', expect: { matches: [100, 100], headline: [19_800, 20_900] } },
    {
        exhibit: '50-seed',
        shot: 'broken',
        // Break it: the cells that came back were filled from wherever the stream had got to.
        expect: { matches: [0, 2], seenAgain: [9000, 10_500], headline: [19_800, 20_900] },
    },
    // Density is a threshold on the same numbers: fewer objects, the same cells, still all matching.
    { exhibit: '50-seed', shot: 'sparse', expect: { headline: [7200, 8100], matches: [100, 100] } },
    {
        exhibit: '51-octaves',
        shot: 'hook',
        thumb: true,
        // 129 x 129 grid points, six octaves each. Natural terrain: slopes around a third, a town on the flat parts.
        expect: { headline: [99_846, 99_846], octaves: [6, 6], slope: [28, 42], placed: [250, 420], drawCalls: [8, 8] },
        phone: { headline: [99_846, 99_846], slope: [28, 42] },
    },
    // The reveal: one more draw per octave, each a sheet of the stack.
    { exhibit: '51-octaves', shot: 'exploded', expect: { octaves: [6, 6], drawCalls: [14, 15] } },
    {
        exhibit: '51-octaves',
        shot: 'blobs',
        // Break it: one octave. A sixth of the samples and about half the steepness.
        expect: { headline: [16_641, 16_641], octaves: [1, 1], slope: [12, 22] },
    },
    {
        exhibit: '51-octaves',
        shot: 'static',
        // Break it again: no smoothing. Steeper by an order of magnitude, and nowhere level enough to build.
        expect: { octaves: [6, 6], slope: [400, 700], placed: [0, 30] },
    },
    { exhibit: '51-octaves', shot: 'lens', expect: { octaves: [3, 3], headline: [49_923, 49_923] } },
    {
        exhibit: '54-rooms',
        shot: 'hook',
        thumb: true,
        // Depth 4: sixteen leaves, sixteen rooms, all reached. Fifteen corridors are the tree; the rest are loops.
        expect: { headline: [16, 16], headlineOf: [16, 16], corridors: [15, 22], drawCalls: [7, 9] },
        phone: { headline: [16, 16], headlineOf: [16, 16] },
    },
    { exhibit: '54-rooms', shot: 'plan', expect: { headline: [16, 16], drawCalls: [8, 10] } },
    {
        exhibit: '54-rooms',
        shot: 'broken',
        // Break it: no connection pass. Only the chance loops are carved, and most rooms are sealed.
        expect: { headline: [1, 8], headlineOf: [16, 16], corridors: [0, 7] },
    },
    // Play: every possible loop. More corridors than the tree needs, and no more dead ends than before.
    { exhibit: '54-rooms', shot: 'loops', expect: { headline: [16, 16], loops: [4, 12], deadEnds: [0, 1] } },
    { exhibit: '54-rooms', shot: 'deep', expect: { headline: [20, 32], headlineOf: [20, 32] } },
    {
        exhibit: '55-doorways',
        shot: 'hook',
        // Five rooms down a chain of eight doorways, of the twenty-nine the frustum alone would keep.
        expect: { headline: [5, 5], headlineOf: [64, 64], wedge: [26, 32], chain: [8, 8], drawCalls: [4, 8] },
        // A portrait screen is a narrower window to begin with: the same five rooms, fewer in the wedge.
        phone: { headline: [5, 5], headlineOf: [64, 64], wedge: [10, 16] },
    },
    { exhibit: '55-doorways', shot: 'frozen', thumb: true, expect: { headline: [5, 5], chain: [8, 8] } },
    {
        exhibit: '55-doorways',
        shot: 'broken',
        // Break it: frustum culling only. Every room in the wedge is drawn, through the walls.
        expect: { headline: [26, 32], doorways: [0, 0], dungeonTriangles: [2500, 9300] },
    },
    { exhibit: '55-doorways', shot: 'brokenFrozen', expect: { headline: [26, 32] } },
    {
        exhibit: '55-doorways',
        shot: 'door',
        // Play: one door closed part-way down the chain. The rooms past it go.
        expect: { headline: [2, 2], closed: [1, 1], chain: [2, 2] },
    },
    { exhibit: '55-doorways', shot: 'lens', expect: { headline: [5, 5] } },
    { exhibit: '55-doorways', shot: 'walk', expect: { headline: [1, 6], dungeonTriangles: [50, 1500] } },
    {
        exhibit: '52-blocks',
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
    { exhibit: '52-blocks', shot: 'cut', expect: { chunks: [128, 128], headline: [85_000, 100_000] } },
    {
        exhibit: '52-blocks',
        shot: 'broken',
        // Break it: eight chunks of 128 built as whole cubes, and the face count goes up tenfold.
        expect: { chunks: [128, 128], headline: [800_000, 1_100_000], triangles: [1_600_000, 2_200_000] },
    },
    {
        exhibit: '53-bigger-quads',
        shot: 'hook',
        thumb: true,
        // E52's 93,391 faces as 30,846 quads: a third of the triangles and of the vertices.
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
        exhibit: '53-bigger-quads',
        shot: 'again',
        // The control for the comparison below: the same mesh, drawn in another page, is the same picture exactly.
        expect: { chunks: [128, 128] },
        samePixelsAs: { shot: 'hook', atMost: 0, tolerance: 0 },
    },
    { exhibit: '53-bigger-quads', shot: 'lens', expect: { chunks: [128, 128], headline: [58_000, 66_000] } },
    {
        exhibit: '53-bigger-quads',
        shot: 'broken',
        // Break it: one quad per face. Three times the triangles and no T-junctions. The picture is the same but for
        // single pixels along edges, where a merged quad's long edge and its neighbours' short ones round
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
    { exhibit: '53-bigger-quads', shot: 'brokenLens', expect: { headline: [180_000, 192_000] } },
    {
        exhibit: '53-bigger-quads',
        shot: 'colours',
        // Play: moss merges into the grass around it. Fewer quads than the hook, and no longer the right picture.
        expect: { headline: [54_000, 59_500], headlineOf: [180_000, 192_000] },
    },
    {
        exhibit: '53-bigger-quads',
        shot: 'rough',
        // Play: craggy ground has more faces and merges badly, so most of the saving goes.
        expect: { headline: [220_000, 260_000], headlineOf: [330_000, 370_000] },
    },
    {
        exhibit: '15-infinite',
        shot: 'hook',
        thumb: true,
        // The load region around the start, made in the workers: nothing missing, nothing downloaded, no frame flagged.
        expect: { headline: [20, 60], downloaded: [0, 0], holes: [0, 0], queued: [0, 0], hitches: [0, 0] },
        phone: { headline: [20, 60], downloaded: [0, 0], holes: [0, 0] },
    },
    // The reveal, caught mid-load: at most one chunk being generated per worker.
    { exhibit: '15-infinite', shot: 'observer', expect: { inFlight: [1, 3], downloaded: [0, 0] } },
    { exhibit: '15-infinite', shot: 'settled', expect: { headline: [20, 60], holes: [0, 0], hitches: [0, 0] } },
    {
        exhibit: '15-infinite',
        shot: 'broken',
        // Break it: the same 29 chunks, generated inside the frame at a pretend 5 ms each. One flag per frame that
        // made any, however the three-at-a-time schedule happens to fall.
        expect: { headline: [20, 60], hitches: [8, 29], downloaded: [0, 0], holes: [0, 0] },
    },
    // No edge: 300 km from the start, the same counts.
    { exhibit: '15-infinite', shot: 'far', expect: { headline: [20, 60], holes: [0, 0], downloaded: [0, 0] } },
    {
        exhibit: '10-first-frame',
        shot: 'hook',
        thumb: true,
        // 3G, three seconds in: the page and the layout are here, so the town is grey blocks. Staged, the first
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
    { exhibit: '10-first-frame', shot: 'shapes', expect: { stage: [3, 3] } },
    { exhibit: '10-first-frame', shot: 'done', expect: { stage: [5, 5], arrivedKb: [880, 940] } },
    { exhibit: '10-first-frame', shot: 'dock', expect: { stage: [3, 3], drawCalls: [8, 40] } },
    {
        exhibit: '10-first-frame',
        shot: 'broken',
        // Break it: the same moment with one big bundle. Nothing has arrived, so nothing is drawn but the crate.
        expect: { stage: [0, 0], arrivedKb: [0, 0], headline: [4900, 5500] },
    },
    { exhibit: '10-first-frame', shot: 'brokenDock', expect: { stage: [0, 0], arrivedKb: [0, 0] } },
    {
        exhibit: '10-first-frame',
        shot: 'fast',
        // 4G with three requests at once: first frame well under half a second.
        expect: { stagedFirstMs: [350, 500], bundleFirstMs: [900, 1150], stage: [2, 4] },
    },
    {
        exhibit: '03-divide-the-world',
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
    { exhibit: '03-divide-the-world', shot: 'boxes', expect: { headline: [1500, 12_000], boxes: [40, 560] } },
    { exhibit: '03-divide-the-world', shot: 'grid', expect: { headline: [1500, 12_000], boxes: [40, 560] } },
    {
        exhibit: '03-divide-the-world',
        shot: 'broken',
        // Break it: one test per object that exists, for the same picture.
        expect: { headline: [500_000, 500_000], drawn: [3000, 30_000], groupsIn: [0, 0] },
    },
    { exhibit: '03-divide-the-world', shot: 'coarse', expect: { headline: [6000, 40_000], boxes: [10, 300] } },
    { exhibit: '03-divide-the-world', shot: 'lens', expect: { boxes: [20, 560] } },
    {
        exhibit: '01-draw-call-tax',
        shot: 'hook',
        thumb: true,
        // 20,000 objects of three kinds: three draw calls, plus the lawn and the plot's lines.
        expect: { headline: [3, 3], objects: [20_000, 20_000], drawCalls: [4, 7] },
        phone: { headline: [3, 3], drawCalls: [4, 7] },
    },
    { exhibit: '01-draw-call-tax', shot: 'some', expect: { headline: [40, 40], drawCalls: [41, 45] } },
    {
        exhibit: '01-draw-call-tax',
        shot: 'broken',
        // Break it: ten objects per call, the cap. Two thousand draw calls for the same 20,000 objects.
        expect: { headline: [2000, 2000], objects: [20_000, 20_000], drawCalls: [2001, 2005] },
        // The same picture: only the plot's own mark, which says where the slider is, has moved.
        samePixelsAs: { shot: 'hook', atMost: 600, tolerance: 2 },
    },
    { exhibit: '01-draw-call-tax', shot: 'plot', expect: { points: [10, 11], headline: [2000, 2000] } },
    {
        exhibit: '06-far-enough',
        shot: 'hook',
        thumb: true,
        expect: { headline: [1, 6_000_000] },
    },
    { exhibit: '06-far-enough', shot: 'lens', expect: { headline: [1, 6_000_000] } },
    { exhibit: '06-far-enough', shot: 'mid', expect: { headline: [1, 6_000_000] } },
    {
        exhibit: '06-far-enough',
        shot: 'midfull',
        expect: { headline: [1, 6_000_000] },
        samePixelsAs: { shot: 'mid', atMost: 500_000, tolerance: 16 },
    },
    { exhibit: '06-far-enough', shot: 'far', expect: { headline: [1, 6_000_000] } },
    {
        exhibit: '06-far-enough',
        shot: 'farfull',
        expect: { headline: [1, 6_000_000] },
        samePixelsAs: { shot: 'far', atMost: 500_000, tolerance: 16 },
    },
    { exhibit: '06-far-enough', shot: 'steady', expect: { headline: [1, 6_000_000] } },
    { exhibit: '06-far-enough', shot: 'nohyst', expect: { headline: [1, 6_000_000] } },
    { exhibit: '06-far-enough', shot: 'fading', expect: { headline: [1, 6_000_000] } },
    { exhibit: '06-far-enough', shot: 'nofade', expect: { headline: [1, 6_000_000] } },
    { exhibit: '14-horizon', shot: 'hook', thumb: true, expect: { headline: [1, 60_000_000] } },
    { exhibit: '14-horizon', shot: 'lens', expect: { headline: [1, 60_000_000] } },
    { exhibit: '14-horizon', shot: 'observer', expect: { headline: [1, 60_000_000] } },
    { exhibit: '14-horizon', shot: 'street', expect: { headline: [1, 60_000_000] } },
    { exhibit: '14-horizon', shot: 'loading', expect: { headline: [0, 60_000_000] } },
    { exhibit: '14-horizon', shot: 'broken', expect: { headline: [1, 60_000_000] } },
    { exhibit: '14-horizon', shot: 'brokenfar', expect: { headline: [1, 60_000_000] } },
    { exhibit: '32-fewer-pixels', shot: 'hook', thumb: true, expect: { headline: [1, 10_000_000] } },
    { exhibit: '32-fewer-pixels', shot: 'scaled', expect: { headline: [1, 10_000_000] } },
    { exhibit: '32-fewer-pixels', shot: 'lens', expect: { headline: [1, 10_000_000] } },
    { exhibit: '32-fewer-pixels', shot: 'locked', expect: { headline: [1, 10_000_000] } },
]
