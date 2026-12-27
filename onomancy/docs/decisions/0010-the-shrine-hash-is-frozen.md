# 0010. The shrine hash is frozen, and its constants are not balance

Status: accepted. Date: 2026-09-05.

## Context

ADR 0007 says the shrine is a hash: a keyword becomes a creature by
arithmetic, not by a model. The shrine change implements that, and the
implementation runs into a rule.

`src/sim` forbids numeric literals other than -1, 0, 1, and 2. The rule's
purpose (ADR 0003) is that every balance constant lives in
`src/content/data/tuning.json`, where a designer can change it and read the
diff without reading TypeScript. A hash is built out of numeric literals --
offset bases, primes, finaliser multipliers, gamma constants -- and there are
a dozen of them.

They are not balance constants. Changing one does not make the game harder or
easier; it makes every keyword name a different creature. A player who found
a creature they liked and told a friend the word for it would find the word
now means something else. The hash is the one number in this project that
must never change, and `tuning.json` is the file the project promises can
change freely.

Three homes were considered:

- **`tuning.json`.** Rejected. Putting the one thing that must not change into
  the file that exists to be changed invites exactly the edit it must not get,
  and the harness's own workflow rule ("no tuning change lands without a
  snapshot diff") would treat a hash change as a balance pass.
- **A separate `shrine.json` content file.** Rejected for the same reason with
  less force. `src/content` is "a diff reviewable without reading TypeScript",
  which is an invitation.
- **`src/sim/hash.ts`, behind a one-file ESLint override.** Accepted.

## Decision

The shrine's digest, and every constant it uses, lives in `src/sim/hash.ts`.

1. **The file is frozen.** Once it has landed it is never edited. A different
   hash is a new exported function with `SHRINE_VERSION` 2 or higher, added
   beside the version-1 function, never an edit to it. `SHRINE_VERSION` 1
   always names the function that shipped. AGENTS.md carries the rule
   alongside "Do not edit `docs/design.md`".
2. **The numeric-literal boundary rule gains one exception**, scoped to
   exactly `src/sim/hash.ts` by an `eslint.config.js` override that turns off
   `@typescript-eslint/no-magic-numbers` and nothing else. Every other rule
   that applies to `src/sim` -- no I/O, no floats, no `Math.pow`, integer
   arithmetic only -- still applies to it.
3. **The pinned vectors are the contract.** `test/fixtures/shrine-vectors.json`
   holds keyword-to-digest and keyword-to-origin entries computed once at
   implementation. The digest half is never updated. The origin half may move
   only in a commit that changes content or tuning and says so.

The reading from digest to creature is *not* frozen: it lives in
`src/sim/systems/shrine.ts` and reads its bands from `tuning.json`, because
how wide a band is *is* balance. The split is the point of this ADR: the
digest is the algorithm and the bands are the tuning.

## Consequences

- A keyword names the same creature forever, or names a different one only by
  a deliberate act that fails a committed test first.
- The exception is auditable: one file, one rule, one override block, and a
  test that the override matches one file.
- The bands stay tunable, and a band change moves every reading
  monotonically rather than reshuffling the population (the shrine spec
  asserts both monotonicity properties).
- A second hash version is possible without touching the first. Which version
  a new farm uses is a later product decision; nothing here needs it.
- The cost is that a reviewer must know the exception exists. AGENTS.md and
  the file header both say so, and the header points back here.
