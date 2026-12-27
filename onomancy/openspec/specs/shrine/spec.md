# shrine Specification

## Purpose
The shrine: a keyword, hashed, becomes a creature. This spec fixes the hash
(frozen forever, versioned, pinned), the reading from hash to breed and
starting characteristics (content-driven, bounded, valid by construction),
and the rule that every creature in the game enters through it. It says
nothing about what a keyword means; no keyword is special.

Every number named below is a `tuning.json` key or a content field, except
the hash constants, which are the algorithm and live in the one frozen file
(ADR 0010). Shipped band values are guesses to be read against the harness,
not designed values.

## Requirements

### Requirement: The digest is a frozen function of the keyword
`keywordDigest(keyword)` SHALL be a pure function of the keyword's sequence
of Unicode code points, in order, exactly as given: no trimming, no case
folding, no normalisation. It SHALL use 32-bit integer arithmetic only
(`Math.imul`, xor, shifts, unsigned conversion) with no dependency outside
the language, SHALL mix `SHRINE_VERSION` into its seed, and SHALL return a
64-bit digest as two unsigned 32-bit words. The function and every constant
it uses SHALL live in `src/sim/hash.ts`, and that file SHALL NOT change once
it has landed: a different hash is a new exported function with a new
version alongside it, never an edit. `SHRINE_VERSION` 1 SHALL always name
this function.

#### Scenario: Same keyword, same digest
- **WHEN** `keywordDigest` is called twice with equal keywords, in one process or across machines
- **THEN** the two digests are equal

#### Scenario: Code points are exact
- **WHEN** the keywords `fable`, `Fable`, and `fable ` (trailing space) are hashed
- **THEN** each digest equals its entry in the pinned vectors and no two are equal

#### Scenario: The empty string is a keyword
- **WHEN** the empty string is hashed
- **THEN** the digest is defined and equals its pinned vector

#### Scenario: Astral code points hash as one code point
- **WHEN** a keyword containing a code point above U+FFFF is hashed
- **THEN** the digest equals its pinned vector, which was computed over code points and not over UTF-16 code units

### Requirement: A keyword reads to an origin
`consultShrine(keyword, content)` SHALL return
`Origin = { version, keyword, breed, base, affinity, lifespanMonths, temper, loves, hates }`,
computed from lanes `lane(digest, i)` for `i` in `[0, laneCount(content))`
where `laneCount = 2 + 2 × n + 6` for `n` stats, each lane an unsigned 32-bit
integer, and `laneToRange(lane, lo, hi) = lo + floor(lane × (hi − lo + 1) / 2^32)`:

- `breed` is `content.breeds[laneToRange(lane_0, 0, k − 1)].id` for `k`
  breeds in content order;
- `base[s_j] = breed.baseStats[s_j] + laneToRange(lane_{1+j}, −shrine.base.spread, +shrine.base.spread)`;
- `affinity[s_j] = breed.affinity[s_j] + laneToRange(lane_{1+n+j}, −shrine.affinity.spread, +shrine.affinity.spread)`;
- `lifespanMonths = breed.lifespanMonths + laneToRange(lane_{1+2n}, −shrine.lifespan.spread, +shrine.lifespan.spread)`;
- `temper[a_j] = laneToRange(lane_{2+2n+j}, −shrine.temper.spread, +shrine.temper.spread)` for the four axes `bold`, `warm`, `lively`, `stubborn`;
- `loves` is `content.foods[laneToRange(lane_{6+2n}, 0, f − 1)].id` for `f` foods in content order, and `hates` is chosen the same way by `lane_{7+2n}` from the other `f − 1` foods;
- `version` is `SHRINE_VERSION` and `keyword` is the input, unchanged.

`consultShrine(keyword, content)` SHALL equal
`readOrigin(keyword, lanes(keywordDigest(keyword)), content)` for every
keyword: the reading is a function of the digest and content alone. No
keyword, digest, or lane SHALL be compared against a literal anywhere in the
sim; no keyword is special.

#### Scenario: Reading is deterministic
- **WHEN** `consultShrine` is called twice with equal keywords and the same content
- **THEN** the two origins are deeply equal

#### Scenario: The new lanes move nothing old
- **WHEN** a keyword in the pinned vectors is read
- **THEN** its breed, base, affinity, and lifespan are what they were before the character lanes existed

#### Scenario: No food is both loved and hated
- **WHEN** an arbitrary keyword is read
- **THEN** `loves` and `hates` name two different foods in content (fast-check property)

#### Scenario: Reading is the composition
- **WHEN** an arbitrary keyword is read
- **THEN** `consultShrine(keyword, content)` deeply equals `readOrigin(keyword, lanes(keywordDigest(keyword)), content)` (fast-check property)

#### Scenario: Reading stays within its bands
- **WHEN** an arbitrary keyword is read
- **THEN** `breed` names a breed in content, every `|base[s] − breed.baseStats[s]| ≤ shrine.base.spread`, every `|affinity[s] − breed.affinity[s]| ≤ shrine.affinity.spread`, and `|lifespanMonths − breed.lifespanMonths| ≤ shrine.lifespan.spread` (fast-check property)

#### Scenario: Zero bands read the breed's centre
- **WHEN** every `shrine.*.spread` is 0 and an arbitrary keyword is read
- **THEN** `base` equals the breed's `baseStats`, `affinity` equals the breed's `affinity`, and `lifespanMonths` equals the breed's `lifespanMonths`, and every temper axis is 0; only the breed varies with the keyword

#### Scenario: Keywords keep their order on every axis
- **WHEN** two lanes `a ≤ b` are mapped with the same `lo` and `hi`
- **THEN** `laneToRange(a, lo, hi) ≤ laneToRange(b, lo, hi)` (fast-check property over lanes and spreads)

#### Scenario: Widening a band never reverses an offset
- **WHEN** one lane is mapped at spreads `s1 < s2` to `o1 = laneToRange(lane, −s1, s1)` and `o2 = laneToRange(lane, −s2, s2)`
- **THEN** `o2 ≥ o1` if `o1 > 0`, and `o2 ≤ o1` if `o1 < 0` (fast-check property)

### Requirement: Every reading is a valid creature by construction
Content validation SHALL reject, for any breed and any stat `s`,
`baseStats[s] − shrine.base.spread < 0`,
`baseStats[s] + shrine.base.spread > stats.cap`,
`affinity[s] − shrine.affinity.spread < 1`, or
`lifespanMonths − shrine.lifespan.spread < 1`. Consequently every origin
has base stats in `[0, stats.cap]`, positive affinity on every stat, and a
positive lifespan, before any action is reduced.

#### Scenario: Shipped bands validate
- **WHEN** `loadContent()` runs on the committed data
- **THEN** it returns a `shrine` block and every breed clears all four checks

#### Scenario: A band that can reach below zero is rejected
- **WHEN** `shrine.base.spread` exceeds some breed's lowest base stat
- **THEN** `loadContent()` throws

#### Scenario: A band that can zero an affinity is rejected
- **WHEN** `shrine.affinity.spread` is at least some breed's lowest affinity
- **THEN** `loadContent()` throws

#### Scenario: A band that can kill a newborn is rejected
- **WHEN** `shrine.lifespan.spread` is at least some breed's `lifespanMonths`
- **THEN** `loadContent()` throws

### Requirement: Pinned mappings guard the hash and the content
`test/fixtures/shrine-vectors.json` SHALL hold at least twelve entries of
`{ keyword, digest, origin }`, computed once at implementation and committed,
including: the empty string; a one-character keyword; a keyword containing a
space; two keywords differing only in letter case; two differing only in a
trailing space; a keyword with non-ASCII letters; a keyword with a code point
above U+FFFF; and a keyword of more than 32 code points. A test SHALL fail if
`keywordDigest` of any entry's keyword differs from its `digest`, or if
`consultShrine` of it under the committed content differs from its `origin`.
The `digest` values SHALL never be updated. An `origin` value MAY be updated
only by a commit that changes content or tuning and says in its message that
it moves pinned readings.

#### Scenario: Vectors hold
- **WHEN** the pinned test runs on the committed hash, content, and tuning
- **THEN** every entry's digest and origin match

#### Scenario: Moving a band moves the fixture
- **WHEN** any `shrine.*.spread` or any breed field is changed and the fixture is not
- **THEN** at least one origin entry fails, so the remap is a deliberate act

### Requirement: The shrine seats every creature
`initialState(seed, keyword, content)` SHALL seat a newborn of
`consultShrine(keyword, content)`: `creature.origin` is that reading, stats
equal `origin.base`, `lifespan` equals `origin.lifespanMonths`, `weight`
equals the breed's `baseWeight`, and every other field is as before.
`succeed(legacy, keyword, replace?)` SHALL seat the shrine's reading of its
`keyword` per the generational-ratchet spec. There SHALL be no public entry
point that seats a creature from a breed id or from a caller-supplied origin.
The shrine SHALL NOT read or advance the RNG: the RNG state after
`initialState` is derived from `seed` alone, and `succeed` leaves it
unchanged.

#### Scenario: Initial state from a keyword
- **WHEN** `initialState(seed, keyword, content)` is called
- **THEN** `creature.origin` deeply equals `consultShrine(keyword, content)`, stats equal `origin.base`, `lifespan` equals `origin.lifespanMonths`, and `weight` equals the origin's breed's `baseWeight`

#### Scenario: The keyword decides who, the seed decides how
- **WHEN** two farms are started with the same keyword and different seeds, and two more with the same seed and different keywords
- **THEN** the first pair have deeply equal origins and different RNG states, and the second pair have equal RNG states and (for keywords whose readings differ) different origins

#### Scenario: The shrine draws nothing
- **WHEN** any `initialState` or applicable `succeed` is evaluated
- **THEN** the RNG state equals `seedRng(seed)` after `initialState`, and equals its value before the action after `succeed`

#### Scenario: Same name, same creature
- **WHEN** a dead creature is succeeded with its own `origin.keyword` and legacy `none`
- **THEN** the successor's `origin` deeply equals the dead creature's `origin`

### Requirement: The shrine is versioned
`SHRINE_VERSION` SHALL be 1 and SHALL be recorded in every origin the shrine
produces. A future hash SHALL be a new exported function with
`SHRINE_VERSION` 2 or higher, added beside the version-1 function and its
vectors, which remain unchanged.

#### Scenario: Version is recorded
- **WHEN** an arbitrary action sequence, including successions, is folded through `reduce` from any seed and keyword
- **THEN** `creature.origin.version` equals `SHRINE_VERSION` in every state (fast-check property)
