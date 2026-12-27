## Purpose
The React renderer over the portal: a screen that renders the session and
dispatches the portal's moves, driven by content and by the tokens of the
brief that the owner accepts, pacing the sim's beats, and checked on curated scenes by an
accessibility-tree golden, a screenshot golden, and an accessibility audit.
It holds no game logic and never constructs an action of its own.

## ADDED Requirements

### Requirement: The client renders the session and dispatches moves
The client SHALL hold one session and one separate UI-state object, render
the portal's views of the session, and offer every entry of `moves` and,
after death, of `successions` as a control: enabled when applicable and
otherwise disabled with its reason shown. Activating a control SHALL
dispatch exactly that entry's action through the portal. The client SHALL
NOT construct an action literal anywhere in its source; every dispatched
action is one the portal enumerated. UI state SHALL never enter the
session, the save, or the sim.

#### Scenario: A move is the portal's
- **WHEN** every client source file is read with its comments stripped
- **THEN** no object literal carries a `type` equal to any member of the action union

#### Scenario: Dispatch renders the next state
- **WHEN** the enabled `advance_month` control is activated on the first-month scene
- **THEN** the month shown is 1 and the rendered views equal the portal's views of the dispatched session

#### Scenario: A disabled move says why
- **WHEN** the creature cannot pay a meet's fee
- **THEN** that meet's controls are disabled and the visible reason is the sim's `cannot_pay`, rendered in the page's words

### Requirement: Content drives the client
The client SHALL render one component per content kind (breed, drill, food,
tournament, technique, coach) and never per item, and SHALL derive every
stat name, rank letter, technique class, intensity, and content name from
the schema and the content it was given. No string literal in the client
SHALL equal a content id, a stat id, a rank id, a technique class, or an
intensity.

#### Scenario: Different counts, same client
- **WHEN** the client is rendered to markup against content holding a different number of breeds, drills, foods, tournaments, and techniques than the shipped data
- **THEN** it renders one control per drill and intensity, per food, and per tournament and class, one kit entry per technique the breed may know, and fails nowhere

#### Scenario: The literal ban
- **WHEN** every client source file is read with its comments stripped
- **THEN** no string literal equals any id in the shipped content, any stat id, any rank id, any technique class, or any intensity

### Requirement: A farm starts at the shrine
The client SHALL open on a shrine screen when it holds no session. The
keyword a player types SHALL be canonicalised by the portal before the
session starts and the canonical form SHALL be what the page shows. The
seed SHALL be taken from the URL's `seed` parameter when present and
otherwise drawn once, from the clock, in the one client module permitted to
read it, and SHALL then be recorded in the session; the client SHALL carry
no other source of randomness and nothing drawn on screen SHALL feed back
into an action. After a farm starts, the URL SHALL carry its seed and
keyword, so the address reproduces the farm's origin.

#### Scenario: Typed whitespace is trimmed
- **WHEN** ` Fable ` is typed at the shrine and the farm started
- **THEN** the page names the creature `Fable`, the session's keyword is `Fable`, and the origin shown equals `consultShrine('Fable', content)`

#### Scenario: The URL reproduces the origin
- **WHEN** the client is opened at `?seed=42&keyword=reference` and storage holds no save with that seed and keyword
- **THEN** it starts the farm for that seed and keyword without drawing a seed, and the origin shown equals the CLI's origin line for seed 42 and the reference keyword

#### Scenario: One clock read, then none
- **WHEN** every client source file is inspected by the lint gate
- **THEN** `Date`, `Date.now`, `performance.now`, and `Math.random` are errors everywhere except the one seed module, which may read the clock and nothing else

### Requirement: The save persists and restores
After every dispatch the client SHALL write the portal's save of the
session to browser storage. On load the client SHALL restore the stored save
through `parseSave` and `fromSave` when the address names no farm, and also
when the address names the seed and the keyword of the stored save. An
address that names another farm SHALL start that farm. It SHALL offer export of the
save as JSON and import of one, refusing a malformed file with the session
untouched. UI state SHALL NOT be persisted. A session that a scene started
SHALL NOT be written to storage.

#### Scenario: Reload keeps the farm
- **WHEN** three moves are dispatched and the page is reloaded
- **THEN** the rendered month and log length are those of the session after the third move

#### Scenario: Another farm in the address starts that farm
- **WHEN** storage holds a save for seed 42 and the client is opened at `?seed=7&keyword=reference`
- **THEN** the client starts the farm for seed 7, and it does not open the stored save

#### Scenario: A scene leaves the save alone
- **WHEN** storage holds a save, the client is opened at `?scene=first-month`, and a move is dispatched
- **THEN** the stored save is unchanged

#### Scenario: A bad import is refused
- **WHEN** a file `parseSave` refuses is imported
- **THEN** the session is unchanged, the refusal is shown, and nothing was written to storage

### Requirement: The renderer paces, and the pacing is client data
The client SHALL own a pacing table mapping each beat name to a duration and
an easing, held in one client module as data and nowhere in the sim, the
portal, or `tuning.json`. A meet SHALL be drawn from the meet view's beats in
their order, each beat cued for its table entry. Under `prefers-reduced-motion`
the client SHALL use the same table with every duration zero, and the
final rendered state of a meet SHALL be the same either way. The reveal of
a beat SHALL change its opacity and nothing else. The timing SHALL depend on
the order of beats and on their names, and on nothing else in a log. In play
the client SHALL show a meet while the month view's ledger holds a result.
It SHALL derive that meet from the session log through the portal's
`stateAt`, and never from UI state.

#### Scenario: Reduced motion is the same storyboard
- **WHEN** the meet scene is rendered with reduced motion and again with the default table after every cue has fired
- **THEN** the two accessibility trees are identical

#### Scenario: The meet in play comes from the log
- **WHEN** an entry is dispatched, the page is reloaded, and then the entry is undone
- **THEN** the ring shows the same meet before and after the reload, and the ring is absent after the undo

#### Scenario: Cues follow the log
- **WHEN** the cue list is computed for any battle log under any table
- **THEN** it has one cue per event, in the log's order, and its start times are non-decreasing (fast-check property)

### Requirement: Tokens are data
Every colour, typeface, type size, spacing step, and radius the client uses
SHALL be declared as a token in one theme file. The theme file SHALL be
written from the brief `docs/brief/web-client.md`, which the Feel section of
`docs/design.md` adopts. Client components SHALL reference tokens and SHALL NOT
carry a colour literal, an inline style with a colour, or an arbitrary
value. Fonts SHALL be bundled with the client, not fetched.

#### Scenario: No colour outside the theme
- **WHEN** every client component file is read with its comments stripped
- **THEN** none contains a hex colour, an `rgb(`, `hsl(`, or `oklch(` call, or an arbitrary-value utility carrying one

#### Scenario: Nothing leaves the origin
- **WHEN** any scene is loaded in the browser and every network request is recorded
- **THEN** no request is made to a host other than the page's own

### Requirement: The lifespan chart draws every life
The client SHALL draw the lifespan chart with one column for
each life of the lineage view, oldest first. In each column the months lived
SHALL stand above the line of the current month, and the months left and the
months lost SHALL hang below it, with the lost months last. The chart SHALL
be one image in the accessibility tree: it has a name, and its ticks and
labels are outside the tree. The Lives table SHALL hold every number of the
chart as text, in one row for each life of the lineage view. The geometry
constants SHALL live in one client module as data.

#### Scenario: A death shows its lost months
- **WHEN** the death scene is rendered
- **THEN** the chart holds one column with 62 ticks above the line and 2 ticks below it, both lost, and the Lives table holds one row that reads born 64, lived 62, lost 2, left 0, and `Dead`

#### Scenario: The chart is one image and the table holds its numbers
- **WHEN** the succession scene is loaded and its aria snapshot taken
- **THEN** the snapshot holds the chart as one image with its name and no tick, and the Lives table holds two rows whose figures equal the two entries of the lineage view

### Requirement: The accessibility tree is complete
For every scene, the page's accessibility tree SHALL contain every leaf of
every view of that scene's session, including the lineage view, in the form
that the leaf table in section 11 of `docs/brief/web-client.md` states for
its kind. A number appears as its integer. A name appears as text. An id
with a name beside it is not shown, and the page shows the name. A flag, a
regimen, a beat, and an outcome appear as the words that the client exports
from `src/web/words.ts`. The comparison of text SHALL ignore case, because
the client changes case with CSS. The tree SHALL also contain one control per entry of
`moves` (or `successions` after death), named by its action and, when
disabled, described by its reason. Every control SHALL be reachable and
operable by keyboard with a visible focus indicator, and native semantics
SHALL be used before ARIA.

#### Scenario: The tree says what the text says
- **WHEN** each scene is loaded and its aria snapshot taken
- **THEN** every leaf of every view of that scene's session, the lineage view included, occurs in the snapshot in the form the leaf table states for its kind, and every move occurs as a button with its applicability

#### Scenario: Keyboard play
- **WHEN** the first-month scene is loaded and, using the keyboard alone, a drill's control is focused and activated, then a food's, then `advance_month`
- **THEN** the month shown is 1 and each focused control had a visible focus indicator

### Requirement: Every scene has three goldens, and the gallery is one scene
For every scene and for a gallery route that renders the parts that section
14 of `docs/brief/web-client.md` lists, the repository SHALL hold a committed
accessibility-tree golden, a committed screenshot golden taken in the one
pinned browser build at a fixed viewport with animations disabled and the
caret hidden, and an accessibility audit that reports zero violations. A
difference from a golden SHALL fail the gate; goldens are regenerated only
deliberately, in the pinned browser, by a commit that says so.

#### Scenario: A layout change is a diff
- **WHEN** a component's markup changes and the goldens are not regenerated
- **THEN** the aria golden or the screenshot golden for every scene showing it fails and names the scene

#### Scenario: The audit is clean
- **WHEN** every scene and the gallery are audited
- **THEN** zero violations are reported, and introducing an image without alternative text makes the audit fail
