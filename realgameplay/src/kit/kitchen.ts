// What there is in the Duke's kitchen (bake/kitchen.ts), by name.

/** Dinner. Each fits a ball of radius 1 and shows its good side to +z. */
export const DISHES = ['burger', 'donut', 'drumstick', 'pizza', 'cheese', 'cupcake'] as const
/** `frame` goes around a front 7.44 wide and 10.2 high, standing on y = 0, with the `wall` behind it. A pin
 *  is a point at the origin, a rod up from there, a metre long, to be stretched, and a ring on its end. */
export type Piece = (typeof DISHES)[number] | 'pinRod' | 'pinTip' | 'pinRing' | 'fork' | 'toque' | 'frame' | 'wall'
