/**
 * E8.1 Survival of the Furthest: learning with nobody to copy.
 *
 * A driver is a small network (`packages/sim/src/brain.ts`): 90 numbers, its weights, that turn what it senses into
 * steering. A crowd of drivers is one long array with 90 numbers a driver. This page is all the learning there is:
 *
 *   let every driver drive until it leaves the road
 *   the next crowd is copies of the drivers who got furthest, with every weight changed a little
 *   again
 *
 * Nothing here looks inside a driver, knows what steering is, or says what a good driver would have done. It only
 * asks how far each one got.
 *
 * The rule itself is `packages/sim/src/breeding.ts`, since E8.3 breeds with it too: read `breed` first, then
 * `pickParent`. `breed-gpu.tsl.ts` is that same page as a compute shader, for a crowd of thousands.
 */
export { CONTEST, breed, champion, createCrowd, firstGeneration, pickParent, type Crowd } from '@cutaway/sim'
