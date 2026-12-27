## ADDED Requirements

### Requirement: The client goldens are gates
The local gate and CI SHALL both build the client and run the browser
suite: for every scene and the gallery, the accessibility-tree golden, the
screenshot golden, and the accessibility audit. The suite SHALL run in one
pinned browser build, named by the pinned test-runner version, and the
screenshot goldens SHALL be stored without a per-platform name so there is
exactly one committed set. A failing comparison SHALL fail the gate and, in
CI, SHALL publish the actual and diff images as a build artifact. The
default run SHALL write no golden; regeneration is a separate, deliberate
invocation. Goldens are never edited by hand.

#### Scenario: A drift fails the build
- **WHEN** a component's markup changes and no golden is regenerated
- **THEN** the browser suite fails on the local gate and on CI, naming the scene

#### Scenario: The default run is read-only
- **WHEN** the browser suite runs without the regeneration flag
- **THEN** no file under the goldens directory changes, whether the suite passes or fails

### Requirement: The client is linted for accessibility and for logic
The lint gate SHALL run the static accessibility rules over every client
component and fail on an error. A test SHALL fail when any client or portal
source file, comments stripped, contains a string literal equal to a content
id, a stat id, a rank id, a technique class, or an intensity, or when any
client source file contains an action literal. A test SHALL render the
client against content with different counts than the shipped data.

#### Scenario: An inaccessible element fails lint
- **WHEN** a client component renders an image without alternative text or a click handler on a non-interactive element
- **THEN** `pnpm lint` fails and names the file

#### Scenario: A smuggled literal fails the test
- **WHEN** a client component compares a value against `'strike'` or a portal module against a drill id
- **THEN** the literal-ban test fails and names the file and the literal

## MODIFIED Requirements

### Requirement: Formatting is mechanically enforced
Source and test files SHALL have exactly one accepted formatting, produced
by a formatter rather than by convention. A file whose formatting differs
from that output SHALL fail the formatting gate.

The formatting gate SHALL cover TypeScript and TSX under `src/`, `test/`,
`tools/`, and `e2e/`, the client's stylesheets, and the repository's root
configuration files. It SHALL NOT cover `snapshots/` or the committed
client goldens, which are generated output that is never edited by hand,
nor `openspec/` or `docs/`, which are prose.

#### Scenario: A file deviates from the accepted formatting
- **WHEN** a file under the gate's coverage differs from the formatter's
  output
- **THEN** the formatting gate fails and names that file

#### Scenario: A snapshot is reformatted
- **WHEN** the formatting gate runs
- **THEN** it does not read or rewrite anything under `snapshots/` or under the client goldens
