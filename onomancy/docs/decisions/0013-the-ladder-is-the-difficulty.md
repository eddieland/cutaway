# 0013. The ladder is the difficulty, and the climb is the measure

Status: accepted. Date: 2026-09-07. Amends 0012.

## Context

`p50RoundsFought` read **14**, against a median life of 64 months.

The purse starts at 100, a rank C entry costs 50, and a bracket pays only on a
win. `meetThisMonth` only ever entered a meet at the creature's own rank, so a
creature that plateaued at C lost, paid, lost, paid, and was broke by about
month 19. `enter_tournament` was inapplicable for the remaining forty-five
months. It learned every one of its non-innate techniques *after its last
fight*, so the whole population fought its whole career throwing only the
innate blow.

Two harness rows were committed failing on that: `no-dominant-technique-class`
at 0 and `technique-access-differentiates-breeds` at 2. Both were correct. The
game did not let a creature reach what they measure.

This is not the techniques change's doing. `finalMoney` had a median of 20 on
`main` back to the commit that landed the ladder. Techniques were simply the
first system whose value depends on the creature still competing late in life,
so they were the first thing to expose it.

## Decision

### 1. A broke creature drops a rank rather than sitting out

`meetThisMonth` falls back to the highest meet below the creature's rank that
it can afford -- but only when it cannot afford the cheapest meet at its own
rank. Winning below your rank pays and does not promote, so a player who can
afford their own rank never goes down for one; the unguarded version is worse
than the bug, because a creature with a meet below it every month farms that
meet forever and never trains.

The guard is on the cheapest fee at the rank rather than on this month's fee:
the question is whether the purse can ever buy an entry at this rank again,
and a creature that can afford next quarter's meet should train for it.

`p50RoundsFought` is now **52**.

### 2. With a working economy the ladder has to be the difficulty

`balanced-reaches-rank-a` went to 1.000 against a range of 0.05 to 0.40. The
purse was the entire brake, and once it was gone the ladder turned out never
to have been the difficulty at all.

Rank A is gated by the B bracket, not the A one: promotion needs a win at your
own rank and `crown-meet` is rank A, so it promotes nobody and scaling it
changes nothing. The lever is `greyfell-invitational` and
`ambervale-invitational`, and the rescale is per rank: E unchanged, D +10%,
C +45%, B +54%, A +52%.

### 3. `bypass` closes the class triangle

A ward stops a share of whatever lands next, so the bigger the blow the more
the brace was worth: without a way through it, the class that hits hardest is
the class a warder most wants to meet, and `strike` was the decided best
stance for nobody. `bypass` is an attack's share of a held ward it drives
through. A strike carries one and a feint does not, so strike answers ward,
ward answers feint, and feint answers strike on tempo and accuracy.

`bypass` 0 is the plain case and leaves `prevented` exactly `power`'s share, so
a content file with no bypass in it resolves exactly as it did.

### 4. A breed's kit points at a stance

Every breed now has one exclusive technique in each class plus the innate blow,
and each breed's three are weighted so a different class is its best: the
loam-strider wards, the ashvane strikes, the mirefox feints. Content
validation rejects a breed with nothing in a class -- selection falls through,
so such a breed fights two of its three stances identically and the liveness
row would be measuring a tie rather than a preference.

Thresholds are cut so the kit lands in the first third of a life rather than
the last. The reference creature used to learn all four of its non-innate
techniques after its last fight; it now knows its whole kit by month 13 of a
62-month life.

### 5. Both technique rows go back to the climb order

ADR 0012 moved them to `roundWins` because a pinned rank read the same climb
order for every stance forever. With the ladder unpinned it is `roundWins`
that goes flat, and for a reason that is structural rather than incidental: a
creature that outgrows its bracket is *promoted into a harder one*, so the
share of rounds it wins is an equilibrium. On the committed content every cell
of the access experiment sits between 0.692 and 0.739 on that measure whatever
its list, and the access row reads 0.125 on rounds won against 0.786 on the
climb.

So both rows read `climbOrder` again, and `roundWins` and `roundsFought` are
still reported beside it. ADR 0012's argument was right about its ladder; this
is a different ladder.

### 6. A drill has to be worth choosing

`shrine-play-differs` asks whether two keywords want to be *trained*
differently, and it collapsed to 0.08 with `stone-haul` the decided best drill
for 77 of 100 keywords. Damage is `might - guardWeight x guard` floored at 1,
so a creature that trains no might deals one point a hit whatever else it has:
`ridge-circuit` and `puzzle-box` could not promote past C at all, and no
affinity band of any width flips a choice between a drill that works and one
that cannot.

`ridge-circuit` and `puzzle-box` now carry 2 of their 14 points in might. Each
keeps its identity -- the 6-point stat is still the drill's own -- and each
build can now hurt something, which is what lets the affinity band decide.
`stone-haul` is the decided best for 45 of 100 keywords, `ridge-circuit` for
36, and the contrarian share is 0.36.

## Consequences

- Every number in all three snapshots moves. Twenty-three of twenty-three
  assertions pass, against twenty-one before.
- `tuning.json` moves for the first time since the ratchet landed: the harder
  ladder cut lifetime training months, which cost coaching its lead over
  combining and cost the chain the perfect-climb share the ceiling clause
  needs. `coach.perPoint`, `coach.perStatCap`, `coach.totalCap` and
  `combine.inheritance` are re-tuned together. Both bounds invariant 7 names
  still hold, and `ratchet-stays-under-the-cap` still reads 0.
- The golden battle log moves, because `bypass` changes what a brace stops and
  the fixture's rammer meets a stone wall. The fifty pinned resolver vectors do
  not: they are fought with a neutral technique whose bypass is 0.
- `train-heavy-climbs-higher` is now carried by the C bracket rather than by
  the A one: train-heavy reaches B and rest-heavy stalls at C. That is a
  stronger reading of the trade-off than the old ladder gave, where both
  reached A and only the speed differed.
- The economy is tight rather than rich. The reference creature's purse ends
  at a median of 160 against a start of 100, where it used to end at 20 and
  had ended at 1440 with the policy fix alone and no ladder behind it.
