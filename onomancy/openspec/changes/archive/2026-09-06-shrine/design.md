## Context

The raising loop, the ladder, and the ratchet are in and green. Every
creature enters through `initialState(seed, defaultBreedId(content), content)`
or through `succeed(legacy, breed)`, so the only creatures the game has ever
seen are the three breeds at their base stats. The harness scores a run on
peak rank and the climb order, so a difference between two creatures is now a
measurable thing. `docs/design.md` has a "The shrine" heading and nothing
under it; ADR 0007 says the shrine is a hash and says nothing about what the
hash decides. See proposal.md for motivation and the five spec files for
behaviour.

Constraints that shape this design: no numeric literal in `src/sim` other
than -1, 0, 1, 2 (this change asks for one exception, D5); no floats; no
Unicode tables (they change with the engine and the hash must not); the
harness stays a CI step; and the hash, once shipped, is never changed.

Numbers read off the committed snapshots: `balanced` on the default breed
lives 72 months, ends near 554 total stats, is rank C by month 2, and reaches
rank A in 17% of runs. Breeds differ in affinity by a factor of 700 to 1300
per stat and in lifespan from 60 to 84 months, so a within-breed band of
comparable width is what "as different as another breed" means.

## Goals / Non-Goals

**Goals:**

- One frozen function from keyword to digest, and one content-driven
  function from digest to creature, with every band a tuning key.
- Every reading is a valid creature by construction, before any test runs.
- The harness can say, in numbers, how much of a game a keyword decides:
  none, a breed's worth, or more.
- The shrine touches no RNG, so replay determinism is unaffected and a
  keyword's creature is the same under every seed.
- Every modelling decision this feature forces is stated here or listed
  under Open Questions. Nothing is decided silently.

**Non-Goals:**

- Any band being right. The shipped guesses are chosen so the corners are
  valid and the spread is about one breed's worth (D16); the harness decides.
- Keyword canonicalisation, a keyword-derived seed, special keywords, art or
  names from the keyword, weight variation, a taller ladder.
- A second hash version. The versioning is there so one can exist later
  without touching the first.

## Decisions

### D1. Entry points, actions, and the state slices they touch

| Entry | Payload | Writes |
| --- | --- | --- |
| `initialState(seed, keyword, content)` | a keyword string | the whole `State`; `creature.origin` is the shrine's reading |
| `succeed(legacy, keyword, replace?)` | `legacy` and `replace` as before; `keyword` in place of `breed` | `creature` (whole slice, from the reading), `arrival`, `money`, `generation`, `coaches` (legacy `coach` only) |
| `train` | unchanged | unchanged; reads `creature.origin.affinity` instead of the breed's |
| `replay(seed, keyword, actions, content)` | the first creature's keyword | folds from `initialState(seed, keyword, content)` |

New state: `Creature.origin: Origin` where
`Origin = { version, keyword, breed, base, affinity, lifespanMonths }`.
`Creature.breed` is removed; `origin.breed` is the breed id. `Coach` keeps
its `breed` label. `STATE_VERSION` becomes 5. Nothing else moves.

Alternatives considered: keep `creature.breed` beside `origin` (rejected,
duplicated state); keep `initialState(seed, breedId)` as a second entry point
(rejected, D8 explains what it would cost and Open Question 1 keeps it on the
table); put the keyword in the action log only and not in state (rejected,
D6).

### D2. System ownership

| Module | Owns |
| --- | --- |
| `src/sim/hash.ts` | `SHRINE_VERSION`, `keywordDigest(keyword) -> Digest`, `lane(digest, index) -> number`, `laneToRange(lane, lo, hi)`, `LANE_MAX`. Frozen (D5). The only module in `src/sim` that may hold numeric literals beyond -1, 0, 1, 2. |
| `src/sim/systems/shrine.ts` | `consultShrine(keyword, content) -> Origin`, `readOrigin(keyword, lanes, content) -> Origin`, `laneCount(content)`. Content-driven; may change with content and tuning. |
| `state.ts` | `Origin`, `Creature.origin`, `newborn(origin, content, stats?)`, `initialState(seed, keyword, content)`. |
| `actions.ts` | `succeed` applicability minus the breed lookup. |
| `reduce.ts` | `succeed` builds the successor from `consultShrine(action.keyword, content)`. |
| `systems/training.ts` | Reads `creature.origin.affinity`. No longer takes a `Breed`. |
| `systems/combine.ts` | `offspringStats(parent: Creature, child: Origin, tuning)`: surplus over `parent.origin.base`, landing on `child.base`. |
| `replay.ts` | The new signature. |
| `systems/aging.ts` | Unchanged. Still the only writer of `lifespan`. |

`consultShrine`, `readOrigin`, `keywordDigest`, `laneCount`, `LANE_MAX`,
`SHRINE_VERSION`, and the `Origin` type are exported from `src/sim/index.ts`
so the harness, the CLI, and the tests read the same function the reducer
does. `defaultBreedId` leaves the public surface.

### D3. The digest

The digest is a function of the keyword's Unicode code points in order,
exactly as given: no trimming, no case folding, no normalisation. Anything
else needs a Unicode table, tables change between engine versions, and a
hash that changes with the engine is not a hash that is stable forever. If a
client wants `"Fable"` and `"fable"` to be the same creature it canonicalises
before calling the sim, and that rule is then its own frozen contract.

Algorithm: two independent FNV-1a passes over the code points, each seeded
from its own offset basis with `SHRINE_VERSION` mixed in, each finished with
the murmur3 32-bit finaliser, giving a 64-bit digest as a pair of unsigned
32-bit words. Lanes (D4) are expanded from the pair by a splitmix-style step:
`lane(i) = fmix32(h0 + imul(i + 1, G0)) ^ fmix32(h1 + imul(i + 1, G1))`.
Everything is `Math.imul`, xor, shift, and `>>> 0`, all of which ECMAScript
defines exactly; nothing depends on the engine, the platform, or a library.

Why FNV plus a finaliser and not something stronger: the requirement is
uniformity and stability, not collision resistance against an adversary. A
32-bit-only digest was considered and rejected because two keywords in
roughly every 900 pairs of 100,000 would map to the same creature; 64 bits
makes that one pair in about 4 billion. Using pure-rand as the lane expander
was considered and rejected: it would tie the shrine's forever-stability to a
dependency's, where the frozen file ties it to the language specification.

The exact constants are in `hash.ts` and nowhere else. The contract is the
pinned vectors (D7), not this paragraph.

### D4. Lanes and bands

A reading needs `2 + 2 × 6` lanes: one for the breed, six for base offsets,
six for affinity offsets, one for lifespan. `laneCount(content)` is
`2 + 2 × STAT_IDS.length`, so a seventh stat would extend the lane list
rather than reshuffle it. A lane is an unsigned 32-bit integer, and
`laneToRange(lane, lo, hi) = lo + floor(lane × (hi − lo + 1) / 2^32)` maps
it to `[lo, hi]` with bias below `(hi − lo + 1) / 2^32`, by multiply and
shift rather than by modulo. The product stays below 2^53 for any span up to
2^20, which no band here approaches.

Lane 0 picks the breed: `breeds[laneToRange(lane, 0, k − 1)]` in content
order. Lanes 1 to 6 give `base[s] = breed.baseStats[s] + laneToRange(lane, −b, +b)`
with `b = shrine.base.spread`; lanes 7 to 12 give
`affinity[s] = breed.affinity[s] + laneToRange(lane, −a, +a)` with
`a = shrine.affinity.spread`; lane 13 gives
`lifespanMonths = breed.lifespanMonths + laneToRange(lane, −l, +l)` with
`l = shrine.lifespan.spread`.

Two properties fall out of the multiply-and-shift map and are worth
asserting because they are what make the bands tunable without reshuffling
players' creatures. For a fixed spread, the offset is monotone in the lane,
so two keywords keep their order on every axis whatever the spread. For a
fixed lane, the offset is monotone in the spread: widening a band moves every
reading further from the breed's centre on that axis or leaves it, and never
flips which side of the centre it is on except at the exact midpoint. A band
change is therefore a rescaling of the population, not a new population.

Zero-sum offsets (a shape without a quality) were considered. They would
serve "optimal play differs" and guarantee against dead draws, but the
request wants rank ceilings to differ too, which needs a quality axis.
Independent offsets give both; assertion 2 is what stops the quality axis
from producing a dead draw. Open Question 3.

### D5. The frozen file and the literal rule

Hash mixing constants are numeric literals, and `src/sim` forbids them. Three
homes were considered. In `tuning.json`: rejected, because tuning is the file
the project promises can change freely, and the hash is the one thing that
must not. In a separate `shrine.json` content file: rejected for the same
reason with less force; content is "a diff reviewable without reading
TypeScript", which is an invitation to edit. In `src/sim/hash.ts` behind a
one-file ESLint override: accepted. The rule's purpose is "every balance
constant lives in tuning.json", and these are not balance constants; they
are the algorithm. ADR 0010 says so, and AGENTS.md gains the exception and a
workflow rule alongside "Do not edit `docs/design.md`": do not edit
`src/sim/hash.ts`. Both land in one commit before any code (task 0.2), as
ADR 0008 did.

What "frozen" means in practice: the file header says so, the pinned vectors
fail if a byte of behaviour changes, and a future hash is a new exported
function with `SHRINE_VERSION` 2 beside the old one, never an edit. Which
version a new farm uses is a later product decision, not this change's.

### D6. The origin lives in state, keyword included

`Creature.origin` carries everything the shrine decided, because three
consumers need it and only one could look it up. Training needs the
creature's affinity every month; `combine` needs the parent's base at
succession; and a disposition policy needs the line's keyword to name the
successor (D7). The first two could recompute from the keyword on every
`train`, at the cost of hashing on every action for nothing. The third could
not: a policy is a pure function of the state, and anything it cannot read
from the state it cannot know. That is the lesson of ADR 0009, and it
decides this: the keyword is state.

`version` is in the origin so a state says which shrine read it. `keyword`
is a string in state, which is new; it is plain data and round-trips through
JSON like everything else. Any string is a keyword, including the empty
string; the sim imposes no length limit and no character rule, because every
such rule is either canonicalisation (D3) or a client concern.

### D7. `succeed` names a keyword, and a harness line keeps one name

`succeed(legacy, keyword, replace?)`: the successor is
`consultShrine(keyword, content)`, seated exactly as before with the
legacy's stats. The ratchet change said this is where the shrine would plug
in (its D3), and it does: breed choice at succession becomes keyword choice.
The "unknown breed" identity case disappears; nothing else in the
applicability rules moves.

Offspring: `surplus[s] = max(0, parent.stats[s] − parent.origin.base[s])`,
child stat `= clamp(child.base[s] + floor(surplus[s] × inheritance / scale), 0, cap)`.
Cross-keyword offspring take the child's breed, base, affinity, and lifespan
and inherit the parent's work over the parent's own base, which is the same
statement the ratchet spec made about cross-breed offspring with "breed"
replaced by "origin".

Every disposition names `state.creature.origin.keyword`: the line keeps the
name it started with, so every generation under a chained run is the same
shrine creature plus whatever the ratchet added, and the control disposition
still measures exactly nothing but the generation index. Naming a fixed
literal keyword instead would have turned generation 1 into a different
creature and confounded every chained assertion.

### D8. The reference keyword, and what the existing snapshots pay

Single and chained modes need a creature. There is no longer a breed-id
entry point, so they run on a keyword, `REFERENCE_KEYWORD` in
`src/harness/reference.ts`, which the CLI also uses when `--keyword` is
absent. Both existing snapshots therefore regenerate once, on whatever
creature that keyword reads to.

The keyword is fixed blind. It is `reference`, chosen before the hash was
written, and it is not to be changed on account of what it reads to: picking
a fixture by its outcome is curation, which this change forbids for players
and cannot then permit for itself. The existing assertions are re-read on
the new fixture with every existing key and threshold frozen. The three
trade-off rows compare policies on one creature and are expected to survive
any creature; the two-sided rank-A range is absolute and may not. If an
existing assertion fails on the reference reading, the response is the
finding (D17), not a tuning change and not a different keyword.

The alternative is to keep a centre-of-breed entry point for fixtures only,
so the existing snapshots stay byte-identical as they did across ADR 0009.
It was worked through and rejected on structure: a centre origin is not a
keyword, so `succeed` could not produce one for the chained fixture, and the
chained control would drift between a centre generation 0 and a shrine
generation 1. Making `succeed` accept a raw origin would let any client seat
any creature and would make the shrine a suggestion. Open Question 1 keeps
the alternative visible because it is the most consequential call in this
change.

One regression check survives without the fixture: with every `shrine.*`
band at 0, the reading is the breed's centre, so a keyword that reads to the
first breed under zero bands reproduces today's single snapshot byte for byte
apart from the header. Task 8.1 runs that check before the bands are turned
on, which is the proof that the shrine changed nothing about the raising game
itself.

### D9. Sampling keywords

Three samples, all derived from the harness seed with pure-rand in the
harness, none from a word list.

- **Sweep sample**: `--keywords` keywords (default 100) for simulation.
  Length uniform in 1 to 12, characters uniform over the lowercase ASCII
  letters and the space, which is what players type. Duplicates are
  redrawn.
- **Hash sample**: `--hash-samples` keywords (default 100000) for the
  uniformity test only, hashed and never simulated. Length uniform in 1 to
  16 over a wider alphabet: letters of both cases, digits, space, hyphen,
  apostrophe, and a fixed set of non-ASCII letters and one astral code
  point, so the code-point path is exercised.
- **Short sample**: every string of one or two lowercase ASCII letters, 702
  in all, enumerated rather than drawn. Short, similar keywords are where a
  weak hash shows first.

Simulation seeds are `seed + i` for `i` in `[0, keywordRuns)` (default 40),
the same set for every keyword and every policy, so a comparison between two
keywords or two policies isolates that and nothing else. The corners (D11)
run on the same seeds.

Cost: 100 keywords × 7 policies × 40 seeds is 28,000 lifecycles, about four
seconds where the single mode's 15,000 take two. The whole harness lands near
fifteen seconds. Measured in task 8.5; `--keywords` is the knob.

### D10. Assertion 1: uniformity

For `k` breeds and counts `O_i` over `N` keywords, the statistic is
`X = Σ (k × O_i − N)² / (k × N)`, which is the chi-square statistic with
`E = N / k` written so that the numerator is an integer; the snapshot
carries `floor(1000 × X)`. It is compared against the critical value at
`k − 1` degrees of freedom and significance 0.01, from a small table in
`targets.ts` (6635, 9210, 11345, 13277, 15086, 16812, 18475, 20090 in
thousandths for one to eight degrees of freedom). The significance is the
row in the AGENTS.md table; the critical values are arithmetic, not
targets. Asserted twice, once on the hash sample and once on the short
sample. Both samples are fixed by the seed, so the test is deterministic:
a fair hash fails a fixed sample at 0.01 with probability 0.01, once, at
implementation time, and then never again.

A maximum-deviation bound (no breed's share off `1/k` by more than some
tolerance) was considered and rejected as cruder and less legible than the
standard test.

### D11. Assertion 2: no dead draws

Under `balanced`, for each sampled keyword, the floor share is the fraction
of its runs whose peak rank is at least the floor rank (`C`). The assertion
is `min over keywords ≥ SHRINE_FLOOR_SHARE` (0.5): the median run of every
sampled keyword reaches C. "Cannot reach" in the request is read as "the
typical run does not", because a keyword whose creature reaches C once in
forty seeds is dead for the player holding it.

Sampling 100 keywords does not cover the other 4 billion, so the harness also
runs each breed's floor corner: `readOrigin` with every offset lane at 0 and
the breed lane set to that breed, which is the pointwise weakest creature the
bands allow for that breed. The corners are asserted on the same share. Rank
is not strictly monotone in stats (a lopsided build can beat a lopsided
opponent), so the corner is a strong check and not a proof; the sample is
what the request asked for, and the corner is what covers the keywords
nobody sampled. The ceiling corners are run and reported, not asserted.

Today every policy is rank C by month 2, so this assertion passes trivially
on the committed ladder. It exists for the day the ladder is taller.

### D12. Assertion 3: different keywords, different games

Two rows, both on the climb order (peak rank first, then months past the
calendar's floor for that rank), which is the project's primary measure.

**Ceilings differ.** Over all pairs of sampled keywords, the share of pairs
with `|δ(C_w1, C_w2)| ≥ τ` under `balanced`, where `C_w` is the keyword's
climb-order distribution over its seeds and `τ` is 0.33, must be at least
`SHRINE_SPREAD_SHARE` (0.25). The same statistic computed within keywords
(each keyword's seeds split even and odd, the share of keywords whose two
halves differ at `τ`) is the noise floor and is reported beside it.
Extremes (the best and worst keyword) were considered and rejected as
noisier than a pair share at the same cost; the pair share reads as "a
quarter of the time, two players comparing keywords have a real difference
to talk about".

**Play differs.** For each keyword, the four drill-focus policies (D13) are
compared on the climb order over paired seeds. The keyword's best drill is
*decided* if the best beats the runner-up at `δ ≥ τ`; ties on the climb
order break on final stat total, then on drill order in content. The modal
drill is the mode over decided keywords. The contrarian share is the share
of *all* sampled keywords whose decided best drill differs from the modal
drill, and must be at least `SHRINE_CONTRARIAN_SHARE` (0.2). Undecided
keywords count against, never for: a noisy comparison cannot inflate
diversity, and a sample in which nothing is decided fails outright, which is
the right reading of "every creature plays the same".

Cadence preference (the best of `balanced`, `train-heavy`, `rest-heavy` per
keyword, decided the same way) is reported and not asserted. The committed
snapshot already says `balanced` outlives and outgrows the other two on the
default breed, so a cadence monoculture is a raising-loop finding, not a
shrine one, and asserting it here would fail for reasons the shrine cannot
reach.

Why the drill axis is the asserted one: the shrine's affinity band is
exactly a statement about which drill grows this creature fastest, so if
that band is live, drill preference is where it shows. Measuring it on the
climb order rather than on stat total is deliberate: stat total would show
the band is live (a pace-affine creature trained on pace gains more) without
showing that it matters (that the gain wins anything). If the ladder is too
soft to tell drills apart on rank, the row fails and says so, and that is a
finding about the ladder that roadmap item 6 already owns.

### D13. Focus policies

`focus(drillIndex)` in `src/policies/focus.ts` is the `balanced` cadence
with one drill instead of the rotation: alternate train and rest, enter the
meet at your own rank when there is one, feed the first food, train the named
drill at `normal` every training month. `cadencePolicy` gains an optional
`drill` field to make that a one-line definition. The sweep builds one per
drill in content order and names it `focus:<drillId>`. They are not
registered in the `policies` map, so single mode and the CLI's `--policy`
list are untouched. Crossing the three cadences with the five drill rules
(fifteen policies) was considered and rejected on cost; the two axes are
measured separately (D12).

### D14. Snapshot format

`snapshots/shrine/keyword-sweep.json`, version 1. Header: `version`,
`seed`, `keywords`, `keywordRuns`, `hashSamples`, `shrineVersion`,
`tuningVersion`. Then `uniformity` (per sample: size, count per breed,
`chiSquareMilli`), `origins` (summaries over the sweep sample of base total,
affinity total, and lifespan, plus breed counts), `keywords` (one compact row
per sampled keyword: keyword, breed, lifespan, base total, affinity total,
floor share, `p50` climb order and peak rank under `balanced`, best cadence
or `null`, best drill or `null`), `corners` (per breed, floor and ceiling:
the origin, floor share, `p50` climb order), `spread` (pair share, noise
floor, summary of `p50` climb order across keywords), `play` (decided
share, histogram of best drill, modal drill, contrarian share; the same for
cadence), and `assertions`.

Per-keyword rows are new for a snapshot, which have been aggregates until
now. They are included because the question "what does a dead draw look
like" has no aggregate answer, and 100 rows of ten integers is the size of
the chained file. Keys are emitted in a stable order and the keyword rows in
sample order, so a tuning diff reads as changed numbers, not moved rows.

### D15. Where thresholds live

As in every prior change: the AGENTS.md balance targets table is the source
of truth and `src/harness/targets.ts` mirrors it. New rows and constants:

| Row | Constant | Value |
| --- | --- | --- |
| Shrine breed uniformity (chi-square significance, hash and short samples) | `SHRINE_UNIFORMITY_ALPHA_MILLI` | 10 |
| Shrine floor rank | `SHRINE_FLOOR_RANK` | `C` |
| Shrine floor share (share of a keyword's balanced runs reaching the floor rank, minimum over keywords and floor corners) | `SHRINE_FLOOR_SHARE` | 500 |
| Shrine effect size (Cliff's delta for two keywords or two policies to count as different) | `SHRINE_EFFECT_SIZE` | 330 |
| Shrine ceiling spread (share of keyword pairs differing on the climb order, balanced) | `SHRINE_SPREAD_SHARE` | 250 |
| Shrine contrarian share (keywords whose decided best drill is not the modal one) | `SHRINE_CONTRARIAN_SHARE` | 200 |
| Shrine noise floor and cadence preference | reported | not asserted |

`SHRINE_EFFECT_SIZE` equals `TRADE_OFF_EFFECT_SIZE` and is a separate
constant so the two can move apart. The chi-square critical-value table is
arithmetic and lives in `targets.ts` without a row. The sweep defaults (100
keywords, 40 seeds, 100000 hash samples) are harness defaults like
`DEFAULT_RUNS`, not targets.

### D16. Tuning guesses and validation

```json
{
  "shrine": {
    "base": { "spread": 6 },
    "affinity": { "spread": 200 },
    "lifespan": { "spread": 9 }
  }
}
```

`tuning.version` becomes 4. Base ±6 on a base near 25 is about a quarter;
affinity ±0.2 on 1.0 is a fifth of a stat's training speed, which is the
same width as the gap between breeds (700 to 1300); lifespan ±9 on 72 is
an eighth of a run. Together a within-breed reading can differ from its
centre by roughly what one breed differs from another, which is the size at
which "as different as another breed" becomes testable without swamping the
breed itself.

Content validation makes every reading valid before any test runs, for
every breed and stat: `baseStats[s] − shrine.base.spread ≥ 0`,
`baseStats[s] + shrine.base.spread ≤ stats.cap`,
`affinity[s] − shrine.affinity.spread ≥ 1`, and
`lifespanMonths − shrine.lifespan.spread ≥ 1`. On the shipped breeds the
tightest of these is Ashvane's poise at 16 against a base spread of 6.
These are content errors, not balance findings, in the same way a prize
above `boundPerMonth` is.

### D17. What to do if an assertion fails

Assertion 1 is not tunable. If either uniformity row fails, the hash is
wrong and is fixed before it is frozen; the vectors are computed after that
and not before. Once `hash.ts` has landed on `main` this option is gone.

Assertions 2 and 3 get one pass on `shrine.*` only, with every existing key
and every threshold frozen, in this order: assertion 2 first (a band wide
enough to produce a dead draw is wrong whatever assertion 3 says), then
assertion 3. The two pull against each other, which is what makes the pass a
measurement: the widest bands with no dead draws are the most the shrine can
decide on this ladder. If assertion 3 still fails after that pass, the
finding is that the shrine is decorative on the committed ladder, and the
deliverable is the failing snapshot with `passed: false`, a paragraph in
README "Current status" naming the row and the observed value, and a line in
this file's Open Questions naming the lever the author would pull next. CI is
red until a human-directed change.

If an existing single or chained assertion fails on the reference keyword's
creature (D8), the same rule applies: no existing key moves, no threshold
moves, the keyword does not change, and the snapshot is committed as it is
with the finding in the README.

## Risks / Trade-offs

- [The reference reading is lopsided and the rank-A range fails] → Expected
  to be the likeliest red row. It is a finding about an absolute threshold
  set on one breed, handled by D17, and Open Question 1 names the escape.
- [The ladder is too soft to tell drills apart on rank] → Assertion 3's
  second row fails with a decided share near zero. The stat-total version of
  the same comparison is reported beside it so the snapshot can distinguish
  "the band is dead" from "the ladder cannot see it".
- [Adding or reordering a breed remaps every keyword's breed] → True, and
  unavoidable for a uniform selection over `k` breeds. Recorded in the shrine
  spec as a consequence, and the pinned vectors fail loudly when it happens
  so the remap is a deliberate act. Open Question 9 names a slot table as
  the alternative.
- [Widening a band moves every player's creature] → Monotonically (D4): a
  keyword that reads strong on might reads stronger, never weaker, and the
  order between two keywords holds. Still a visible change; the vectors
  catch it.
- [A keyword in state is the first string the sim stores] → Plain data,
  round-trips, no length limit. A client that allows a 10 MB keyword stores
  a 10 MB state; that is the client's problem and is noted in D6.
- [Two shrine versions later] → `origin.version` and the additive rule in
  D5 make it possible; nothing here needs it.
- [Sweep lengthens CI] → About four seconds at the defaults; `--keywords`
  is the knob and `snapshots/README.md` says so.
- [The uniformity test fails on the fixed sample by chance] → One in a
  hundred, once, before the file is frozen; a different seed for the hash
  sample is legitimate at that point and never afterwards.

## Open Questions

Modelling decisions the request did not make. The spec takes the
provisional answer marked with an arrow so it is testable; each is cheap to
change before implementation and would change the spec if changed.

1. **What the existing harness modes run on.** → A blind reference keyword,
   `reference`, and both existing snapshots regenerate once (D8).
   Alternative: a centre-of-breed origin for fixtures only, which keeps the
   snapshots byte-identical but needs either a second entry point for
   successors or a `succeed` that accepts a raw origin. If you would rather
   keep the old snapshots than keep the shrine as the only door, say so and
   D8 flips.
2. **What the shrine decides.** → Breed, six base offsets, six affinity
   offsets, one lifespan offset (D4). Alternatives: breed only (about 1.6
   bits; assertion 3 becomes a breed comparison); also weight (no gameplay
   effect today); also a name or portrait (out of scope).
3. **Independent or zero-sum offsets.** → Independent, so keywords differ in
   quality as well as shape (D4). Alternative: zero-sum base and affinity
   offsets, which guarantees against dead draws and makes assertion 2 moot
   but gives every keyword the same ceiling.
4. **Symmetric bands.** → One `spread` per axis, `[−spread, +spread]`.
   Alternative: `{ min, max }` per axis so a designer can skew a band (more
   upside than downside, say). Cheap to add later without moving readings on
   the current symmetric bands.
5. **Keyword canonicalisation.** → None in the sim; exact code points (D3).
   Alternatives: ASCII-only lowercasing and trimming (table-free, so stable);
   full NFC and case folding (needs tables; not stable across engines).
6. **Where the hash constants live.** → `src/sim/hash.ts` behind a one-file
   lint override and ADR 0010 (D5). Alternative: a `shrine.json` content
   file, which keeps the lint rule intact at the cost of putting the one
   thing that must never change into the directory that exists to be changed.
7. **Digest width and algorithm.** → 64 bits as two FNV-1a words with the
   murmur3 finaliser, lanes by a splitmix step (D3). Alternatives: 32 bits
   (about one colliding pair per 100,000 shared keywords); murmur3 x86_128
   proper (more constants, same guarantees); pure-rand as the lane expander
   (ties stability to a dependency).
8. **`succeed` names a keyword, and the line keeps its name.** → Yes to both
   (D7). Alternative: `succeed` keeps a breed id and only the first creature
   comes from the shrine, which leaves two kinds of creature in the game.
9. **Breed selection by content order.** → `breeds[lane × k / 2^32]` in
   content order (D4). Adding or reordering a breed remaps about `1/k` of
   keywords. Alternative: a fixed slot table in content (say 60 slots
   assigned to breeds) so a new breed takes named slots and only those
   keywords move; more content, same uniformity, and the remap becomes a
   reviewable diff rather than a side effect.
10. **Which play axis is asserted.** → Drill focus asserted, cadence
    reported (D12). Alternatives: assert both (cadence would fail for
    raising-loop reasons); cross them into fifteen policies (cost).
11. **The uniformity test.** → Chi-square at 0.01 on a 100,000-keyword hash
    sample and on all 702 one- and two-letter keywords (D10). Alternatives:
    a max-deviation tolerance; a larger alphabet for the short sample.
12. **What a dead draw is.** → The median `balanced` run fails to reach C
    (share below 0.5), over the sample and the floor corners (D11).
    Alternatives: any run reaches C (weakest reading of "cannot"); a higher
    share such as 0.9; a different floor rank.
13. **Per-keyword rows in the snapshot.** → Included, compact (D14).
    Alternative: aggregates only, with the five best and five worst keywords
    as exhibits.
14. **The keyword in state.** → Stored in `creature.origin` (D6).
    Alternative: keep it in the action log only, which would force
    dispositions to carry a literal keyword and would turn the chained control
    into a comparison between two creatures.
15. **Sweep defaults.** → 100 keywords, 40 seeds, 100,000 hash samples,
    seven policies (D9). Alternatives: 200 keywords at 20 seeds (better
    coverage, noisier per-keyword deltas, and `τ` at n = 20 is near the
    noise); `balanced` only for a cheaper sweep that cannot answer the play
    row.
16. **What happens to `--policy` and `--breed` on the CLI.** → `--keyword`
    is added with the reference keyword as default; no `--breed` flag ever
    existed and none is added; the focus policies are not exposed on the
    CLI. Alternative: `--policy focus:<drill>` so a per-keyword harness row
    can be reproduced by hand, as the promotion-month rows can today.
