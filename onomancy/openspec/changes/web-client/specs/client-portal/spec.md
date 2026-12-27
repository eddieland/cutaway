## Purpose
The pure, framework-free layer between a client and the sim: the session and
its save, the canonical keyword, every move with its reason, the views a
screen needs, a text renderer that prints all of them, and the curated scenes
their goldens are read on. The portal arranges facts the sim derives; it
derives none of its own, holds no DOM, no I/O, and no RNG, and is the same
layer under the React renderer, the CLI's play mode, and the tests.

## ADDED Requirements

### Requirement: The session is the action log
A session SHALL be `{ content, seed, keyword, actions, state }` where `state`
equals `replay(seed, keyword, actions, content)` at all times.
`startSession(seed, keyword, content)` SHALL return the session with an empty
log and `initialState(seed, keyword, content)`. `dispatch(session, action)`
SHALL return a session whose log is the input log with `action` appended and
whose state is `reduce(state, action, content)`; when `reduce` returns its
input by reference, `dispatch` SHALL return the input session by reference
and append nothing. `undo(session)` SHALL return the session for the log
without its last action, and the input session by reference when the log is
empty. `stateAt(session, count)` SHALL return the replay of the first
`count` actions of the log, which is the state before the action at index
`count`. Every function SHALL be pure: no field of a session is mutated, and
no session holds a value the sim did not produce.

#### Scenario: Dispatch is reduce plus an append
- **WHEN** an applicable action is dispatched against any session
- **THEN** the returned session's log is one longer, its last entry is the action, and its state is deeply equal to `reduce` of the input state and the action

#### Scenario: An inapplicable action leaves the session
- **WHEN** an action `reduce` would treat as the identity is dispatched
- **THEN** the returned session is the input session by reference and its log is unchanged

#### Scenario: Undo is a shorter replay
- **WHEN** `undo` is applied to a session with a non-empty log
- **THEN** the returned state is deeply equal to `replay` of the log without its last entry, and undoing after every dispatch of a random applicable sequence returns to the starting state (fast-check property)

#### Scenario: An earlier state is a shorter replay
- **WHEN** `stateAt` is applied to any session and any count from 0 to the length of its log
- **THEN** the result is deeply equal to `replay` of the first `count` actions, and with the full length it is deeply equal to the session's state

#### Scenario: The state is always the replay
- **WHEN** a random sequence of actions is dispatched, with undos interleaved, from any seed and keyword
- **THEN** after every step the session's state is deeply equal to `replay(seed, keyword, actions, content)` (fast-check property)

### Requirement: The save is the action log
A save SHALL be `{ version, seed, keyword, actions }` and nothing else, with
`version` the portal's save version. `toSave(session)` SHALL produce it, and
`fromSave(save, content)` SHALL return the session obtained by replaying the
log together with the count of logged actions that were the identity on
replay. `parseSave(value)` SHALL accept exactly the values a save can be:
the four fields, no others, `actions` a list of values of the sim's action
union with every payload of the right shape, and SHALL refuse anything else
without throwing. A save's `keyword` is the string the sim hashed and SHALL
NOT be canonicalised on load.

#### Scenario: Save round trip
- **WHEN** any session is saved and the save is serialised with `JSON.stringify`, parsed, passed through `parseSave`, and loaded
- **THEN** the loaded session's state is deeply equal to the original's and its log is deeply equal to the original's

#### Scenario: A malformed save is refused
- **WHEN** `parseSave` is given a value missing a field, carrying an extra field, holding an action with an unknown `type`, or holding a `train` with no `intensity`
- **THEN** it returns a refusal naming the problem and does not throw

#### Scenario: A save from other content still loads
- **WHEN** a save whose log names a drill id absent from the content it is loaded under is loaded
- **THEN** the session is the replay of the log with those actions as the identity, and the reported count equals the number of such actions

#### Scenario: The action schema is the action union
- **WHEN** the portal's action schema and the sim's `Action` type are compared by the type checker
- **THEN** each is assignable to the other, so an action added to the sim without a schema branch fails `pnpm typecheck`

### Requirement: The canonical keyword is frozen
`canonicalKeyword(raw)` SHALL return `raw` normalised to Unicode NFC with
leading and trailing whitespace removed, and nothing else: no case folding,
no collapsing of interior whitespace, no substitution of any character. It
SHALL be idempotent. Clients SHALL apply it to keywords a player types, and
SHALL NOT apply it to a keyword given as a command-line flag or read from a
save. The function and this rule SHALL NOT change once landed (ADR 0015); a
different rule is a new function with a new version beside it. A committed
vector fixture SHALL pin raw-to-canonical pairs, including a pair that
differs only in normalisation form and a pair that differs only in case.

#### Scenario: Whitespace at the edges is not a creature
- **WHEN** ` Fable ` (with a leading and a trailing space) is canonicalised
- **THEN** the result is `Fable`

#### Scenario: Two encodings of one glyph are one keyword
- **WHEN** a keyword containing a decomposed letter-plus-combining-mark and the same keyword with the precomposed letter are canonicalised
- **THEN** the two results are equal, and their digests under the shrine are equal

#### Scenario: Case is preserved
- **WHEN** `Fable` and `fable` are canonicalised
- **THEN** the results differ, exactly as their digests do

#### Scenario: Idempotent and pinned
- **WHEN** any string is canonicalised twice, and every entry of the vector fixture is canonicalised
- **THEN** the second application changes nothing (fast-check property), and every fixture entry matches

### Requirement: Every move is enumerated with its reason
`moves(state, content)` SHALL list every candidate action other than
`succeed`, in a fixed order: `train` for every drill in content order and
every intensity in the tuning's key order, `rest`, `feed` for every food in
content order, `enter_tournament` for every tournament in content order and
every technique class in canonical order, then `advance_month`; each with
the sim's `applicability` of it. `successions(state, content, keyword)`
SHALL list every `succeed` for that keyword: legacy `coach` (with one entry
per roster index as `replace` when the roster is full), `offspring`, and
`none`, each with its applicability. Both SHALL be pure functions of their
arguments; neither SHALL decide applicability itself.

#### Scenario: Applicable moves apply and the rest do not
- **WHEN** `moves` and `successions` are enumerated for any reachable state
- **THEN** every entry marked applicable yields a new state under `reduce` and every entry marked otherwise yields the input state by reference (fast-check property)

#### Scenario: The list is content-driven
- **WHEN** `moves` is enumerated against content with a different number of drills, foods, or tournaments than the shipped data
- **THEN** the number of `train`, `feed`, and `enter_tournament` entries changes with it and nothing is hard-coded

#### Scenario: A dead creature's only moves are successions
- **WHEN** the creature's lifespan is 0
- **THEN** every entry of `moves` is marked inapplicable with reason `dead`, and `successions` marks at least one entry applicable

### Requirement: Views are pure arrangements of sim facts
The portal SHALL expose views as pure functions of `(state, content)`, or of
`(state, action, content)` for a meet: the month (farm month, month of the
year, the creature's age, breed name, keyword, stats with their cap, meters
with their caps, lifespan, the months it was born with and the months it
lost from `lifespanAccount`, the cost of the month's end from `advanceCost`,
rank, purse, the ledger, the coach bonus per stat), the kit (known techniques with their class, and each prospect with
the drill that teaches it and its per-stat shortfall), the calendar (every
meet with months until it, fee, prize, rank, and whether the creature's rank
meets it), the roster (each coach with its contribution per stat, and the
free slots), the meet (each battle's opponent, its beats in order, and its
winner, from `narrateTournament`), and the succession (for a keyword: the
successor's origin, what the dead creature would contribute as a coach, and
the offspring's starting stats). A view SHALL contain no value that is not
the sim's own or a rearrangement of one, and no timing, position, colour, or
layout.

#### Scenario: A view survives a round trip
- **WHEN** any view is taken of a state and of that state after `JSON.stringify` and parse
- **THEN** the two views are deeply equal (fast-check property)

#### Scenario: The meet view is the narration
- **WHEN** the meet view is taken for an applicable entry
- **THEN** its battles are one per log of `narrateTournament` for the same arguments, each battle's beats equal that log's events in order, and taking the view leaves the state untouched

#### Scenario: Prospects come from the sim
- **WHEN** the kit view is taken
- **THEN** its prospects equal `techniqueProspects` of the creature, each joined to its drill's name and nothing more

#### Scenario: The month view holds the account and the cost
- **WHEN** the month view is taken of the death scene's state
- **THEN** `born` is 64, `lost` is 2, and every field of `cost` is 0

### Requirement: The lineage view lists every life of a session
`lineageView(session)` SHALL return one entry for each life of the farm,
oldest first, with the current creature last. It SHALL read the lives from
`generations` of the session's first state and its log, and the months of
each life from `lifespanAccount`. Each entry SHALL hold `generation`,
`keyword`, `breed`, `breedName`, `born`, `lived`, `lost`, `left`, and
`alive`. `renderLineage(session)` SHALL return a string in which every leaf
of that view appears, one fact per line, as a pure function of the session.
The portal SHALL derive no month count of its own. The repository SHALL hold
one committed lineage golden for each scene.

#### Scenario: The succession scene has two lives
- **WHEN** the lineage view is taken of the succession scene's session
- **THEN** it holds two entries: generation 0 with born 64, lived 62, lost 2, left 0, and `alive` false, and generation 1 with born 64, lived 1, lost 0, left 63, and `alive` true

#### Scenario: A first life is one entry
- **WHEN** the lineage view is taken of the first-month scene's session
- **THEN** it holds one entry, with generation 0, lived 0, lost 0, and `left` equal to `born`

#### Scenario: The lineage is golden
- **WHEN** each committed scene is replayed and `renderLineage` is applied to its session
- **THEN** the output equals that scene's committed lineage golden, and every leaf of the lineage view occurs in it

### Requirement: The text renderer is complete and deterministic
`renderText(state, content)` SHALL return a string in which every leaf value
of every view of that state appears, every entry of `moves` appears with its
applicability and, when inapplicable, its reason, and the whole is a pure
function of its arguments. `renderMeet(state, action, content)` SHALL do
the same for the meet view. Neither SHALL print a value the views do not
hold, so a screen that needs a fact the text renderer cannot print has found
a missing sim query, not a missing line.

#### Scenario: Every fact is on the page
- **WHEN** `renderText` is applied to any scene's state
- **THEN** every string and number leaf of every view of that state occurs in the output, and every move's action and applicability occur in it

#### Scenario: Same state, same page
- **WHEN** `renderText` is applied twice to deeply equal states, in one process or across machines
- **THEN** the outputs are byte-identical

#### Scenario: The scenes are golden
- **WHEN** each committed scene is replayed and rendered
- **THEN** the output equals that scene's committed text golden, and a change to any view moves the golden in a readable diff

### Requirement: Scenes are committed action logs
The portal SHALL ship a versioned list of scenes, each `{ id, title, seed, keyword, actions }`
and, for a meet scene, the entry action to narrate, validated on load. The
list SHALL contain, from the reference keyword and one fixed seed: the first
month, a mid-life creature whose breed has nothing left to learn, a meet
month with an applicable entry at the creature's own rank, the first month
in which the cheapest meet at the creature's own rank is unaffordable, a
death, and the month after a succession. A tool SHALL generate the logs
from the scripted policies and the named conditions, and a test SHALL
verify each log replays to its condition. Scene logs are fixtures: they
move only in a commit that says so.

#### Scenario: Each scene meets its condition
- **WHEN** every scene is replayed on the committed sim and content
- **THEN** the first-month scene is at month 0 with an empty ledger, the full-kit scene has no prospects, the meet scene's entry is applicable, the purse scene's creature cannot pay the cheapest meet at its rank, the death scene's lifespan is 0, and the succession scene's generation is 1

#### Scenario: Scenes are bit-identical
- **WHEN** a scene is replayed twice
- **THEN** the states are deeply equal and the text renders are byte-identical

### Requirement: The portal holds no game logic and no literal
The portal SHALL import the sim only through its public surface and content
only through its schema barrel; it SHALL NOT import the DOM, React, Node
built-ins, the harness, the policies, or the CLI, and nothing below the CLI
SHALL import it. It SHALL contain no wall clock, no `Math.random`, no
timers, and no `async`. No string literal in the portal SHALL equal a
content id, a stat id, a rank id, a technique class, or an intensity; those
arrive from content and the schema.

#### Scenario: The boundary is enforced
- **WHEN** `pnpm boundaries` runs
- **THEN** a portal module importing `src/sim/reduce.ts`, `react`, `node:fs`, or `src/policies`, or a harness module importing the portal, is reported as an error

#### Scenario: The literal ban
- **WHEN** every portal source file is read with its comments stripped
- **THEN** no string literal equals any id in the shipped content, any stat id, any rank id, any technique class, or any intensity, and inserting `'strike'` into a portal module makes the test fail
