## Context

`State` holds everything, `reduce` is total, and each action has a fixed number
of RNG draws. Balance numbers live in content. ADR 0017 records the decisions
that outlive this change. This file records the smaller ones.

## Goals / Non-Goals

**Goals:** a creature that acts, an answer that matters, and no answer that is
right for everybody.

**Non-Goals:** obedience in the ring, called stances, and new battle rules. A
web screen for any of this.

## Decisions

- **D1. New lanes go last.** `laneCount` grows from 14 to 20. A lane is a
  function of the digest and its index, so the first 14 keep their values. The
  hated food is drawn from the foods that remain after the loved one.
- **D2. A moment opens after the regimen action.** What the creature was doing
  is then one of the three things that decide what it does. The others are its
  temper and its habits. The moment is on the ledger, so it ends with the month.
- **D3. Two draws for every regimen action.** The first decides whether a
  moment opens. The second decides which habit shows. Both always happen, from
  one fixed range. The count is then a property of the action and not of the
  creature.
- **D4. Effects are a closed set of kinds.** They are `training`, `ring`,
  `rest`, `fatigue_cost`, `stress_cost`, `appetite`, and `coins`. `habitBonus`
  is the one reader. A new habit is content, and a new kind is code.
- **D5. Validation holds the two-sidedness.** Every habit has an effect that
  helps and one that harms, or content does not load. The harness then measures
  that both sides matter.
- **D6. Praise wears out.** `indulgence` rises with each praise and falls each
  month. The worth of praise is what is left of it. Without this, constant
  praise raised every habit at no cost.
- **D7. A coin a month is a habit's largest effect.** Coins buy entries, and
  entries are the climb. The validator counts habit coins together with the
  best prize against `boundPerMonth`.
- **D8. Inheritance takes the larger value and not the sum.** A line that keeps
  one keyword gains no strength from birth alone (invariant 7).
- **D9. Tastes are learned by feeding.** The creature records what it has eaten.
  `knownTastes` answers from that record, and the portal shows nothing else.
- **D10. An old save is refused.** It would load and replay to a different
  life. A refusal is a message that the player can read.
- **D11. Reference policies never answer.** Their only change is that they stop
  feeding a food once the creature has shown that it hates it.

## Risks / Trade-offs

- [Six lanes read content order for foods] → Adding a food later changes the
  tastes of existing keywords. The breed, stats, and lifespan do not change.
- [Three foods] → A player knows both tastes within a few months. More foods fix
  this, at the cost above.
- [Bond has no effect yet] → A player who ignores it loses nothing today. The
  change that adds calls to the ring gives it one.
- [Two thin assertions] → The least common preference between answers reads
  0.070 against 0.05. The weakest side of a habit reads 0.338 against 0.33.
- [Harness time] → The whole run rose from 20 to about 75 seconds.

## Migration Plan

None. The deployed page keeps no saves. A revert of this change is safe.

## Open Questions

- Does an ignored moment need a mark in the month's record?
- Which foods come next, and does a taste need a version of its own before
  then?
