# 0015. The canonical keyword is NFC and trim, and it is frozen

Status: accepted. Date: 2026-09-11.

## Context

The shrine hashes the code points it is given and nothing else (ADR 0007,
ADR 0010). Any string is a keyword, the empty one included; there is no
lookup table, no reserved word, and no rule about what a keyword may look
like. The shrine change deliberately deferred the question of what a player
*typed* to whoever collects the typing, because a canonicalisation inside
the sim would be a second frozen function nobody had designed yet.

A client is the first thing that collects typing, so the question is now
due. Two cases make it unavoidable. The same glyph reaches a text field as
different code points from different keyboards and platforms -- `ä` as one
code point or as `a` plus a combining diaeresis -- with no visible
difference and no way for a player to tell which they produced; a creature
that depends on which laptop typed its name is not shareable, and sharing a
keyword is the whole of the shrine's promise. And a trailing space is
invisible in a text field and in a message to a friend.

Everything past those two is a rule that would have to be frozen forever,
because a canonicalisation that changes reseats every creature whose
keyword it touches.

## Decision

`canonicalKeyword(raw) = raw.normalize('NFC').trim()`. Nothing else, and it
does not change.

1. **NFC**, so two encodings of one glyph are one keyword and one creature.
2. **Trim** of leading and trailing whitespace, because a space at the edge
   is invisible.
3. **No case folding.** Case is visible, `Fable` and `fable` are already
   two pinned creatures in the shrine vectors, and folding is
   locale-dependent in ways NFC is not.
4. **No collapsing of interior whitespace**, no substitution of any
   character, no length rule. A double space is visible enough, and every
   rule added here is a rule frozen forever.
5. **The empty string is still a keyword.** After trimming, whitespace-only
   input is the empty keyword, which the shrine accepts. A client does not
   second-guess the sim about what is a creature.
6. **Where it applies.** Clients apply it to text a player types, at the
   input boundary, by calling the portal. It is not applied to a keyword
   given as a command-line flag (the CLI's headless mode is the sim's own
   door and the harness runs through it; a flag is exact), nor to a keyword
   read from a save (a save holds the string the sim hashed), nor inside
   `startSession` (so the portal cannot canonicalise twice, or canonicalise
   a save). The play mode draws the same line: flags exact, prompts
   canonical.
7. **Frozen, like the hash.** `KEYWORD_CANON_VERSION` is 1 and
   `test/fixtures/keyword-vectors.json` pins raw-to-canonical pairs. A
   different rule is `canonicalKeyword2` with version 2 beside it, never an
   edit to this one.

## Consequences

- A keyword typed on any keyboard reads to the same creature, and a
  keyword pasted with a trailing space is not a second creature.
- The sim is untouched: this is a client rule enforced above the sim, and
  `consultShrine` still hashes exactly what it is handed.
- Case stays meaningful, so a player can distinguish two creatures by
  capitalisation and the shrine's vectors keep meaning what they say.
- The stability risk is `String.prototype.normalize`: it follows the
  engine's Unicode version. NFC is stable for assigned characters under
  the Unicode stability policy, but a code point unassigned in one engine
  and assigned in a later one could normalise differently there, and a
  creature seated under the older engine would move. We accept this. The
  vectors would catch it on the cases that matter, and the alternative --
  shipping a normalisation table -- is a big-number library by another
  name, which AGENTS.md's YAGNI rule already refuses.
- A player who wants `Fable` and `fable` to be one creature cannot have it,
  and that is a decision, not an oversight.
