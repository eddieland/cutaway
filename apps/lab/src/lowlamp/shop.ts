/** What the camp sells. The prices were set by the bots in tools/lowlamp: change one, then run them again. */
export type Line = 'pick' | 'bag' | 'lamp' | 'feet' | 'way' | 'bomb' | 'help'

export const LINES: readonly Line[] = ['pick', 'bag', 'lamp', 'feet', 'way', 'bomb', 'help']

export interface Tier {
    name: string
    /** What it changes in the hand, in a few words. */
    does: string
    price: number
}

export type Levels = Record<Line, number>

/** Level 0 is what you start with, so the first tier for sale is level 1. */
export const SHOP: Readonly<Record<Line, readonly Tier[]>> = {
    pick: [
        { name: 'Iron pick', does: 'One blow where you needed two.', price: 12 },
        { name: 'Long pick', does: 'A blow goes through and breaks the tile behind.', price: 120 },
        { name: 'Drill', does: 'No more blows. Lean on the rock and walk.', price: 2600 },
        { name: 'Wide drill', does: 'Cuts a road three tiles wide, even through the old walls.', price: 10400 },
    ],
    bag: [
        { name: 'Satchel', does: 'Holds 12. Ore beside your path jumps in.', price: 12 },
        { name: 'Basket', does: 'Holds 20. Touch one piece and its whole vein comes.', price: 75 },
        { name: 'Long arm', does: 'Holds 26. Ore two tiles away comes too.', price: 900 },
        { name: 'Balloon', does: 'Holds 34. Once a trip it flies a bag home and sells it.', price: 1500 },
        { name: 'Three balloons', does: 'Holds 46. Three times a trip.', price: 12000 },
    ],
    lamp: [
        { name: 'Glass lamp', does: 'Burns 45 seconds, and you see twice as much.', price: 12 },
        { name: 'Glint lamp', does: '65 seconds. Ore answers it from far out in the dark.', price: 95 },
        { name: 'Mirror lamp', does: '90 seconds. Its light goes into the rock.', price: 1350 },
        { name: 'Sun lamp', does: '2 minutes of broad daylight.', price: 11200 },
    ],
    feet: [
        { name: 'Boots', does: 'You run.', price: 55 },
        { name: 'Waxed coat', does: 'Water no longer slows you or eats the lamp.', price: 260 },
        { name: 'Iron soles', does: 'Stand on the hot rock as long as you like.', price: 5600 },
    ],
    way: [
        { name: 'Rope', does: 'Hangs in your shaft. Climb twice as fast.', price: 45 },
        { name: 'Winch', does: 'One tap pulls you home, fast. The lamp pays the same.', price: 640 },
        { name: 'Lift', does: 'One tap also takes you back down to where you left.', price: 6900 },
    ],
    bomb: [
        { name: 'Bombs', does: 'Two a trip. Boulders, walls, gas: all of it goes.', price: 400 },
        { name: 'Big bombs', does: 'Four a trip, and you will want to run.', price: 9000 },
    ],
    help: [
        { name: 'A helper', does: 'Small, made of clay. Digs while you watch.', price: 4800 },
        { name: 'Two more', does: 'Three candles in the dark that are not yours.', price: 8600 },
        { name: 'Three more', does: 'Six. They hum.', price: 16000 },
    ],
}

export const NEW_LEVELS: Readonly<Levels> = { pick: 0, bag: 0, lamp: 0, feet: 0, way: 0, bomb: 0, help: 0 }

export const PICK_POWER = [1, 2, 5, 14, 80] as const
export const BAG_SIZE = [8, 12, 20, 26, 34, 46] as const
export const LAMP_S = [30, 45, 65, 90, 120] as const
/** How far the lamp shines, in tiles of open space. */
export const LAMP_REACH = [4.4, 5.8, 6.8, 8, 11] as const
/** What a tile of rock costs the light: the lower, the deeper it goes in. */
export const ROCK_DIMS = [2.6, 2.4, 2.2, 1.5, 1.4] as const
export const BALLOONS = [0, 0, 0, 0, 1, 3] as const
export const BOMBS = [0, 2, 4] as const
export const BLAST_REACH = [0, 2.3, 3.4] as const
export const HELPERS = [0, 1, 3, 6] as const
export const ORE_VALUE = [2, 8, 32, 170, 560] as const
export const RICH_TIMES = 4

export function nextTier(levels: Levels, line: Line): Tier | undefined {
    return SHOP[line][levels[line]]
}
