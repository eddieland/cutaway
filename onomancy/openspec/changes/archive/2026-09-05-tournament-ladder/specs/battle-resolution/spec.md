## Purpose

Resolve one battle between two stat blocks deterministically from the RNG
state, so that the six stats each have one observable job and the harness
can score a build by whether it wins rather than by its stat sum.

Every number named below is a `tuning.json` key under `battle`, or a content
field. Multipliers are in `scale` units. All arithmetic is integer.

## ADDED Requirements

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
From effective stats, each side SHALL derive: hit points
`battle.hp.base + floor(grit × battle.hp.perGrit / scale)`; damage dealt to a
defender as `max(battle.damage.min, floor((might × battle.damage.mightWeight − defender.guard × battle.damage.guardWeight) / scale))`;
and hit chance against a defender as
`clamp(battle.hit.base + (wit − defender.poise) × battle.hit.perPointLead, battle.hit.min, battle.hit.max)`
in `scale` units.

#### Scenario: Guard reduces damage to the floor
- **WHEN** a defender's guard is large enough that the weighted difference is zero or negative
- **THEN** each hit deals exactly `battle.damage.min`

#### Scenario: Hit chance is clamped
- **WHEN** an attacker's wit exceeds the defender's poise by more than the range allows
- **THEN** the hit chance equals `battle.hit.max`, and symmetrically `battle.hit.min` for a large deficit

### Requirement: Action order follows pace
Each side SHALL hold a tempo counter starting at 0. Time advances in ticks;
on every tick each side adds its effective pace to its tempo. A side whose
tempo is at or above `battle.tempo.threshold` takes one action that tick and
subtracts the threshold. When both sides are ready on the same tick, the side
with the higher effective pace acts first; if equal, the challenger acts
first. A side acts at most once per tick. Ticks on which nobody acts have no
observable effect, so an implementation MAY skip them.

#### Scenario: Faster side acts more often
- **WHEN** the challenger's effective pace is twice the opponent's
- **THEN** over the battle the challenger takes at least as many actions as the opponent, and takes the first action

### Requirement: An action is one hit roll
An action SHALL consume exactly one RNG draw, uniform in `[0, scale − 1]`.
The attack hits when the draw is strictly less than the attacker's hit
chance, in which case the defender's hit points decrease by the attacker's
damage. A miss changes nothing but the RNG state. No other step of a battle
consumes a draw.

#### Scenario: Draw count equals action count
- **WHEN** a battle is resolved
- **THEN** the RNG state has advanced by exactly the number of actions taken

#### Scenario: Certain hit still draws
- **WHEN** the attacker's hit chance equals `battle.hit.max`
- **THEN** the action still consumes one draw

### Requirement: Battle end and winner
The battle SHALL end when a side's hit points reach 0, and the other side
wins. If neither side has reached 0 after `battle.maxActions` actions in
total, the side with the larger remaining hit-point fraction wins, compared
by cross-multiplication (`hpA × maxHpB` against `hpB × maxHpA`); an exact tie
goes to the opponent. The resolver returns the winner and the new RNG state,
and nothing else.

#### Scenario: Knockout
- **WHEN** a hit reduces the defender's hit points to 0 or below
- **THEN** the attacker wins and no further action is taken

#### Scenario: Stall goes to the opponent on a tie
- **WHEN** `battle.maxActions` actions pass with both sides at the same hit-point fraction
- **THEN** the opponent wins

### Requirement: Resolution is a pure function
Given the same two stat blocks, the same challenger fatigue, the same tuning,
and the same RNG state, the resolver SHALL return the same winner and the
same RNG state. It SHALL NOT read or write anything else.

#### Scenario: Same inputs, same result
- **WHEN** the resolver is called twice with deeply equal inputs
- **THEN** the results are deeply equal (fast-check property over random stat blocks and seeds)
