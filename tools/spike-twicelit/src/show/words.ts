/** The few words of the game, and the names of the keys for whatever is in the player's hands. */
import type { PowerName } from '../play/rooms.ts'
import type { Device } from './hands.ts'

type Named = 'move' | 'jump' | 'dash' | 'strike' | 'down'

const NAMES: Readonly<Record<Device, Readonly<Record<Named, string>>>> = {
    keys: { move: '← →', jump: 'Z or Space', dash: 'C or Shift', strike: 'X', down: '↓' },
    pad: { move: 'the stick', jump: 'A', dash: 'B', strike: 'X', down: 'down' },
    touch: { move: 'your left thumb', jump: 'Jump', dash: 'Dash', strike: 'Strike', down: 'down' },
}

export function hintText(says: string, device: Device): string {
    const { move, jump, dash, strike, down } = NAMES[device]
    switch (says) {
        case 'move': {
            return `Go with ${move}`
        }
        case 'jump': {
            return `Hold ${jump} to jump higher`
        }
        case 'dash': {
            return `Jump, and ${dash} at the top of it`
        }
        case 'strike': {
            return device === 'touch' ? 'Strike what comes at you' : `Strike with ${strike}`
        }
        case 'down': {
            const how = device === 'touch' ? 'Slide your left thumb down' : `Hold ${down}`
            return `${how} to drop through a thin floor`
        }
        case 'back': {
            return `Jump, ${dash} away, ${dash} again: back into your cast, and up`
        }
        case 'weight': {
            return `Stand on the plate, then ${dash}: your cast stays on it`
        }
        case 'burst': {
            return `Beside the crack: ${dash} away, ${dash} back`
        }
        default: {
            return says
        }
    }
}

export const GIFTS: Readonly<Record<PowerName, { title: string; says: (dash: string) => string }>> = {
    back: {
        title: 'The Way Back',
        says: (dash) =>
            `A dash has always left a cast of you behind. Now it keeps an ember. Press ${dash} again and your flame ` +
            'leaps back into it, wherever it hangs, and gives a small hop.',
    },
    weight: {
        title: 'Weight',
        says: () =>
            'Your cast is as heavy as you are. It holds a plate down while you run, it stops what is thrown, and ' +
            'what hunts you may take it for you.',
    },
    burst: {
        title: 'The Burst',
        says: () =>
            'When your flame leaps back into a cast, the old wax bursts. Cracked walls do not stand it. Few things do.',
    },
}

export function dashName(device: Device): string {
    return NAMES[device].dash
}

export function goOnText(device: Device): string {
    return device === 'touch' ? 'Tap to go on' : `${NAMES[device].jump} to go on`
}
