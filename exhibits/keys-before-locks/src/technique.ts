/**
 * E6.13 Keys Before Locks: a level's order is designed on its graph.
 *
 * E6.5 made a dungeon as a graph first: rooms are its points and corridors its lines. A locked door is a line
 * that cannot be crossed without its key, and that is all a designer needs to give a level an order: first this
 * part, then the key, then the part behind the door. Two things can go wrong, and each has a rule.
 *
 *   A lock that can be walked round orders nothing. So a lock goes only on a corridor with no way round it:
 *   one whose closing cuts the exit off from the entrance. Graph people call that a bridge.
 *
 *   A key behind its own door ends the game. So keys are placed in the order the doors open: key 1 among the
 *   rooms that can be reached with no key at all, key 2 among the rooms that key 1 opened, and so on. Whatever
 *   the player holds, the next key is somewhere they can already walk to.
 *
 * Then prove it, as E6.5 proved every room could be reached. The solver below walks every (room, keys held) the
 * player could ever be in, and the level can be finished if one of them is the exit.
 *
 * Everything here reads the dungeon's graph and nothing else: `rooms.length`, and each corridor's two rooms.
 *
 * The code is in `core` (level-design.ts), since E6.14 A Thousand Dungeons uses the solver as one of its
 * measures. Read it there: `designLevel` is the two rules, and `solve` is the proof.
 */
export {
    ENTRANCE,
    MAX_LOCKS,
    bridgesTo,
    designLevel,
    exitOf,
    locksBefore,
    locksWalkedRound,
    routeTo,
    solve,
    walkRooms as walk,
} from '@cutaway/core'
export type { Level, LevelSettings, Solution } from '@cutaway/core'
