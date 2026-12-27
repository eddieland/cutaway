/**
 * The canonical keyword: NFC, trimmed, and frozen (ADR 0015).
 *
 * The shrine hashes the code points it is given and has no opinion about
 * what a player typed; this is that opinion, and it lives here because it is
 * a client rule and not a game rule. Two things and no others: the same glyph
 * reaches a text field as different code points from different keyboards with
 * no visible difference, and a space at the edge of a keyword is invisible in
 * a text field and in a message to a friend. Everything past those -- case
 * folding, collapsing interior runs, stripping punctuation -- is a rule that
 * would have to be frozen forever, and each of them is refused by name in
 * ADR 0015.
 *
 * Frozen the way `src/sim/hash.ts` is frozen: a different rule is
 * `canonicalKeyword2` with `KEYWORD_CANON_VERSION` 2 beside it, never an edit
 * to this one. Every keyword a player has shared depends on it.
 *
 * Where it applies is as much of the rule as what it does. Clients call it on
 * text a player types, at the input boundary. Nothing calls it on a
 * command-line flag (the headless CLI is the sim's own door and the harness
 * runs through it; a flag is exact), on a keyword read from a save (that is
 * the string the sim hashed), or inside `startSession` (so the portal cannot
 * canonicalise twice).
 */

/** Bumped only by a new function beside this one. Never by an edit to it. */
export const KEYWORD_CANON_VERSION = 1

/**
 * `raw` as the shrine should see it when a player typed it.
 *
 * Idempotent: NFC is idempotent, trimming is idempotent, and trimming an NFC
 * string leaves it in NFC, because no whitespace character composes with a
 * neighbour. The empty string is a keyword and comes back as itself, which is
 * what whitespace-only input becomes.
 */
export function canonicalKeyword(raw: string): string {
    return raw.normalize('NFC').trim()
}
