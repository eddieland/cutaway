# Coverage findings

Read off `pnpm coverage` on the tree as of this change. Report-only: nothing
below fails a gate, and nothing below is fixed here. This is the diagnostic
the coverage script exists to produce (task 3.4).

## `src/sim/systems/battle.ts`

96.92% statements, 94.44% branches, 100% functions. Two uncovered spots,
and they are the same fact seen from both sides of a call:

- **`attacksThisTick`, the neither-ready fall-through** (`return []`). The
  10 fast-check properties over `resolveBattle` never call it with both
  fighters below the tempo threshold.
- **`resolveBattle`, the `attacks.length === 0` break.** Never taken, for
  the same reason.

Both are unreachable rather than untested. The loop advances by
`min(ticksUntilReady(mine), ticksUntilReady(yours))` before calling
`attacksThisTick`, so on entry at least one side has always crossed the
threshold. The only way in is a non-finite skip, and that case breaks out
one line earlier. So neither is a generator gap that a wider arbitrary would
close: they are defensive guards on a condition the caller has already
established.

Worth revisiting only if the tempo advance ever stops being a jump to the
next ready tick. A property that asserts `attacksThisTick` returns a
non-empty list for every state the loop can reach would pin that down,
and is the shape of the test to write if it does.

## Elsewhere

`src/content/validate.ts` at 78.94% branch is the lowest in the tree: the
unreached branches are individual zod rejection paths that no fixture
triggers. `src/policies/index.ts` at 66.66% statements is a dispatch table
whose default arm is unused. Neither is in scope here.
