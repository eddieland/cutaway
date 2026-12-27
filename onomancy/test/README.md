# test

Unit and property tests, written with Vitest and fast-check. The path aliases
in `tsconfig.json` resolve here through `vitest.config.ts`.

`helpers.ts` and `arbitraries.ts` are shared fixtures rather than test files.
The committed content is the fixture, and there is no mock sim.

Keep in mind that unit tests will never tell us the economy is broken. The
balance harness in `src/harness` is the real test suite. Tests here guard
mechanics and invariants, such as replay determinism, monotone lifespan, and
stat caps. They do not guard balance.

## Committed fixtures

Five things are pinned outcomes rather than inputs. Each one moves only in a
commit that says so.

| Fixture | Guards | Regenerate when |
| --- | --- | --- |
| `shrine-vectors.json` | keyword to digest, and keyword to origin | never for the digest half. For the origin half, only on a content or tuning change (ADR 0010). It has no generator: update it by hand and explain the change. |
| `battle-vectors.json` | fifty outcomes of the plain resolver, replayed with both sides knowing only the innate blow | only on a deliberate change to battle resolution or to a `battle.*` key |
| `battle-log-golden.json` | one fixed battle's narrated log, one event per line | only on a change to battle resolution, to a technique the fixture names, or to a `battle.*` key |
| `keyword-vectors.json` | raw keyword to canonical keyword, including a normalisation pair and a case pair | never. `canonicalKeyword` is frozen (ADR 0015). A different rule is a new function with a new version beside it. |
| `fixtures/scenes/*.txt` | the portal's text render of each committed scene, one fact per line | on any change to a view, to the text renderer, or to a scene's log |

`tools/battle-vectors.ts`, `tools/battle-log-golden.ts`, and `tools/scenes.ts`
regenerate the fixtures that have a generator.

The golden log's combatants are fixed by hand rather than replayed from a
keyword. A training or shrine tuning change therefore cannot move it. It moves
only when combat does, which makes it a readable diff of a combat change. Its
`stone-wall` block and its `ram` damage sit where a single point either way
changes the arithmetic. A nudge to `ram`'s `power`, its `bypass`, or
`battle.hit.base` therefore fails the test rather than passing unnoticed.

Regenerate the log with `pnpm tsx tools/battle-log-golden.ts`. Read the diff,
and say in the commit message that it moves the golden log. A failing golden
test is never a test to fix.

## The scenes

`src/portal/scenes.json` holds seven committed action logs. They are the first
month, an open moment, a full kit, a meet month, an empty purse, a death, and the month after
a succession. Each one is a `(seed, keyword, actions)` triple. Each comes from
the reference keyword and one fixed seed, so each replays bit for bit. The
file lives under `src/portal` rather than here. A client loads a scene by id,
and `src` must not import `test`.

`scenes.test.ts` does three things with them:

- It asserts each scene's *condition*. The full-kit creature has no prospects.
  The purse-empty one cannot pay the cheapest meet at its own rank, and it is
  still alive. A sim or content change that breaks a scene's premise is then a
  red test that names the scene.
- It asserts that every leaf of every view is on the rendered page.
- It pins the render itself as a golden under `fixtures/scenes/`, and the
  lineage beside it as `<id>.lineage.txt`.

Regenerate the logs with `pnpm tsx tools/scenes.ts`, and the goldens with
`pnpm test -u`, in that order. Read both diffs. Neither is a test to fix. A
moved golden is a moved view, and a broken condition is a moved mechanic.

The keyword vectors are the one fixture with nothing to generate. The pairs
cover the four cases ADR 0015 decides. Those cases are edge whitespace, two
normalisation forms of one glyph, case, and the empty keyword. The rule that
reads them never changes.
