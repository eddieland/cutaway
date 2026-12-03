/**
 * The catalogue: every exhibit in docs/EXHIBITS.md, built or not. The gallery draws a card
 * for each. A test keeps this file and the document in step.
 */
export type Wing = 'foundations' | 'culling' | 'streaming' | 'scale' | 'frame' | 'worlds' | 'capstone'

export interface ExhibitMeta {
    /** Folder and URL id: "02-frozen-frustum". */
    readonly id: string
    /** Catalogue number: "E02". */
    readonly number: string
    readonly title: string
    readonly wing: Wing
    /** Capability tier: `basic` runs almost anywhere, `full` needs WebGPU with compute. */
    readonly needs: 'basic' | 'full'
    readonly teaches: string
    /** "signature exhibit", "stretch", "side quest", "optional", a wing finale, or "". */
    readonly note: string
}

export const WINGS: readonly {
    readonly id: Wing
    readonly name: string
    readonly blurb: string
}[] = [
    { id: 'foundations', name: 'Foundations', blurb: 'How to read every other exhibit.' },
    { id: 'culling', name: 'Culling', blurb: 'Do not draw what cannot be seen.' },
    { id: 'streaming', name: 'Streaming', blurb: 'A world that arrives while you move.' },
    { id: 'scale', name: 'Scale', blurb: 'Very large numbers of things, moving with purpose.' },
    { id: 'frame', name: 'The frame', blurb: 'Turn the tools on the frame itself.' },
    { id: 'worlds', name: 'Worlds', blurb: 'Places made from rules instead of files.' },
    { id: 'capstone', name: 'Capstone', blurb: 'Everything switched on at once.' },
]

function entry(
    number: string,
    slug: string,
    title: string,
    wing: Wing,
    needs: 'basic' | 'full',
    teaches: string,
    note = '',
): ExhibitMeta {
    return { id: `${number.slice(1)}-${slug}`, number, title, wing, needs, teaches, note }
}

export const CATALOGUE: readonly ExhibitMeta[] = [
    entry(
        'E00',
        'hello-xray',
        'Hello, X-ray',
        'foundations',
        'basic',
        'How to read every other exhibit: the Lens, the observer, the HUD, the break-it switch.',
    ),
    entry(
        'E01',
        'draw-call-tax',
        'The Draw Call Tax',
        'culling',
        'basic',
        'Every draw call costs CPU time no matter how little it draws. Instancing draws many copies in one call.',
    ),
    entry(
        'E02',
        'frozen-frustum',
        'The Frozen Frustum',
        'culling',
        'basic',
        'Frustum culling: six plane tests against a bounding volume decide whether an object is submitted at all.',
        'signature exhibit',
    ),
    entry(
        'E03',
        'divide-the-world',
        'Divide the World',
        'culling',
        'basic',
        'A spatial hierarchy rejects whole regions with one test, so the cost follows what is visible, not what ' +
            'exists.',
    ),
    entry(
        'E04',
        'the-sieve',
        'The Sieve',
        'culling',
        'full',
        'GPU-driven rendering. A compute shader tests every instance, packs the survivors together, and writes ' +
            "the draw's instance count itself. CPU cost stops depending on how many objects exist.",
    ),
    entry(
        'E05',
        'hide-and-seek',
        'Hide and Seek',
        'culling',
        'full',
        'Occlusion culling: objects inside the frustum but behind something else need not be drawn. A pyramid ' +
            'of depth images makes the test cheap. It is also one frame out of date, and that has consequences.',
    ),
    entry(
        'E06',
        'far-enough',
        'Far Enough',
        'culling',
        'basic',
        'Level of detail: choose a mesh by its error in screen pixels, not by distance. Hysteresis and ' +
            'cross-fading hide the switch.',
    ),
    entry(
        'E07',
        'meshlets',
        'Meshlets',
        'culling',
        'full',
        'Cut one huge mesh into small clusters and cull each on its own, by frustum and by which way it faces. ' +
            'The idea underneath modern virtual-geometry systems.',
        'stretch',
    ),
    entry(
        'E10',
        'first-frame',
        'First Frame',
        'streaming',
        'basic',
        'Startup is the first streaming problem. What has to arrive before the first pixel, and in what order?',
    ),
    entry(
        'E11',
        'sharpen-on-approach',
        'Sharpen on Approach',
        'streaming',
        'basic',
        'Texture streaming: load small mip levels first, fetch sharper ones only for surfaces that are large on ' +
            'screen, and stay inside a memory budget.',
    ),
    entry(
        'E12',
        'the-conveyor',
        'The Conveyor',
        'streaming',
        'basic',
        'World streaming: load what you are about to need, keep what you might return to, drop the rest. And ' +
            'the scheduling rules that make it feel seamless.',
        'signature exhibit',
    ),
    entry(
        'E13',
        'hitch-hunter',
        'Hitch Hunter',
        'streaming',
        'basic',
        'The enemy of streaming is the single slow frame. Where hitches come from (decoding on the main thread, ' +
            'uploading too much at once, compiling a pipeline on first use) and the budget discipline that removes ' +
            'them.',
    ),
    entry(
        'E14',
        'horizon',
        'Horizon',
        'streaming',
        'basic',
        'Hierarchical LOD: a distant region is one merged, simplified stand-in that splits into its children as ' +
            'you approach. The idea behind planet-scale map and city viewers.',
    ),
    entry(
        'E15',
        'infinite',
        'Infinite',
        'streaming',
        'basic',
        'Streaming is scheduling and budgets, whatever the source. Chunks here are generated in a worker ' +
            'instead of downloaded, through the same scheduler.',
        'finale of the Worlds wing',
    ),
    entry(
        'E16',
        'second-visit',
        'Second Visit',
        'streaming',
        'basic',
        'Caching. With cache storage and a service worker the second load is instant and works offline. Cache ' +
            'hits arrive as a green flash.',
        'side quest',
    ),
    entry(
        'E20',
        'swarm',
        'Swarm',
        'scale',
        'full',
        'Compute shader basics: data lives in GPU buffers, a compute pass updates all of it in parallel, and ' +
            'the draw reads it without the CPU touching it.',
    ),
    entry(
        'E21',
        'flow',
        'Flow',
        'scale',
        'basic',
        'Flow-field pathfinding: solve the path problem once for the map, not once per agent.',
    ),
    entry(
        'E22',
        'crowd',
        'Crowd',
        'scale',
        'basic',
        "Animating thousands of characters: bake the skeleton's poses into a texture and let each instance read " +
            'its own frame.',
    ),
    entry(
        'E23',
        'neighbours',
        'Neighbours',
        'scale',
        'full',
        'A spatial hash built on the GPU, so each agent can find and avoid the ones near it.',
        'stretch',
    ),
    entry(
        'E24',
        'let-it-settle',
        'Let It Settle',
        'scale',
        'basic',
        'Sleeping: simulate only what can still move. A cell of sand is checked only when its height, or a ' +
            "neighbour's, changed in the last tick; the rest of the table costs nothing.",
    ),
    entry(
        'E30',
        'where-the-milliseconds-go',
        'Where the Milliseconds Go',
        'frame',
        'full',
        'A frame is a sequence of passes, each with a cost, and the GPU can time them.',
    ),
    entry(
        'E31',
        'many-lights',
        'Many Lights',
        'frame',
        'full',
        'Clustered lighting: sort lights into a 3D grid so each pixel considers only the few near it. The Lens ' +
            'shows the grid as a heat map of lights per cell.',
        'stretch',
    ),
    entry(
        'E32',
        'fewer-pixels',
        'Fewer Pixels',
        'frame',
        'basic',
        'Dynamic resolution: when a frame is too slow, draw fewer pixels and scale up. Why phones need it more ' +
            'than desktops: heat.',
    ),
    entry(
        'E33',
        'bounce',
        'Bounce',
        'frame',
        'basic',
        'Global illumination the cheap way: light gathered ahead of time at a grid of points, stored as spherical ' +
            'harmonics, and blended between the eight probes round each pixel.',
    ),
    entry(
        'E60',
        'no-engine',
        'No Engine',
        'frame',
        'full',
        'What a renderer is underneath: pipelines, bind groups, buffers, a command encoder and a submit, written ' +
            'out by hand beside the engine that normally hides them.',
    ),
    entry(
        'E50',
        'seed',
        'Seed',
        'worlds',
        'basic',
        'A world can be a function of seed and position. Nothing is stored, and any place can be made again, ' +
            'identically.',
    ),
    entry(
        'E51',
        'octaves',
        'Octaves',
        'worlds',
        'basic',
        'Noise is smoothed randomness, and terrain is several layers of it added at different scales.',
    ),
    entry(
        'E52',
        'blocks',
        'Blocks',
        'worlds',
        'basic',
        'A world of cubes is drawn as its surface. A face between two solid blocks is never seen, so it is ' +
            'never built.',
    ),
    entry(
        'E53',
        'bigger-quads',
        'Bigger Quads',
        'worlds',
        'basic',
        'Greedy meshing: neighbouring faces that look the same merge into one large rectangle.',
    ),
    entry(
        'E54',
        'rooms',
        'Rooms',
        'worlds',
        'basic',
        'A level is a graph first and geometry second. Split space, put a room in each leaf, then join the ' +
            'rooms so every one can be reached.',
    ),
    entry(
        'E55',
        'doorways',
        'Doorways',
        'worlds',
        'basic',
        'Portal culling: indoors, you can only see another room through a chain of doors, so start in your room ' +
            'and follow the doors.',
    ),
    entry(
        'E56',
        'tiles-that-fit',
        'Tiles That Fit',
        'worlds',
        'basic',
        'Wave function collapse: give each tile rules about its neighbours, then place the most constrained ' +
            'cell first and spread the consequences.',
        'stretch',
    ),
    entry(
        'E57',
        'caves',
        'Caves',
        'worlds',
        'basic',
        'Three-dimensional noise as density: solid where it is above a threshold. Overhangs and caves that a ' +
            'height field cannot make.',
        'stretch',
    ),
    entry(
        'E58',
        'biomes',
        'Biomes',
        'worlds',
        'basic',
        "Two slow noise fields, temperature and moisture, choose a region's rules; blending at the borders is " +
            'the hard part.',
        'stretch',
    ),
    entry(
        'E40',
        'the-tour',
        'The Tour',
        'capstone',
        'full',
        'One continuous world with streaming, GPU culling, LOD and crowds all running, and a guided flight ' +
            'through it with commentary. Pause anywhere and pull out the Lens.',
    ),
    entry(
        'E41',
        'siege',
        'Siege',
        'capstone',
        'basic',
        'A small playable tower-defence slice built from Flow, Crowd and the Conveyor. Its rules live in `sim` ' +
            'and run headless.',
        'optional',
    ),
]

export function catalogueEntry(id: string): ExhibitMeta {
    const found = CATALOGUE.find((item) => item.id === id)
    if (found === undefined) {
        throw new Error(`No exhibit "${id}" in the catalogue`)
    }
    return found
}
