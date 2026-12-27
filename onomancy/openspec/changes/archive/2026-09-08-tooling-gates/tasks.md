## 1. Test-suite lint rules

- [x] 1.1 Add `@vitest/eslint-plugin` as a devDependency and verify `pnpm install` succeeds and the lockfile updates
- [x] 1.2 Add an `eslint.config.js` block scoped to `test/**/*.ts` and `src/**/*.test.ts` enabling `vitest/no-focused-tests` and `vitest/no-disabled-tests` as `error`, naming the two rules explicitly rather than extending the plugin's recommended preset; verify `pnpm lint` still passes on the current tree
- [x] 1.3 Verify the rules actually fire: temporarily focus one test, confirm `pnpm lint` fails and names the file, then revert. Repeat for a disabled test
- [x] 1.4 Confirm no existing ESLint rule, severity, or file-scope changed, by reading the config diff

## 2. Formatter

- [x] 2.1 Add `prettier` as a devDependency and verify `pnpm install` succeeds
- [x] 2.2 Add a Prettier configuration file setting `singleQuote: true` and `printWidth: 110`, leaving every other option at its default; verify `pnpm exec prettier --version` resolves
- [x] 2.3 Add a Prettier ignore file excluding `snapshots/`, `openspec/`, `docs/`, `node_modules/`, and `coverage/`; verify `pnpm exec prettier --check` lists no file from those directories
- [x] 2.4 Add `format` and `format:check` scripts to `package.json` covering TypeScript under `src/` and `test/` plus root configuration files; verify `pnpm format:check` runs and reports the expected ~24 unformatted files
- [x] 2.5 Do **not** add `eslint-config-prettier`; confirm it is unnecessary by checking that `pnpm lint` passes on a formatted file (the config carries no whitespace rules)

## 3. Coverage

- [x] 3.1 Add `@vitest/coverage-v8` at the version matching the installed vitest exactly and verify `pnpm install` succeeds without a peer-dependency warning
- [x] 3.2 Add a `coverage` script and verify `pnpm coverage` produces a per-file report over the same files `pnpm test` exercises
- [x] 3.3 Verify coverage is not a gate: confirm `pnpm test`, `pnpm check`, and the CI workflow neither run coverage nor read its output, and that no threshold is configured
- [x] 3.4 Read the report for `src/sim/systems/battle.ts` and record which branches the property tests never reach, as a note in the change or a follow-up issue; this is the diagnostic the change exists to produce

## 4. Gate reconciliation

- [x] 4.1 Add `format:check` to the `pnpm check` script and verify `pnpm check` fails on the unformatted tree at this point (expected until task 5.1)
- [x] 4.2 Add a `format` step to `.github/workflows/ci.yml` and a `specs` step running `pnpm specs` after `pnpm test`; verify the YAML parses and the step ordering matches `pnpm check`
- [x] 4.3 Verify the two sets reconcile by listing them side by side: every `pnpm check` gate appears in CI, and CI adds only the harness and its snapshot dirty-tree check
- [x] 4.4 Replace the AGENTS.md workflow rule "Run `pnpm check` before pushing. CI runs the same four steps." with a statement of the relationship that contains no step count, and say why the harness is CI-only; verify no other AGENTS.md line states a gate count

## 5. Reformat

- [x] 5.1 In a commit containing nothing else, run `pnpm format` and commit the result; verify `git diff --stat` on that commit shows only `src/**/*.ts`, `test/**/*.ts`, and root config files, and that `pnpm format:check` then passes
- [x] 5.2 Verify the reformat is whitespace-only in effect: run `pnpm harness` and confirm `git diff --exit-code snapshots/` is clean, so `snapshots/raising-loop.json` and `snapshots/generations/chained-runs.json` are byte-identical
- [x] 5.3 Verify the reformat did not silence anything: confirm `pnpm test` still collects 267 tests across 26 files

## 6. Verification

- [x] 6.1 Verify the commit sequence is as designed: configuration and gates first, reformat second, with the reformat commit containing only formatter output
- [x] 6.2 Confirm no runtime dependency was added and `src/` gained no import, by checking that `dependencies` in `package.json` is unchanged and `pnpm boundaries` reports no violation
- [x] 6.3 `pnpm check` passes; if `tuning.json` changed, regenerate and commit `snapshots/`
