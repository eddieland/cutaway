## MODIFIED Requirements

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
