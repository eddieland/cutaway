# techniques Specification

## Purpose
Techniques: what a creature learns by training and what it fights with. This
spec fixes techniques as content, how a creature comes to know one, how a
battle picks one each action, what a strike, a feint, and a ward do, and the
bound that says a creature knowing nothing fights exactly as it did before
techniques existed.

Every number named below is a content field on a technique or an opponent,
or a `tuning.json` key, in `scale` units where it is a multiplier. All
arithmetic is integer. Shipped values are guesses to be read against the
harness, not designed values.

## Requirements

### Requirement: Technique content
`techniques.json` SHALL list techniques, each with `id`, `name`, `class`
(exactly one of `strike`, `feint`, `ward`, in that canonical order),
`innate` (boolean), `power`, `accuracy`, `tempo`, `counter` (integers in
`scale` units), `breeds` (a non-empty list of breed ids that may know it),
`drill` (the id of the drill that teaches it, absent iff `innate`), and
`requires` (a full six-stat block of thresholds, all 0 iff `innate`).
Validation SHALL reject a duplicate id, an unknown breed or drill id, a
`tempo` of 0, a ward whose `accuracy` is not 0 or whose `power` exceeds
`scale`, a strike or feint whose `counter` is not 0, a class with no
technique, and a breed for which no innate technique of class `strike` or
`feint` lists it. Opponents in `tournaments.json` SHALL each carry a
non-empty `techniques` list of technique ids, at least one of class `strike`
or `feint`, and a `stance` that is a class; validation SHALL reject an
unknown id and a list with no attack.

#### Scenario: Shipped techniques validate
- **WHEN** `loadContent()` runs on the committed data
- **THEN** it returns at least one technique per class, at least one innate attack for every breed, and every opponent's technique ids resolve

#### Scenario: A breed with no innate attack is rejected
- **WHEN** every innate technique that lists some breed is a ward, or none lists it
- **THEN** `loadContent()` throws

#### Scenario: A ward that hits is rejected
- **WHEN** a technique of class `ward` has a non-zero `accuracy` or a `power` above `scale`
- **THEN** `loadContent()` throws

#### Scenario: An opponent that cannot attack is rejected
- **WHEN** an opponent lists only wards, or names a technique id absent from content
- **THEN** `loadContent()` throws

### Requirement: Innate techniques are known at arrival
Every creature the shrine seats, by `initialState` or by any legacy of
`succeed`, SHALL arrive knowing exactly the innate techniques whose `breeds`
include its `origin.breed`, in content order, and nothing else. Offspring
inherit stats, never techniques. Coaches teach nothing.

#### Scenario: Newborn knows its innate techniques
- **WHEN** `initialState(seed, keyword, content)` is called
- **THEN** `creature.techniques` equals the ids of the innate techniques listing `origin.breed`, in content order

#### Scenario: Successor starts over
- **WHEN** a dead creature that learned techniques is succeeded with any legacy
- **THEN** the successor's `techniques` are the innate ones for its own `origin.breed`, whatever the parent knew

### Requirement: Techniques are learned by training
An applicable `train(drill, intensity)` SHALL, after applying its stat gains,
append to `creature.techniques` every technique in content order that is not
already known, whose `breeds` include `origin.breed`, whose `drill` is the
drilled drill, and whose every `requires[s]` is at most the post-gain
`stats[s]`. Learning SHALL consume no RNG draw, SHALL NOT depend on
intensity, coaches, or the month, and SHALL be the only way a non-innate
technique enters a creature's list. A known technique is never forgotten.

#### Scenario: Threshold met on the teaching drill
- **WHEN** a creature whose breed may learn technique `t` trains `t.drill` and its post-gain stats meet every threshold in `t.requires`
- **THEN** `t.id` is the last entry of `creature.techniques` and the RNG advanced by exactly the one training draw

#### Scenario: Wrong drill teaches nothing
- **WHEN** the same creature meets `t`'s thresholds but trains a drill other than `t.drill`
- **THEN** `creature.techniques` is unchanged

#### Scenario: Threshold judged after the gain
- **WHEN** a creature one point below `t.requires` on the drilled stat trains `t.drill` and the gain carries it to the threshold
- **THEN** `t` is learned in that same action

#### Scenario: Breed gate
- **WHEN** a creature whose `origin.breed` is not in `t.breeds` trains `t.drill` with every threshold met
- **THEN** `t` is not learned, whatever its stats

#### Scenario: Learned once, kept for life
- **WHEN** an arbitrary action sequence is folded through `reduce` from any seed and keyword
- **THEN** within a generation `creature.techniques` only ever grows by appending, never loses an entry, and never holds a duplicate (fast-check property)

### Requirement: Technique selection follows the stance
In a battle, a side SHALL choose its technique for each action as follows.
Order the classes with the side's stance first and the remaining classes in
canonical order. Walk that order; in each class consider the side's known
techniques of that class, skipping class `ward` entirely while the side
already holds a ward; the first class with a candidate yields the candidate
with the highest `power`, earliest in the known list on a tie. Selection
reads the known list, the stance, and the ward state, draws nothing, and is
the same function for the challenger and for an opponent, whose known list
is its content `techniques` and whose stance is its content `stance`.

#### Scenario: Stance class comes first
- **WHEN** a side knows an attack of every class and fights in stance `feint`
- **THEN** every action it takes uses its highest-power feint

#### Scenario: Ward stance alternates
- **WHEN** a side knowing a ward and a strike fights in stance `ward` and its ward is not consumed between its actions
- **THEN** its first action raises the ward and its second action, still warded, is the strike

#### Scenario: Fallback to the innate attack
- **WHEN** a side knows only its innate strike and fights in stance `feint` or `ward`
- **THEN** every action is the innate strike

#### Scenario: Highest power wins the class
- **WHEN** a side knows two strikes and fights in stance `strike`
- **THEN** every action is the strike with the higher `power`, the earlier-known one on a tie

### Requirement: Strikes and feints are attacks
An action with a technique `t` of class `strike` or `feint` SHALL be one hit
roll: one draw uniform in `[0, scale − 1]`, hitting iff the draw is strictly
below `clamp(battle.hit.base + (wit − defender.poise) × battle.hit.perPointLead + t.accuracy, battle.hit.min, battle.hit.max)`.
A hit's damage SHALL be `max(battle.damage.min, floor(raw × t.power / scale))`
where `raw` is 0 when `might × battle.damage.mightWeight − defender.guard × battle.damage.guardWeight`
is at most 0 and `floor(that / scale)` otherwise; the hit is *glancing* when
`floor(raw × t.power / scale)` is below `battle.damage.min` and *clean*
otherwise. Acting SHALL subtract `floor(battle.tempo.threshold × t.tempo / scale)`
from the side's tempo, which MAY go negative; readiness is unchanged.
Effective stats are still computed once, before the first action.

#### Scenario: Power scales the hit
- **WHEN** two techniques differ only in `power` and both hit the same defender from the same stats
- **THEN** the higher-power hit deals at least as much damage, and exactly `floor(raw × power / scale)` when that is at least `battle.damage.min`

#### Scenario: Accuracy moves the chance
- **WHEN** a technique has positive `accuracy`
- **THEN** its hit chance is the plain chance plus `accuracy`, clamped to `[battle.hit.min, battle.hit.max]`

#### Scenario: Cheap tempo acts more often
- **WHEN** two sides of equal pace fight, one whose only technique has `tempo` below `scale` and one at `scale`, to `battle.maxActions`
- **THEN** the cheaper side takes at least as many actions

#### Scenario: Guard wall glances
- **WHEN** `raw` is 0 against a defender's guard
- **THEN** every hit deals exactly `battle.damage.min` and is glancing, whatever the technique's `power`

### Requirement: Wards block and counter
An action with a technique `t` of class `ward` SHALL consume one draw like
any action, ignore the draw, subtract `t`'s tempo cost, and leave the side
holding `t` as its ward. While a side holds a ward, the next hit that lands
on it SHALL be *blocked*: the defender loses `damage − prevented` where
`prevented = floor(damage × t.power / scale)`, the ward is consumed, and, if
the defender's hit points are still above 0 and `t.counter` is positive, the
attacker loses `floor(prevented × t.counter / scale)`. A miss consumes no
ward. A side never holds two wards. A counter that reduces the attacker to 0
ends the battle with the defender as winner.

#### Scenario: A full ward stops the hit
- **WHEN** a defender holds a ward with `power` equal to `scale` and a hit lands
- **THEN** the defender loses 0 hit points, the ward is gone, and the next landing hit is not blocked

#### Scenario: Counter wounds the attacker
- **WHEN** a defender holds a ward with positive `counter` and a hit lands that leaves the defender above 0
- **THEN** the attacker's hit points fall by `floor(prevented × counter / scale)`

#### Scenario: A knockout is not countered
- **WHEN** a blocked hit still reduces the defender to 0
- **THEN** the attacker wins and loses nothing to the counter

#### Scenario: A miss keeps the ward
- **WHEN** a defender holds a ward and the attacker's draw misses
- **THEN** the ward is still held and the RNG advanced by one draw

#### Scenario: A ward is one draw
- **WHEN** a side raises a ward
- **THEN** the RNG state advanced by exactly one draw, so the draw count still equals the action count

### Requirement: Techniques never leave the ring
A technique SHALL read stats and SHALL NOT write stats, meters, lifespan,
money, rank, or the month. Counter damage is battle hit points, never the
creature's. Nothing about a technique is consumed, cooled down, or changed by
using it.

#### Scenario: Meters only, as before
- **WHEN** any tournament is entered in any stance
- **THEN** `lifespan`, every stat, fullness, weight, and `creature.techniques` equal their values before the action, and fatigue and stress rose by exactly the per-battle costs of the tournament-ladder spec

### Requirement: Innate-only battles are the plain resolver
With both sides knowing only techniques of `power` `scale`, `accuracy` 0,
and `tempo` `scale`, and no wards, a battle SHALL produce the same winner
and the same RNG state as the pre-technique resolver for the same stat
blocks, fatigue, tuning, and seed, bit for bit. A committed fixture of
pre-technique outcomes SHALL guard this.

#### Scenario: Pinned outcomes hold
- **WHEN** every entry of `test/fixtures/battle-vectors.json` (stat blocks, fatigue, seed, winner, draw count, computed by the resolver before this change) is replayed with only the innate technique on both sides
- **THEN** every winner and draw count matches

#### Scenario: Neutral multipliers are the identity
- **WHEN** a technique has `power` `scale`, `accuracy` 0, and `tempo` `scale`
- **THEN** its damage, hit chance, and tempo cost equal the plain formulas of the battle-resolution spec for every stat block (fast-check property)

### Requirement: Stance policies
`stance(class)` SHALL be a raising policy with the `balanced` cadence
(alternate train and rest over non-tournament months, rotate through drills
in content order at `normal` intensity, feed the first food) that enters
every applicable meet at its own rank with the given stance. One SHALL be
built per class in canonical order and named `stance:<class>`. Stance
policies SHALL NOT be registered in the `policies` map. Because reference
policies fight in `strike`, `stance:strike` SHALL emit exactly the actions
`balanced` emits.

#### Scenario: Stance is fixed
- **WHEN** a stance policy drives a lifecycle from any seed and keyword
- **THEN** every `enter_tournament` it emits names its class, and no emitted action is the identity while the creature is alive

#### Scenario: Strike stance is the reference
- **WHEN** `stance:strike` and `balanced` are called on deeply equal states
- **THEN** they return deeply equal actions

#### Scenario: Stance is not a registered policy
- **WHEN** the policy names are listed
- **THEN** no name begins with `stance:`
