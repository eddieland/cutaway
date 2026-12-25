/**
 * Every picture in the game, by name. The game asks for a name and a frame and never knows how it was made. A PNG
 * named after a sprite and put in ./sprites/ takes the place of the drawing, with no other change: see SPRITES.md.
 */
export interface Sprite {
    w: number
    h: number
    /** Side by side in one strip, from left to right. */
    frames: number
    what: string
}

export const SPRITES = {
    'hero-idle': { w: 16, h: 16, frames: 2, what: 'stands and breathes, faces right' },
    'hero-walk': { w: 16, h: 16, frames: 4, what: 'walks, faces right' },
    'hero-climb': { w: 16, h: 16, frames: 2, what: 'climbs or slides, seen from behind' },
    'hero-dig-side': { w: 16, h: 16, frames: 2, what: 'pick raised, pick down; faces right' },
    'hero-dig-down': { w: 16, h: 16, frames: 2, what: 'pick raised, pick down; digs below' },
    'hero-dig-up': { w: 16, h: 16, frames: 2, what: 'pick low, pick high; digs above' },
    'hero-drill-side': { w: 16, h: 16, frames: 2, what: 'leans on the drill, faces right' },
    'hero-drill-down': { w: 16, h: 16, frames: 2, what: 'stands on the drill' },
    'hero-drill-up': { w: 16, h: 16, frames: 2, what: 'holds the drill over the head' },
    'hero-out': { w: 16, h: 16, frames: 1, what: 'asleep on the ground, lamp out' },
    'helper-walk': { w: 16, h: 16, frames: 2, what: 'the small clay helper, a candle on its head' },
    'helper-dig': { w: 16, h: 16, frames: 2, what: 'the helper scratches at the rock' },
    'ground-1': { w: 16, h: 16, frames: 4, what: 'loam, solid; four that tile with each other' },
    'ground-2': { w: 16, h: 16, frames: 4, what: 'blue clay, solid' },
    'ground-3': { w: 16, h: 16, frames: 4, what: 'slate, solid' },
    'ground-4': { w: 16, h: 16, frames: 4, what: 'hot basalt, solid' },
    'ground-5': { w: 16, h: 16, frames: 4, what: 'the old walls, brick, solid' },
    'dug-1': { w: 16, h: 16, frames: 2, what: 'the back of a dug tunnel in loam, dark and quiet' },
    'dug-2': { w: 16, h: 16, frames: 2, what: 'the same in clay' },
    'dug-3': { w: 16, h: 16, frames: 2, what: 'the same in slate' },
    'dug-4': { w: 16, h: 16, frames: 2, what: 'the same in basalt' },
    'dug-5': { w: 16, h: 16, frames: 2, what: 'the back wall of the halls; the second is a pillar' },
    'rim-1': { w: 16, h: 16, frames: 4, what: 'over loam that borders a tunnel: top, right, bottom, left edge' },
    'rim-2': { w: 16, h: 16, frames: 4, what: 'the same for clay' },
    'rim-3': { w: 16, h: 16, frames: 4, what: 'the same for slate' },
    'rim-4': { w: 16, h: 16, frames: 4, what: 'the same for basalt' },
    'rim-5': { w: 16, h: 16, frames: 4, what: 'the same for the old walls' },
    grass: { w: 16, h: 16, frames: 2, what: 'over the top row of loam, clear below' },
    sand: { w: 16, h: 16, frames: 2, what: 'loose sand that falls' },
    boulder: { w: 16, h: 16, frames: 1, what: 'a hard stone, over the ground' },
    gas: { w: 16, h: 16, frames: 2, what: 'a pocket of gas in slate, breathing' },
    'ore-1': { w: 16, h: 16, frames: 3, what: 'copper over the ground: in the rock, rich, lying loose' },
    'ore-2': { w: 16, h: 16, frames: 3, what: 'jade, the same three' },
    'ore-3': { w: 16, h: 16, frames: 3, what: 'amber, the same three' },
    'ore-4': { w: 16, h: 16, frames: 3, what: 'ember, the same three; it glows' },
    'ore-5': { w: 16, h: 16, frames: 3, what: 'star glass, the same three' },
    cracks: { w: 16, h: 16, frames: 3, what: 'over a tile that is being broken: a little, half, nearly' },
    water: { w: 16, h: 16, frames: 2, what: 'the top 3 rows are the surface; the game cuts it to the level' },
    rope: { w: 16, h: 16, frames: 1, what: 'a rope down the middle, tiles upward' },
    bomb: { w: 16, h: 16, frames: 2, what: 'a bomb, its fuse flickering' },
    balloon: { w: 16, h: 32, frames: 2, what: 'the paper balloon that carries a full bag home' },
    'lost-bag': { w: 16, h: 16, frames: 1, what: 'the bag, where your light went out' },
    'old-lamp': { w: 16, h: 32, frames: 3, what: 'an old standing lamp: dark, then two frames burning' },
    seal: { w: 16, h: 16, frames: 1, what: 'the door above the last room' },
    'great-lamp': { w: 80, h: 112, frames: 3, what: 'what waits at the bottom: dark, then two frames burning' },
    tent: { w: 64, h: 48, frames: 1, what: 'the camp: a tent with a light inside' },
    fire: { w: 16, h: 16, frames: 3, what: 'the camp fire' },
    winch: { w: 32, h: 32, frames: 2, what: 'the winch over the shaft, once it is bought' },
    tree: { w: 32, h: 64, frames: 2, what: 'two bare trees' },
    'icon-pick': { w: 16, h: 16, frames: 1, what: 'in the shop' },
    'icon-bag': { w: 16, h: 16, frames: 1, what: 'in the shop' },
    'icon-lamp': { w: 16, h: 16, frames: 1, what: 'in the shop' },
    'icon-feet': { w: 16, h: 16, frames: 1, what: 'in the shop' },
    'icon-way': { w: 16, h: 16, frames: 1, what: 'in the shop' },
    'icon-bomb': { w: 16, h: 16, frames: 1, what: 'in the shop' },
    'icon-help': { w: 16, h: 16, frames: 1, what: 'in the shop' },
    'icon-coin': { w: 16, h: 16, frames: 1, what: 'beside every price' },
} as const satisfies Record<string, Sprite>

export type SpriteName = keyof typeof SPRITES
