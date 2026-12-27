## Why

Three classes of regression can reach `main` today without any gate
objecting. A committed `it.only` silently reduces the suite from 267 tests to
1 and CI still reports green, which matters more here than in most repos
because the invariants in AGENTS.md are enforced by those tests and nothing
else. `pnpm specs` is in `pnpm check` but not in CI, so an invalid OpenSpec
change is caught only by whoever remembers to run the local gate. And there
is no formatter at all: `.editorconfig` fixes charset and indent width, but
line wrapping, quote style, and trailing commas are held in place by habit,
which is a poor mechanism in a repo where most code arrives from agents.

None of this is urgent in the sense that something is broken. It is cheap
now, at 42 source files and 3,932 lines, and it gets more expensive with
every file added.

## What Changes

- Add `@vitest/eslint-plugin` and enable `no-focused-tests` and
  `no-disabled-tests` as errors on `test/**` and `src/**/*.test.ts`. A
  focused or skipped test becomes a lint failure rather than a silent
  reduction in coverage.
- Add Prettier as the formatter, configured to match the code already
  written, and add a `pnpm format:check` step to both `pnpm check` and CI.
  This includes a single mechanical reformat commit, kept separate from
  every other commit in this change.
- Add `@vitest/coverage-v8` and a `pnpm coverage` script. Report-only: no
  threshold, no CI gate. Its purpose is to show which `src/sim` branches the
  property tests never reach.
- Add `pnpm specs` to the CI workflow, after `pnpm test`, closing the gap
  between the local gate and the enforced one.
- Correct the AGENTS.md workflow rule that says CI runs "the same four
  steps" as `pnpm check`. It is wrong in both directions: `check` has five
  steps and CI has six, and each currently runs one step the other does not.
  Restate the relationship rather than the count, so it cannot go stale the
  next time a step is added.

No runtime dependency is added. Every package here is a devDependency, and
`src/` gains no import.

## Non-goals

- **No threshold on coverage.** Any number chosen today would be arbitrary
  and would become a target rather than a measurement. Report-only until
  there is a reason to pick a bound.
- **No replacement of the ESLint config.** The per-directory determinism
  rules in `eslint.config.js` (banned `Math.pow`, `Date`, `crypto`, and the
  `no-magic-numbers` rule with its -1/0/1/2 allowance) are the mechanical
  half of the AGENTS.md invariants. This change adds to that config and
  removes nothing from it. In particular it does not migrate to Biome, which
  would mean re-expressing those rules in a weaker dialect.
- **No mutation testing.** Grading whether the property tests would actually
  catch a broken invariant is the right idea and the wrong time: it is slow,
  and the balance harness already covers part of that ground.
- **No dead-code or unused-export detection** (knip and similar). A
  3,932-line repo with dependency-cruiser on it has nothing to find yet.
- **No git hooks.** CI and the agent workflow are the gates; a local
  pre-commit hook adds a failure mode without adding enforcement.
- **No formatting of `snapshots/`, `openspec/`, or `docs/`.** Snapshots are
  generated and must never be hand-edited; the other two are prose.

## Capabilities

### New Capabilities

- `quality-gates`: What `pnpm check` and CI must each run, what makes a gate
  fail, and the requirement that the two sets stay reconciled. Covers the
  lint rules that protect the test suite from itself, the formatting gate,
  and the spec-validation gate. Defers the harness and snapshot steps to
  `balance-harness`, which already specifies them.

### Modified Capabilities

None. `balance-harness` keeps its "Harness runs in CI" requirement
unchanged; `quality-gates` references it rather than restating it, so the
two cannot drift into contradiction.

## Impact

**Invariants touched.** One, and only through the reformat commit.

- **Invariant 1, replay determinism.** Prettier rewrites whitespace inside
  `src/sim`, so the change must show it rewrites nothing else. A formatter
  changes no token, so `replay(seed, actions)` is unaffected, and this is
  checked rather than asserted: the CI step that fails on a dirty
  `snapshots/` tree after `pnpm harness` is exactly the proof. The reformat
  commit lands with a byte-identical `snapshots/raising-loop.json` and
  `snapshots/generations/chained-runs.json` or it does not land.
- **Invariants 2 through 7** are untouched. No `src/` logic changes, no
  `tuning.json` key changes, no threshold in `src/harness/targets.ts` moves.

**Boundary rules touched.** None. The new packages are devDependencies used
by the lint and test runners; `src/sim` gains no import, and the
dependency-cruiser configuration is unchanged. The layering
`web -> cli -> harness -> policies -> sim -> content` is untouched.

**Files.** `package.json` (three devDependencies, three scripts),
`eslint.config.js` (one new config block), a new Prettier configuration
file, `.github/workflows/ci.yml` (two steps), `AGENTS.md` (one workflow
rule), and a whitespace-only diff across `src/**/*.ts` and `test/**/*.ts`.

**Cost.** Measured, not estimated. Prettier at print width 110 against the
current tree touches 24 files: 10 in `src` (+41/-31) and 14 in `test`
(+273/-90). Every hunk inspected was line wrapping. The tree is already
single-quoted, semicolon-terminated, 2-space indented, and
trailing-comma'd, so the configuration is chosen to ratify what exists
rather than to impose a new style.
