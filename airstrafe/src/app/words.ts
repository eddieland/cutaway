import type { Course } from '../core/course.ts'
import { JET, LEFT, SKI } from '../core/move.ts'
import type { Fall } from '../core/why.ts'
import type { Saying } from './lesson.ts'

/** What the player steers with. `thumb` is touch with one thumb, where the game picks the strafe side. */
export type Hand = 'keys' | 'touch' | 'thumb' | 'gamepad'

/** The names on the buttons. Hints use them, so what they say to press is what the screen shows. */
export const BUTTON_NAMES = {
    left: 'LEFT',
    right: 'RIGHT',
    jump: 'JUMP',
    ski: 'SKI',
    jet: 'JET',
    restart: 'RESTART',
    menu: 'PAUSE',
} as const

interface Hints {
    start: string
    /** By section. A section not listed says the course's own hint, which must not name a key. */
    sections: string[]
}

const HINTS: Record<Exclude<Hand, 'keys'>, Record<string, Hints>> = {
    touch: {
        'first-light': {
            start: 'Hold LEFT to walk off the edge, and keep holding it.',
            sections: [
                'The ramp is on your left: hold LEFT. Drag to look straight along it.',
                'Other side: now hold RIGHT.',
                'Hold LEFT, and drag to turn with the bend. Slowly.',
                'Hold RIGHT. Look up the ramp to climb, down it to dive.',
            ],
        },
        'open-hills': {
            start: 'Hold SKI, and drag to look down the hill.',
            sections: [
                'Hold SKI: no friction. Downhill is speed.',
                'Slide your thumb to JET to climb the rise. Slide back at the top.',
            ],
        },
    },
    thumb: {
        'first-light': {
            start: 'Tap to go. Then drag anywhere to look along the ramp.',
            sections: [
                'The ramp is on your left. Drag to look straight along it.',
                'Other side now. Look along this one.',
                'Drag to turn with the bend. Slowly.',
                'Look up the ramp to climb, down it to dive.',
            ],
        },
        'open-hills': {
            start: 'Tap to go, and drag to look down the hill.',
            sections: [
                'You are on skis: no friction. Downhill is speed.',
                'Hold JET to climb the rise. Let go at the top.',
            ],
        },
    },
    gamepad: {
        'first-light': {
            start: 'Push the left stick left to walk off the edge, and keep it there.',
            sections: [
                'The ramp is on your left: left stick left. Look straight along it.',
                'Other side: now left stick right.',
                'Left stick left, and turn your view with the bend. Slowly.',
                'Left stick right. Look up the ramp to climb, down it to dive.',
            ],
        },
        'open-hills': {
            start: 'Hold the left trigger to ski, and look down the hill.',
            sections: [
                'Hold the left trigger to ski: no friction. Downhill is speed.',
                'Hold the right trigger to jet up the rise. Let go at the top.',
            ],
        },
    },
}

export const startHint = (hand: Hand, course: Course): string =>
    hand === 'keys' ? course.spec.startHint : (HINTS[hand][course.spec.id]?.start ?? goHint(hand))

export const sectionHint = (hand: Hand, course: Course, index: number): string => {
    const own = course.sections[index]?.hint ?? ''
    return hand === 'keys' ? own : (HINTS[hand][course.spec.id]?.sections[index] ?? own)
}

/** Off the line by this much, at a ramp of normal width, is worth a word. */
export const TOO_HIGH_UNITS = 45
export const TOO_LOW_UNITS = 55

/** Once, on a ramp, while the light is there: what it is. */
export const LANDING_HINT = 'The ring is where you are going. Keep it on the arrows.'

/** A course that does not teach says nothing at its start, but only a keyboard player can be expected to find W. */
const goHint = (hand: Exclude<Hand, 'keys'>): string =>
    ({ touch: 'Hold LEFT to go.', thumb: 'Tap to go.', gamepad: 'Push the left stick to go.' })[hand]

/** Said during the count before a run goes on: what to have a finger on when it ends. */
export const readyHint = (hand: Hand, key: number): string => {
    const hold = holdWord(hand, key)
    return hold === '' ? 'Drag to look where you want to go.' : `${hold}.`
}

/** "Hold A", in the words of the hand that has to do it. Empty where the game does it by itself. */
export const holdWord = (hand: Hand, key: number): string => {
    const isLeft = key === LEFT
    if (key === SKI) {
        return { keys: 'Hold Space', touch: 'Hold SKI', thumb: '', gamepad: 'Hold the left trigger' }[hand]
    }
    if (key === JET) {
        return { keys: 'Hold Shift', touch: 'Hold JET', thumb: 'Hold JET', gamepad: 'Hold the right trigger' }[hand]
    }
    return {
        keys: isLeft ? 'Hold A' : 'Hold D',
        touch: isLeft ? 'Hold LEFT' : 'Hold RIGHT',
        thumb: '',
        gamepad: isLeft ? 'Left stick left' : 'Left stick right',
    }[hand]
}

/**
 * After a fall: the one mistake that made it, and what to do about it. Only what happened when no mistake stands out.
 * `section` is where the player is now: often not at the ramp it is about.
 */
export const fallText = (hand: Hand, fall: Fall | null, section: number): string => {
    if (fall === null) {
        return 'You fell. Go again.'
    }
    if (fall.why === 'key') {
        const hold = holdWord(hand, fall.key)
        if (hold === '') {
            return 'You fell. Go again.'
        }
        return section === fall.section
            ? `You slid off. ${hold} for as long as you are on this ramp.`
            : 'You slid off. Hold the side of a ramp for as long as you are on it.'
    }
    return {
        start: 'You missed the first ramp. Go straight off the front.',
        forward: hand === 'keys' ? 'W pushed you off the ramp. Let go of it in the air.' : 'You fell. Go again.',
        bottom: 'You slid off the bottom. Turn a little toward the ramp.',
        top: 'You went over the top. Turn a little away from the ramp.',
        low: 'You left the ramp too low. Turn a little toward it before it ends.',
        slow: 'Too slow for the gap. Turn away from the ramp first, and toward it at the end.',
    }[fall.why]
}
/** The same again where it matters: at the end of the ramp that was left too low. */
export const AT_THE_END = 'Now turn a little toward the ramp.'

/** The one thing to notice while somebody else surfs, and why it works. `key` is the strafe key it is about. */
export const noteText = (hand: Hand, { note, key }: Saying): string => {
    const isLeft = key === LEFT
    if (note === 'press') {
        return {
            keys: `W is let go. ${isLeft ? 'A' : 'D'} presses you against the ramp, and that holds you up.`,
            touch: `${isLeft ? 'LEFT' : 'RIGHT'} presses you against the ramp, and that holds you up.`,
            thumb: 'The game presses you against the ramp. That holds you up, so you only have to look.',
            gamepad: 'The left stick presses you against the ramp, and that holds you up.',
        }[hand]
    }
    if (note === 'jet') {
        return 'The jet is for the way up. Let go at the top, so that it fills again.'
    }
    if (note === 'land') {
        // It is read on the ramp, where doing it at once would push off it: so it says when. And looking alone turns
        // nobody in the air. It takes the key on that side too, which the game holds for one thumb.
        return {
            keys: 'In the air, look where you want to land and hold the key on that side. It takes both.',
            touch: 'In the air, look where you want to land and hold the button on that side. It takes both.',
            thumb: 'Look where you want to land. In the air you go where you look.',
            gamepad: 'In the air, look where you want to land and push the left stick there. It takes both.',
        }[hand]
    }
    return {
        bend: 'The ramp bends. Turn with it, and no faster than it does.',
        glide: 'Skis have no friction: every slope down turns into speed.',
    }[note]
}

export const helpFor = (hand: Hand, skiing: boolean): string => {
    if (hand === 'touch') {
        return skiing
            ? 'Left thumb on SKI, sliding to JET. Drag anywhere else to steer. LEFT and RIGHT push the jet sideways.'
            : 'Left thumb holds LEFT or RIGHT, the side the ramp is on. Drag anywhere else to look along it.'
    }
    if (hand === 'thumb') {
        return skiing
            ? 'Skis stay on. Drag anywhere to steer, hold JET to climb. Drags that start on JET steer too.'
            : 'Drag anywhere to look along the ramp. The game holds the side the ramp is on.'
    }
    if (hand === 'gamepad') {
        return skiing
            ? 'Right stick to steer, left trigger to ski, right one to jet. Top button restarts, Start pauses.'
            : 'Left stick to surf, right stick to look, bottom button hops. Top button restarts, Start pauses.'
    }
    return skiing
        ? 'Mouse to steer, Space to ski, Shift or right button to jet. R restarts, T goes back a gate, M mutes.'
        : 'Mouse and A / D to surf. R restarts, T goes back a checkpoint, Space hops, M mutes, Esc pauses.'
}
