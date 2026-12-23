import type { CourseSpec } from './course.ts'

/** Four ramps, under a minute: one idea each. */
export const FIRST_LIGHT: CourseSpec = {
    id: 'first-light',
    title: 'First Light',
    about: 'Learn to surf in under a minute.',
    startHint: 'Walk off the edge with W. Then let go of W and do not touch it again.',
    startDrop: 230,
    pieces: [
        {
            kind: 'ramp',
            name: 'hold',
            length: 4400,
            side: 'right',
            pitchDeg: 6,
            turnDeg: 0,
            width: 340,
            faceDeg: 52,
            hint: 'The ramp is on your left: hold A. Look straight along it.',
        },
        { kind: 'gap', length: 260, speed: 900 },
        {
            kind: 'ramp',
            name: 'swap',
            length: 4400,
            side: 'left',
            pitchDeg: 5,
            turnDeg: 0,
            width: 340,
            faceDeg: 52,
            hint: 'Other side: now hold D.',
        },
        { kind: 'gap', length: 420, speed: 1150 },
        {
            kind: 'ramp',
            name: 'bend',
            length: 5200,
            side: 'right',
            pitchDeg: 5,
            turnDeg: 45,
            width: 340,
            faceDeg: 52,
            hint: 'Hold A, and turn your view with the bend. Slowly.',
        },
        { kind: 'gap', length: 620, speed: 1350 },
        {
            kind: 'ramp',
            name: 'fly',
            length: 5200,
            side: 'left',
            pitchDeg: 4,
            turnDeg: -40,
            width: 320,
            faceDeg: 53,
            hint: 'Hold D. Look up the ramp to climb, down it to dive.',
        },
        { kind: 'gap', length: 900, speed: 1500 },
    ],
}

/** The real course: longer gaps, bends both ways, and faces that narrow and steepen toward the end. */
export const LONG_WATER: CourseSpec = {
    id: 'long-water',
    title: 'Long Water',
    about: 'Eleven ramps, bends both ways, and gaps you have to aim.',
    startHint: '',
    startDrop: 230,
    pieces: [
        { kind: 'ramp', name: 'slip', length: 3200, side: 'right', pitchDeg: 7, turnDeg: 0, width: 260, faceDeg: 54 },
        { kind: 'gap', length: 420, speed: 1000 },
        { kind: 'ramp', name: 'lean', length: 4600, side: 'left', pitchDeg: 5, turnDeg: -60, width: 260, faceDeg: 54 },
        { kind: 'gap', length: 620, speed: 1250 },
        { kind: 'ramp', name: 'hook', length: 5600, side: 'right', pitchDeg: 4, turnDeg: 62, width: 250, faceDeg: 54 },
        { kind: 'gap', length: 800, speed: 1400 },
        // Bends away from its own ridge: the face is a bowl that throws you up it.
        { kind: 'ramp', name: 'bowl', length: 4000, side: 'right', pitchDeg: 4, turnDeg: -28, width: 250, faceDeg: 54 },
        { kind: 'gap', length: 900, speed: 1500 },
        // The only one that rises. Speed is all that carries you.
        { kind: 'ramp', name: 'climb', length: 3000, side: 'left', pitchDeg: -5, turnDeg: 0, width: 240, faceDeg: 55 },
        { kind: 'gap', length: 900, speed: 1350 },
        { kind: 'ramp', name: 'pour', length: 5200, side: 'left', pitchDeg: 6, turnDeg: -70, width: 240, faceDeg: 55 },
        { kind: 'gap', length: 1000, speed: 1550 },
        { kind: 'ramp', name: 'thread', length: 3600, side: 'right', pitchDeg: 4, turnDeg: 0, width: 200, faceDeg: 57 },
        { kind: 'gap', length: 1100, speed: 1650 },
        { kind: 'ramp', name: 'wheel', length: 8400, side: 'right', pitchDeg: 2.5, turnDeg: 90, width: 240, faceDeg: 55 },
        { kind: 'gap', length: 1200, speed: 1650 },
        { kind: 'ramp', name: 'answer', length: 4400, side: 'left', pitchDeg: 4, turnDeg: 40, width: 230, faceDeg: 55 },
        { kind: 'gap', length: 1200, speed: 1750 },
        { kind: 'ramp', name: 'edge', length: 3600, side: 'right', pitchDeg: 3, turnDeg: -20, width: 200, faceDeg: 57 },
        { kind: 'gap', length: 1300, speed: 1800 },
        { kind: 'ramp', name: 'last', length: 4200, side: 'left', pitchDeg: 7, turnDeg: 0, width: 200, faceDeg: 57 },
        { kind: 'gap', length: 1600, speed: 2000 },
    ],
}

export const COURSES = [FIRST_LIGHT, LONG_WATER]
