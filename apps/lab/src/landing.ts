import type { Wing } from '@cutaway/kit'
import type { MadeSection } from '@cutaway/shell'

/**
 * The words on the landing page under the hero. Numbers here are measurements, with their source beside them: the
 * device pass in docs/ARCHITECTURE.md ("Measured again: 2026-12-17"). Change them when a new pass changes them.
 */

export const ABOUT =
    'Cutaway is a gallery of small real-time graphics exhibits that run in the browser, on a phone or a laptop. ' +
    'Each one takes a single technique that games use to draw big worlds fast, shows it working inside the scene, ' +
    'and hands you the switch that turns it off.'

/** Each wing opens with its best exhibit's film and a line on what the wing is about. */
export const WING_INTROS: Readonly<Record<Wing, { readonly exhibit: string; readonly lede: string }>> = {
    foundations: {
        exhibit: 'hello-xray',
        lede:
            'Every exhibit uses the same instruments: a Lens that shows what the technique decided, an observer ' +
            'that steps outside the camera, and a switch that breaks it. Start here to learn to read them.',
    },
    culling: {
        exhibit: 'frozen-frustum',
        lede:
            'The fastest object to draw is the one never sent. Decide what not to draw by frustum, by hierarchy, ' +
            'on the GPU and behind walls, then draw less of whatever is left.',
    },
    streaming: {
        exhibit: 'horizon',
        lede:
            'A world bigger than memory has to arrive while you move through it: in the right order, a piece at a ' +
            'time, and without a hitch.',
    },
    scale: {
        exhibit: 'flow',
        lede:
            'Hundreds of thousands of things moving with purpose: stepped on the GPU, steered by one shared map ' +
            'instead of a path each, and animated from a table.',
    },
    frame: {
        exhibit: 'where-the-milliseconds-go',
        lede:
            'A frame is a sequence of passes, each with a cost. Take it apart, time each pass, and draw fewer pixels ' +
            'when it runs long.',
    },
    worlds: {
        exhibit: 'infinite',
        lede:
            'Places made from rules instead of files: a seed, noise, blocks, rooms and doors, each a pure function ' +
            'of a number and a position.',
    },
    capstone: {
        exhibit: 'siege',
        lede:
            'Everything at once: one city that streams, culls on the GPU, picks its detail and fills with walkers, ' +
            'and a small game built from the same parts.',
    },
    learning: {
        exhibit: 'survival-of-the-furthest',
        lede:
            'An experiment. Small cars, seen from above, that nobody programmed to drive: a crowd that evolves, a ' +
            'student that copies you, and a champion that fails its exam. The page trains them while you watch.',
    },
}

export const MADE: MadeSection = {
    items: [
        {
            heading: 'Agents write the code',
            body:
                'Coding agents wrote every exhibit, package and tool here, under one rulebook: implement the ' +
                'technique by hand so that it can be shown, keep the simulation deterministic, and never weaken a ' +
                'check to get a green build. Every choice between real alternatives is written down with its cost.',
        },
        {
            heading: 'A human predicts and measures',
            body:
                'Before each build a person writes down what they expect. After it they run the device pass on a ' +
                'real phone: one tap opens every exhibit in turn and records its frame times, pass by pass. Then ' +
                'they explain the gap in their own words. Agents cannot hold a phone.',
        },
        {
            heading: 'Checked without a GPU',
            body:
                'Every exhibit has capture shots that headless Chromium opens on each change; a blank canvas, a ' +
                'console warning or a counter out of range fails the build. The films on this page come from the ' +
                'same harness, from fixed seeds at a fixed time step.',
        },
    ],
    figures: [
        { value: '50 of 50', label: 'exhibits at 60 fps; frame p95 17 ms in all but E5.2 (20 ms)' },
        { value: '6 ms', label: 'the most script in a frame, p95 (E2.6; the budget is 5)' },
        { value: '0.03 ms', label: 'of GPU to cull 8,000 walkers (E7.1)' },
        { value: '5 min', label: 'soak of E3.3 with no drift in frame time' },
    ],
    source:
        'iPhone 18 Pro Max, iOS 27.2.1, Chrome 159, WebGPU at pixel ratio 2: the device pass of 17 December ' +
        '2026. It is the one phone measured, and a fast one: these numbers are not a floor.',
}
