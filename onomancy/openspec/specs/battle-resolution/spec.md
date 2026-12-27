# battle-resolution Specification

## Purpose
Resolve one battle between two stat blocks deterministically from the RNG
state, so that the six stats each have one observable job and the harness
can score a build by whether it wins rather than by its stat sum.

Every number named below is a `tuning.json` key under `battle`, or a content
field. Multipliers are in `scale` units. All arithmetic is integer.

## Requirements

### Requirement: Effective stats
A side's effective stats SHALL be its raw stats, each multiplied by
`battle.fatiguePenalty.multiplier / scale` (floored) when the side's fatigue
is at or above `battle.fatiguePenalty.threshold`, and unchanged otherwise.
Opponents from content have fatigue 0. Effective stats are computed once,
before the first action, and never change during a battle.

#### Scenario: Fatigued challenger is weaker
- **WHEN** two challengers with identical stats face the same opponent from the same RNG state, and one has fatigue at the penalty threshold
- **THEN** the fatigued challenger's every effective stat is at most the fresh challenger's

### Requirement: Derived battle values
From effective stats, each side SHALL derive hit points
`battle.hp.base + floor(grit × battle.hp.perGrit / scale)`, and, per attack
technique `t` it may use, damage against a defender as
`max(battle.damage.min, floor(raw × t.power / scale))` where `raw` is 0 when
`might × battle.damage.mightWeight − defender.guard × battle.damage.guardWeight`
is at most 0 and `floor(that / scale)` otherwise, and hit chance against a
defender as
`clamp(battle.hit.base + (wit − defender.poise) × battle.hit.perPointLead + t.accuracy, battle.hit.min, battle.hit.max)`
in `scale` units. With `t.power` equal to `scale` and `t.accuracy` 0 these
are the plain values `max(battle.damage.min, floor((might × mightWeight − guard × guardWeight) / scale))`
and `clamp(base + lead × perPointLead, min, max)` exactly.

#### Scenario: Guard reduces damage to the floor
- **WHEN** a defender's guard is large enough that the weighted difference is zero or negative
- **THEN** each hit deals exactly `battle.damage.min`, whatever the technique's `power`

#### Scenario: Hit chance is clamped
- **WHEN** an attacker's wit exceeds the defender's poise by more than the range allows, with or without a technique's `accuracy`
- **THEN** the hit chance equals `battle.hit.max`, and symmetrically `battle.hit.min` for a large deficit

#### Scenario: Neutral technique is the plain value
- **WHEN** a technique has `power` `scale` and `accuracy` 0
- **THEN** its damage and hit chance equal the plain formulas for every pair of stat blocks (fast-check property)

### Requirement: Action order follows pace
Each side SHALL hold a tempo counter starting at 0. Time advances in ticks;
on every tick each side adds its effective pace to its tempo. A side whose
tempo is at or above `battle.tempo.threshold` takes one action that tick and
subtracts `floor(battle.tempo.threshold × t.tempo / scale)` for the
technique `t` it used, which MAY leave its tempo negative. When both sides
are ready on the same tick, the side with the higher effective pace acts
first; if equal, the challenger acts first. A side acts at most once per
tick. Ticks on which nobody acts have no observable effect, so an
implementation MAY skip them.

#### Scenario: Faster side acts more often
- **WHEN** the challenger's effective pace is twice the opponent's and both use techniques of `tempo` `scale`
- **THEN** over the battle the challenger takes at least as many actions as the opponent, and takes the first action

#### Scenario: Cheaper technique acts more often
- **WHEN** two sides of equal effective pace fight to `battle.maxActions`, one using only a technique of `tempo` below `scale`
- **THEN** that side takes at least as many actions as the other

### Requirement: An action is one hit roll
An action SHALL consume exactly one RNG draw, uniform in `[0, scale − 1]`,
whatever technique it uses. The side SHALL first choose its technique per
the techniques spec. For an attack, the attack hits when the draw is
strictly less than the attacker's hit chance for that technique, in which
case the defender's hit points decrease by the technique's damage, less what
a held ward prevents, and a held ward may counter, per the techniques spec.
A miss changes nothing but the RNG state. For a ward, the draw is consumed
and ignored and the side holds the ward. No other step of a battle consumes
a draw.

#### Scenario: Draw count equals action count
- **WHEN** a battle is resolved
- **THEN** the RNG state has advanced by exactly the number of actions taken, wards included

#### Scenario: Certain hit still draws
- **WHEN** the attacker's hit chance equals `battle.hit.max`
- **THEN** the action still consumes one draw

#### Scenario: A ward still draws
- **WHEN** a side's chosen technique is a ward
- **THEN** the action consumes one draw and no hit points change

### Requirement: Battle end and winner
The battle SHALL end when a side's hit points reach 0, and the other side
wins; a counter that reduces the attacker to 0 ends it with the defender as
winner. If neither side has reached 0 after `battle.maxActions` actions in
total, the side with the larger remaining hit-point fraction wins, compared
by cross-multiplication (`hpA × maxHpB` against `hpB × maxHpA`); an exact
tie goes to the opponent. The resolver returns the winner and the new RNG
state, and nothing else; the narrator returns the same two plus the log.

#### Scenario: Knockout
- **WHEN** a hit reduces the defender's hit points to 0 or below
- **THEN** the attacker wins and no further action is taken

#### Scenario: Knockout by counter
- **WHEN** a blocked hit leaves the defender above 0 and the counter reduces the attacker to 0 or below
- **THEN** the defender wins and no further action is taken

#### Scenario: Stall goes to the opponent on a tie
- **WHEN** `battle.maxActions` actions pass with both sides at the same hit-point fraction
- **THEN** the opponent wins

### Requirement: Resolution is a pure function
Given the same two stat blocks, the same fatigue, the same technique lists,
the same stances, the same tuning, and the same RNG state, the resolver
SHALL return the same winner and the same RNG state, and the narrator the
same log. It SHALL NOT read or write anything else. A technique id in a
combatant's list that names no technique in content SHALL be skipped.

#### Scenario: Same inputs, same result
- **WHEN** the resolver is called twice with deeply equal inputs
- **THEN** the results are deeply equal (fast-check property over random stat blocks, technique subsets, stances, and seeds)

#### Scenario: Unknown technique is skipped
- **WHEN** a combatant's list holds an id absent from content beside its innate attack
- **THEN** the battle resolves as if the id were not there

### Requirement: Combatants carry techniques and a stance
A combatant SHALL be a stat block, a fatigue, an ordered list of technique
ids, and a stance. The challenger's are `creature.stats`, `creature.fatigue`,
`creature.techniques`, and the entered stance; an opponent's are its content
stats, fatigue 0, its content `techniques`, and its content `stance`.
Effective stats, hit points, and per-technique damage and hit chance SHALL
be computed once before the first action; a held ward is the only thing
about a side that changes between actions besides its tempo and hit points.

#### Scenario: Opponents fight in their own style
- **WHEN** an opponent's content lists a feint and stance `feint`
- **THEN** every action it takes in a battle is that feint, and its hit chance carries the feint's `accuracy`

#### Scenario: Ward state is the only mid-battle change
- **WHEN** any battle is narrated
- **THEN** every `impact` by one side uses the damage and hit chance derived before the first action for the technique it names, whatever happened earlier in the battle
