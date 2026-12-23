/**
 * The catalog: every exhibit in docs/EXHIBITS.md, built or not. The gallery draws a card
 * for each. A test keeps this file and the document in step.
 */
export type Wing = 'foundations' | 'culling' | 'streaming' | 'scale' | 'frame' | 'worlds' | 'capstone' | 'learning'

export interface ExhibitMeta {
    /** Folder and URL id: "frozen-frustum". It never carries the number, so renumbering renames nothing (D85). */
    readonly id: string
    /** Catalog number, "E2.2": the wing's place in `WINGS`, then the exhibit's place in its wing, both from 1. */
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
    { id: 'learning', name: 'Learning', blurb: 'An experiment: small cars that learn to drive.' },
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
    return { id: slug, number, title, wing, needs, teaches, note }
}

export const CATALOG: readonly ExhibitMeta[] = [
    entry(
        'E1.1',
        'hello-xray',
        'Hello, X-ray',
        'foundations',
        'basic',
        'How to read every other exhibit: the Lens, the observer, the HUD, the break-it switch.',
    ),
    entry(
        'E1.2',
        'from-scratch',
        'From Scratch',
        'foundations',
        'basic',
        'What a game engine does every frame before the graphics card colors a pixel, and why the answer is ' +
            'different for every kind of game: what is on screen, in what order it is handed over, and what has to ' +
            'cross to the card.',
    ),
    entry(
        'E2.1',
        'draw-call-tax',
        'The Draw Call Tax',
        'culling',
        'basic',
        'Every draw call costs CPU time no matter how little it draws. Instancing draws many copies in one call.',
    ),
    entry(
        'E2.2',
        'frozen-frustum',
        'The Frozen Frustum',
        'culling',
        'basic',
        'Frustum culling: six plane tests against a bounding volume decide whether an object is submitted at all.',
        'signature exhibit',
    ),
    entry(
        'E2.3',
        'divide-the-world',
        'Divide the World',
        'culling',
        'basic',
        'A spatial hierarchy rejects whole regions with one test, so the cost follows what is visible, not what ' +
            'exists.',
    ),
    entry(
        'E2.4',
        'the-sieve',
        'The Sieve',
        'culling',
        'full',
        'GPU-driven rendering. A compute shader tests every instance, packs the survivors together, and writes ' +
            "the draw's instance count itself. CPU cost stops depending on how many objects exist.",
    ),
    entry(
        'E2.5',
        'hide-and-seek',
        'Hide and Seek',
        'culling',
        'full',
        'Occlusion culling: objects inside the frustum but behind something else need not be drawn. A pyramid ' +
            'of depth images makes the test cheap. It is also one frame out of date, and that has consequences.',
    ),
    entry(
        'E2.6',
        'far-enough',
        'Far Enough',
        'culling',
        'basic',
        'Level of detail: choose a mesh by its error in screen pixels, not by distance. Hysteresis and ' +
            'cross-fading hide the switch.',
    ),
    entry(
        'E2.7',
        'meshlets',
        'Meshlets',
        'culling',
        'full',
        'Cut one huge mesh into small clusters and cull each on its own, by frustum and by which way it faces. ' +
            'The idea underneath modern virtual-geometry systems.',
        'stretch',
    ),
    entry(
        'E2.8',
        'near-and-far',
        'Near and Far',
        'culling',
        'full',
        'Virtual geometry: one mesh drawn at many levels of detail at once, each part as fine as its distance ' +
            'needs, with no seam where two levels meet. It pays when one view holds near and far; seen whole from ' +
            'far off, a plain LOD chain does as well.',
    ),
    entry(
        'E3.1',
        'first-frame',
        'First Frame',
        'streaming',
        'basic',
        'Startup is the first streaming problem. What has to arrive before the first pixel, and in what order?',
    ),
    entry(
        'E3.2',
        'sharpen-on-approach',
        'Sharpen on Approach',
        'streaming',
        'basic',
        'Texture streaming: load small mip levels first, fetch sharper ones only for surfaces that are large on ' +
            'screen, and stay inside a memory budget.',
    ),
    entry(
        'E3.3',
        'the-conveyor',
        'The Conveyor',
        'streaming',
        'basic',
        'World streaming: load what you are about to need, keep what you might return to, drop the rest. And ' +
            'the scheduling rules that make it feel seamless.',
        'signature exhibit',
    ),
    entry(
        'E3.4',
        'hitch-hunter',
        'Hitch Hunter',
        'streaming',
        'basic',
        'The enemy of streaming is the single slow frame. Where hitches come from (decoding on the main thread, ' +
            'uploading too much at once, compiling a pipeline on first use) and the budget discipline that removes ' +
            'them.',
    ),
    entry(
        'E3.5',
        'horizon',
        'Horizon',
        'streaming',
        'basic',
        'Hierarchical LOD: a distant region is one merged, simplified stand-in that splits into its children as ' +
            'you approach. The idea behind planet-scale map and city viewers.',
    ),
    entry(
        'E3.6',
        'infinite',
        'Infinite',
        'streaming',
        'basic',
        'Streaming is scheduling and budgets, whatever the source. Chunks here are generated in a worker ' +
            'instead of downloaded, through the same scheduler.',
        'finale of the Worlds wing',
    ),
    entry(
        'E3.7',
        'second-visit',
        'Second Visit',
        'streaming',
        'basic',
        'Caching. With cache storage and a service worker the second load is instant and works offline. Cache ' +
            'hits arrive as a green flash.',
        'side quest',
    ),
    entry(
        'E4.1',
        'swarm',
        'Swarm',
        'scale',
        'full',
        'Compute shader basics: data lives in GPU buffers, a compute pass updates all of it in parallel, and ' +
            'the draw reads it without the CPU touching it.',
    ),
    entry(
        'E4.2',
        'flow',
        'Flow',
        'scale',
        'basic',
        'Flow-field pathfinding: solve the path problem once for the map, not once per agent.',
    ),
    entry(
        'E4.3',
        'crowd',
        'Crowd',
        'scale',
        'basic',
        "Animating thousands of characters: bake the skeleton's poses into a texture and let each instance read " +
            'its own frame.',
    ),
    entry(
        'E4.4',
        'neighbors',
        'Neighbors',
        'scale',
        'full',
        'A spatial hash built on the GPU, so each agent can find and avoid the ones near it.',
        'stretch',
    ),
    entry(
        'E4.5',
        'let-it-settle',
        'Let It Settle',
        'scale',
        'basic',
        'Sleeping: simulate only what can still move. A cell of sand is checked only when its height, or a ' +
            "neighbor's, changed in the last tick; the rest of the table costs nothing.",
    ),
    entry(
        'E5.1',
        'where-the-milliseconds-go',
        'Where the Milliseconds Go',
        'frame',
        'full',
        'A frame is a sequence of passes, each with a cost, and the GPU can time them.',
    ),
    entry(
        'E5.2',
        'many-lights',
        'Many Lights',
        'frame',
        'full',
        'Clustered lighting: sort lights into a 3D grid so each pixel considers only the few near it. The Lens ' +
            'shows the grid as a heat map of lights per cell.',
        'stretch',
    ),
    entry(
        'E5.3',
        'fewer-pixels',
        'Fewer Pixels',
        'frame',
        'basic',
        'Dynamic resolution: when a frame is too slow, draw fewer pixels and scale up. Why phones need it more ' +
            'than desktops: heat.',
    ),
    entry(
        'E5.4',
        'bounce',
        'Bounce',
        'frame',
        'basic',
        'Global illumination the cheap way: light gathered ahead of time at a grid of points, stored as spherical ' +
            'harmonics, and blended between the eight probes round each pixel.',
    ),
    entry(
        'E5.5',
        'no-engine',
        'No Engine',
        'frame',
        'full',
        'What a renderer is underneath: pipelines, bind groups, buffers, a command encoder and a submit, written ' +
            'out by hand beside the engine that normally hides them.',
    ),
    entry(
        'E5.6',
        'one-ray',
        'One Ray',
        'frame',
        'basic',
        'A picture can be made by asking one question for every pixel: what is the nearest thing along this line?',
    ),
    entry(
        'E5.7',
        'twenty-questions',
        'Twenty Questions',
        'frame',
        'basic',
        'A ray does not ask every box. It asks a tree of boxes, and a box it misses rules out everything inside: ' +
            "E2.3's hierarchy, asked by a ray instead of by a frustum.",
    ),
    entry(
        'E5.8',
        'line-of-sight',
        'Line of Sight',
        'frame',
        'basic',
        'A shadow is a second question, asked from where the first ray landed: can the light be seen from here?',
    ),
    entry(
        'E5.9',
        'a-thousand-guesses',
        'A Thousand Guesses',
        'frame',
        'basic',
        'Light reaches a point from every direction, which is too many to ask. A path tracer asks one at random at ' +
            'each bounce and averages the answers: the picture starts as noise, and the noise halves each time the ' +
            'samples quadruple.',
    ),
    entry(
        'E5.10',
        'yesterdays-samples',
        "Yesterday's Samples",
        'frame',
        'basic',
        'A moving picture cannot wait for 256 samples. Find where each pixel was a frame ago and keep its average, ' +
            'if it is still the same surface.',
    ),
    entry(
        'E6.1',
        'seed',
        'Seed',
        'worlds',
        'basic',
        'A world can be a function of seed and position. Nothing is stored, and any place can be made again, ' +
            'identically.',
    ),
    entry(
        'E6.2',
        'octaves',
        'Octaves',
        'worlds',
        'basic',
        'Noise is smoothed randomness, and terrain is several layers of it added at different scales.',
    ),
    entry(
        'E6.3',
        'blocks',
        'Blocks',
        'worlds',
        'basic',
        'A world of cubes is drawn as its surface. A face between two solid blocks is never seen, so it is ' +
            'never built.',
    ),
    entry(
        'E6.4',
        'bigger-quads',
        'Bigger Quads',
        'worlds',
        'basic',
        'Greedy meshing: neighboring faces that look the same merge into one large rectangle.',
    ),
    entry(
        'E6.5',
        'rooms',
        'Rooms',
        'worlds',
        'basic',
        'A level is a graph first and geometry second. Split space, put a room in each leaf, then join the ' +
            'rooms so every one can be reached.',
    ),
    entry(
        'E6.6',
        'doorways',
        'Doorways',
        'worlds',
        'basic',
        'Portal culling: indoors, you can only see another room through a chain of doors, so start in your room ' +
            'and follow the doors.',
    ),
    entry(
        'E6.7',
        'tiles-that-fit',
        'Tiles That Fit',
        'worlds',
        'basic',
        'Wave function collapse: give each tile rules about its neighbors, then place the most constrained ' +
            'cell first and spread the consequences.',
        'stretch',
    ),
    entry(
        'E6.8',
        'caves',
        'Caves',
        'worlds',
        'basic',
        'Three-dimensional noise as density: solid where it is above a threshold. Overhangs and caves that a ' +
            'height field cannot make.',
        'stretch',
    ),
    entry(
        'E6.9',
        'biomes',
        'Biomes',
        'worlds',
        'basic',
        "Two slow noise fields, temperature and moisture, choose a region's rules; blending at the borders is " +
            'the hard part.',
        'stretch',
    ),
    entry(
        'E6.10',
        'elbow-room',
        'Elbow Room',
        'worlds',
        'basic',
        'Natural scatter keeps its distance: no two things stand closer than a radius. It can still be a ' +
            'function of seed and position, if every cell proposes one point and a point stays only where it ' +
            'outranks every rival within reach.',
    ),
    entry(
        'E6.11',
        'downhill',
        'Downhill',
        'worlds',
        'basic',
        'A river is counted, not drawn. Every cell hands its rain to its lowest neighbor, and where enough has ' +
            'gathered there is a river. Hollows have to be filled to the brim first, or the water never arrives.',
    ),
    entry(
        'E6.12',
        'switchbacks',
        'Switchbacks',
        'worlds',
        'basic',
        'A road is the cheapest path, not the shortest. Put a price on slope and roads wind up valleys and ' +
            'zigzag up hillsides; make road that exists cheap to travel and separate roads merge into a network.',
    ),
    entry(
        'E6.13',
        'keys-before-locks',
        'Keys Before Locks',
        'worlds',
        'basic',
        "A level's order is designed on its graph. A lock goes on a corridor with no way round it, and its key " +
            'goes somewhere the player can already reach, so the level can always be finished.',
    ),
    entry(
        'E6.14',
        'a-thousand-dungeons',
        'A Thousand Dungeons',
        'worlds',
        'basic',
        'A generator is tuned by looking at everything it makes, not at one result. Measure every level, look ' +
            'at the spread, and test each one: what fails is made again.',
    ),
    entry(
        'E6.15',
        'torchlight',
        'Torchlight',
        'worlds',
        'basic',
        "Block light is a flood fill: a torch's cell holds 15, and each cell passes one less to its neighbors " +
            'through the air. Placing or removing a light redoes only the cells it can reach.',
    ),
    entry(
        'E6.16',
        'bigger-than-a-chunk',
        'Bigger Than a Chunk',
        'worlds',
        'basic',
        'Chunks are made alone and in any order, so anything larger than one (a tower, a wall, a viaduct) is ' +
            'decided on a coarser grid that every chunk it touches can ask.',
    ),
    entry(
        'E6.17',
        'only-what-changed',
        'Only What Changed',
        'worlds',
        'basic',
        'A generated world needs no save file, only the list of what the player changed; the function supplies ' +
            'the rest. The price is that the function can never change again.',
    ),
    entry(
        'E6.18',
        'round-the-corners',
        'Round the Corners',
        'worlds',
        'basic',
        'A density field holds a surface between its samples. Surface nets put one vertex in every cell the ' +
            'surface crosses and slide it to the middle of the crossings, and blocks become slopes.',
        'stretch',
    ),
    entry(
        'E6.19',
        'small-planet',
        'Small Planet',
        'worlds',
        'basic',
        'A flat map will not wrap a ball. Build the ball from the six faces of a cube and ask ' +
            'three-dimensional noise at each point of its surface: no seam, no pinched pole.',
        'stretch',
    ),
    entry(
        'E7.1',
        'the-tour',
        'The Tour',
        'capstone',
        'full',
        'One continuous world with streaming, GPU culling, LOD and crowds all running, and a guided flight ' +
            'through it with commentary. Pause anywhere and pull out the Lens.',
    ),
    entry(
        'E7.2',
        'siege',
        'Siege',
        'capstone',
        'basic',
        'A small playable tower-defense slice built from Flow, Crowd and the Conveyor. Its rules live in `sim` ' +
            'and run headless.',
        'optional',
    ),
    entry(
        'E8.1',
        'survival-of-the-furthest',
        'Survival of the Furthest',
        'learning',
        'basic',
        'Evolution: copy the drivers who got furthest, change each copy a little, and driving appears.',
        'experiment',
    ),
    entry(
        'E8.2',
        'do-as-i-do',
        'Do As I Do',
        'learning',
        'basic',
        'Imitation: a network copies how you drive, and fails where you never showed it what to do.',
        'experiment',
    ),
    entry(
        'E8.3',
        'oval-champion',
        'The Oval Champion',
        'learning',
        'basic',
        'Overfitting: full marks on the road it practiced on, and off the road on every new one.',
        'experiment',
    ),
]

/**
 * Ids were "02-frozen-frustum" until D85, and links of that shape are out in the world. The id such a link means
 * now, or the id unchanged.
 */
export function currentId(id: string): string {
    return id.replace(/^\d\d-/u, '')
}

export function catalogEntry(id: string): ExhibitMeta {
    const found = CATALOG.find((item) => item.id === id)
    if (found === undefined) {
        throw new Error(`No exhibit "${id}" in the catalog`)
    }
    return found
}
