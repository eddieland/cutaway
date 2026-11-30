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
]
