# quality-gates Specification

## Purpose
The set of automated gates that guard the repository, and the rule that the
local gate and the enforced one stay reconciled. Its job is to make the
failures that the test suite cannot report on itself, such as a suite that
silently stopped running, into ordinary red builds.

## Requirements

### Requirement: The local gate and CI run the same set
`pnpm check` SHALL run every gate that does not require the balance harness:
type checking, linting, boundary checking, tests, formatting, and spec
validation. CI SHALL run every gate that `pnpm check` runs, and MAY run
additional gates that are impractical locally. Neither set may contain a
gate the other omits except where this specification or `balance-harness`
says so. The harness and snapshot steps remain specified by
`balance-harness` and are not restated here.

Documentation that describes the relationship between the two sets SHALL
describe it as a relationship and SHALL NOT state a count of steps, so that
adding a gate cannot make the documentation wrong.

#### Scenario: A gate is added to the local set only
- **WHEN** a gate is added to `pnpm check` and not to the CI workflow
- **THEN** the reconciliation is violated and the change is incomplete

#### Scenario: Spec validation on a pull request
- **WHEN** a pull request contains an OpenSpec change that fails
  `openspec validate --all`
- **THEN** CI fails on the spec-validation gate, without any contributor
  having run the local gate

#### Scenario: A step count is written into documentation
- **WHEN** documentation asserts that CI runs a specific number of steps
- **THEN** the statement is incorrect by construction and SHALL be replaced
  with the relationship it was approximating

### Requirement: A silenced test fails the lint gate
The lint gate SHALL fail when a test file focuses a test or suite, and SHALL
fail when a test file disables one. Both SHALL be errors, not warnings, in
every location the test runner collects tests from.

The motivation is that this repository's invariants are enforced by its
tests. A focused test reduces the suite to a fraction of itself while every
other gate continues to report success, so the failure is invisible to
exactly the signal that is supposed to catch it.

#### Scenario: A focused test is committed
- **WHEN** a test file focuses a single test or suite
- **THEN** the lint gate fails, and the failure names the file and the
  focused construct

#### Scenario: A disabled test is committed
- **WHEN** a test file disables a test or suite
- **THEN** the lint gate fails

#### Scenario: The suite shrinks without any gate objecting
- **WHEN** a focused test would reduce the collected suite to a subset of
  itself
- **THEN** this condition SHALL be unreachable on a passing build, because
  the lint gate rejects it before the test gate reports

### Requirement: Formatting is mechanically enforced
Source and test files SHALL have exactly one accepted formatting, produced
by a formatter rather than by convention. A file whose formatting differs
from that output SHALL fail the formatting gate.

The formatting gate SHALL cover TypeScript under `src/` and `test/` and the
repository's root configuration files. It SHALL NOT cover `snapshots/`,
which is generated output that is never edited by hand, nor `openspec/` or
`docs/`, which are prose.

#### Scenario: A file deviates from the accepted formatting
- **WHEN** a file under the gate's coverage differs from the formatter's
  output
- **THEN** the formatting gate fails and names that file

#### Scenario: A snapshot is reformatted
- **WHEN** the formatting gate runs
- **THEN** it does not read or rewrite anything under `snapshots/`

### Requirement: Reformatting preserves simulation behavior
A change whose only content is formatting SHALL leave every committed
snapshot byte-identical. This is the observable form of replay determinism
under a whitespace-only edit: a formatter changes no token, so
`replay(seed, actions)` must produce the same result, and the existing CI
step that fails on a dirty `snapshots/` tree after the harness runs is what
establishes it.

#### Scenario: The reformat lands
- **WHEN** the repository is reformatted and the harness is re-run
- **THEN** `snapshots/` is unchanged and the CI dirty-tree step passes

#### Scenario: A reformat perturbs the sim
- **WHEN** a formatting-only change produces any difference under
  `snapshots/`
- **THEN** the change is not formatting-only, CI fails on the dirty tree,
  and the change SHALL NOT land

### Requirement: Coverage is reported, not gated
Test coverage SHALL be producible on demand by a single command, and SHALL
NOT fail any gate. No coverage threshold is specified, and none may be
introduced without a stated reason for the value chosen.

Its purpose is diagnostic: property-based tests can leave a branch
unreached because a generator never produces the input that reaches it, and
coverage is how that is discovered.

#### Scenario: Coverage is requested
- **WHEN** the coverage command runs
- **THEN** a per-file report is produced covering the same files the test
  gate exercises

#### Scenario: Coverage is low
- **WHEN** a reported coverage figure is low for any file
- **THEN** no gate fails as a result
