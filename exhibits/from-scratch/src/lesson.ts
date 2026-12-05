import type { LessonStep } from '@cutaway/core'

/**
 * The captions of the hall itself, seen from the door. Each room brings its own five (its `lesson`), and the
 * exhibit swaps them in as the visitor walks. First drafts; the human rewrites these (docs/ROADMAP.md, the
 * learning loop).
 */
export function createHallLesson(probe: { inRoom: () => boolean }): LessonStep[] {
    return [
        { caption: 'Five rooms. Every screen is drawn by one page of script.' },
        { caption: 'The hall around them is drawn by your graphics card.' },
        {
            caption: 'Same steps, both. Walk in and take them apart.',
            gate: { hint: 'Tap Room', done: () => probe.inRoom() },
        },
    ]
}

type Probe = () => boolean

/** Room one: a picture is numbers, and 2D drawing copies them in order. */
export function pixelsLesson(probe: { lensOn: Probe; resized: Probe; apart: Probe; broken: Probe }): LessonStep[] {
    return [
        {
            caption: 'A picture is a grid of numbers. Put the Lens on it.',
            gate: { hint: 'Tap Lens', done: probe.lensOn },
        },
        {
            caption: 'Three numbers a pixel: red, green, blue. Fewer pixels, fewer numbers.',
            gate: { hint: 'Open Controls, drag Pixels across', done: probe.resized },
        },
        {
            caption: '2D drawing copies small pictures in, back to front.',
            gate: { hint: 'Controls: Pull the layers apart', done: probe.apart },
        },
        {
            caption: 'Nothing knows what is near. Order is everything.',
            gate: { hint: 'Tap Technique', done: probe.broken },
        },
        { caption: 'Now far things cover near ones. 3D needs a better answer.' },
    ]
}

/** Room two: land the corners, fill between, keep the nearest. */
export function trianglesLesson(probe: { stepped: Probe; lensOn: Probe; broken: Probe }): LessonStep[] {
    return [
        { caption: 'A model is triangles. The screen is one eye’s view of them.' },
        {
            caption: 'Each corner is landed on the picture, then pixels between are filled.',
            gate: { hint: 'Open Controls, drag Triangles drawn', done: probe.stepped },
        },
        {
            caption: 'Every pixel also keeps a depth. The Lens shows it.',
            gate: { hint: 'Tap Lens', done: probe.lensOn },
        },
        {
            caption: 'A new triangle only wins a pixel if it is nearer.',
            gate: { hint: 'Tap Technique', done: probe.broken },
        },
        { caption: 'Without that test, whatever is drawn last shows through.' },
    ]
}

/** Room three: who does the work, and what crosses between them. */
export function hardwareLesson(probe: { moreWorkers: Probe; broken: Probe }): LessonStep[] {
    return [
        { caption: 'Two screens, one program. Left: script, one pixel after another.' },
        { caption: 'Right: the graphics card. Every pixel at once, every frame.' },
        {
            caption: 'More script workers help, but only so much.',
            gate: { hint: 'Open Controls, drag Script workers', done: probe.moreWorkers },
        },
        {
            caption: 'The card keeps the model too. Only commands cross.',
            gate: { hint: 'Tap Technique', done: probe.broken },
        },
        { caption: 'Now every vertex crosses every frame. Watch the bytes.' },
    ]
}

/** Room four: the two small programs a graphics card is handed. */
export function shadersLesson(probe: { swapped: Probe; swaying: Probe; tapped: Probe; broken: Probe }): LessonStep[] {
    return [
        { caption: 'A shader is a small function. This one colors each pixel.' },
        {
            caption: 'Swap the function: same triangles, another picture.',
            gate: { hint: 'Open Controls, change Pixel program', done: probe.swapped },
        },
        {
            caption: 'Another runs first, once a corner, and may move it.',
            gate: { hint: 'Controls: Corner program', done: probe.swaying },
        },
        {
            caption: 'Each pixel is handed a blend of its three corners.',
            gate: { hint: 'Tap a pixel on the screen', done: probe.tapped },
        },
        {
            caption: 'Stop the blending and every triangle goes flat.',
            gate: { hint: 'Tap Technique', done: probe.broken },
        },
    ]
}

/** Room five: the same model, as each decade could draw it. */
export function erasLesson(probe: { reached: (era: number) => boolean }): LessonStep[] {
    return [
        {
            caption: 'One model, five ways. First, 1979: only its edges.',
            gate: { hint: 'Open Controls, drag Year', done: () => probe.reached(1) },
        },
        {
            caption: '1985: eight pictures of it, copied. No 3D at all.',
            gate: { hint: 'Drag Year on', done: () => probe.reached(2) },
        },
        {
            caption: '1992: triangles filled in script. One light sum each.',
            gate: { hint: 'Drag Year on', done: () => probe.reached(3) },
        },
        {
            caption: '1996: a chip fills them, lighting each corner.',
            gate: { hint: 'Drag Year on', done: () => probe.reached(4) },
        },
        { caption: '2001: a program runs per pixel. Watch light sums climb.' },
    ]
}
