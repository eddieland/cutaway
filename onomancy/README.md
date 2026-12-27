# Onomancy

An incremental-style creature-raising sim. You raise one creature at a time on
a farm. You set a monthly regimen of training, rest, and feeding. Stress and
fatigue accumulate and shorten a finite lifespan. You enter tournaments for
money and rank. A creature eventually dies of old age. You then retire it as a
coach, or you combine it into stronger offspring. The next run goes faster.

You can play it at [onomancy.eddie.land](https://onomancy.eddie.land).

Lifespan is the run length. Coaching and combining are the prestige ratchet.
The farm keeps its purse, its clock, and its coaches. Only the creature is
replaced.

Creatures originate at a shrine, when you enter a keyword. The keyword hashes
deterministically to a breed and to starting characteristics. Each creature
gets its own base stats, its own training affinities, and its own lifespan.
The shrine is a pure hash rather than a language model call. It is therefore
free, offline, and replayable. The same word always names the same creature.
The hash is frozen and versioned
([ADR 0010](docs/decisions/0010-the-shrine-hash-is-frozen.md)). The bands it
maps through are tuning. No keyword is special. There is no lookup table, no
reserved word, and no curated result.

## Architecture in brief

The settled decisions live as ADRs in [`docs/decisions/`](docs/decisions/).
The short version:

1. **Deterministic headless sim core.** Pure, tick-based, and driven by a
   seeded PRNG (pure-rand). No wall clock, no `Math.random`, integer math.
   Time is an input.
2. **Everything is an action.** The game is `reduce(state, action)`. A replay
   is `(seed, keyword, Action[]) -> State`. It must be bit-identical.
3. **Content is data.** Breeds, techniques, and tournaments are JSON that zod
   validates. Every balance constant lives in one `tuning.json`.
4. **The balance harness is the real test suite.** It runs Monte Carlo over
   thousands of lifecycles. It asserts on distributions.
5. **The agent cannot see or feel the game.** Every balance judgment is a
   number in a committed JSON snapshot. It appears as a diff.
6. **Single package.** Module boundaries are directories under `src/`.
   dependency-cruiser enforces them. No workspaces.

Layering runs top to bottom. A lower layer never imports a higher one:

```
src/cli    ->  src/harness  ->  src/policies  ->  src/sim  ->  src/content
           \->  src/portal   ->  src/sim
src/ranch  ->  src/portal   ->  src/sim
```

`src/portal` is the layer both clients go through. It holds seven things:

- the session, which is the action log
- the save
- the link that sends a farm to a friend
- the canonical keyword
- every move, with the sim's reason for refusing it
- the views a screen needs
- a text renderer that prints all of them

The portal arranges facts the sim derives. It derives none of its own
([ADR 0014](docs/decisions/0014-the-client-is-a-portal.md)).

Each directory holds a README that describes its contract.

## Running it

Onomancy requires Node 22 and pnpm. `corepack enable` selects the pinned
version.

```sh
pnpm install

pnpm sim --seed 42 --policy balanced --until-death   # one lifecycle, headless
pnpm sim --seed 42 --keyword "morning tide" \
         --policy balanced --until-death             # another creature, same dice
pnpm sim --seed 42 --policy train-heavy --years 6    # capped at six years
pnpm sim --seed 42 --generations 3 \
         --disposition coach-then-combine            # three creatures, one farm
pnpm sim --play --seed 42                            # play it by hand, on stdin
pnpm harness                                         # Monte Carlo, writes snapshots/
pnpm harness --mode single                           # one creature per run only
pnpm harness --mode sweep                            # a hundred keywords, no other writes

pnpm dev           # the ranch, in a browser
pnpm build         # vite, writes dist/

pnpm typecheck
pnpm lint          # oxlint, type-aware, includes the src/sim purity rules
pnpm lint:fix      # oxlint, applies the safe fixes
pnpm boundaries    # dependency-cruiser
pnpm test          # vitest + fast-check
pnpm fmt           # removes unused imports, then oxfmt writes
pnpm fmt:check     # oxfmt, the gate
pnpm coverage      # vitest + v8, report only, never a gate
pnpm check         # every gate above plus spec validation
```

`pnpm sim` prints an `origin:` line first. That line names the keyword, the
shrine version that read it, and the breed. It then names the base stats, the
affinities, the starting lifespan, and the innate techniques.

One line per month follows. A month line names the regimen, and it reads
`compete:<stance>` on a month in the ring. It then names the tournament
result, the food, the six stats, and the meters. It closes with the lifespan,
the rank, the money, and whatever that month's training taught.

A summary closes the run. It names the lifetime, the peak rank, and the month
each rank was first held. It then names the final purse, the final stat total,
and the techniques the creature died knowing.

With `--generations` the command drives a whole farm. A `succession:` line
marks each retirement. Every creature gets its own summary, with ages measured
from its own arrival. A per-generation table closes the run.

The text output prints **no battle log**. The CLI is not a renderer, and a
beat name never reaches it. `--json` carries a log instead. It sits in a
`battles` array on each competing month's record. The sim derives that log
from the state the meet was entered from. It stores the log nowhere
(ADR 0011).

`pnpm sim --play` is the other mode, and the other shape. It reads one command
per line on stdin. The grammar covers `train stone h`, `feed field`,
`play pond`, `praise`, `enter paddock`, `next`, `undo`, `moves`, `lineage`,
`save`, and `quit`. After each
command it prints the portal's whole text render. That render holds every fact
of every view, one per line. It then lists every move with the sim's verdict.
When the sim refuses a move, the render prints its reason. Ids match by
unambiguous prefix. Play mode is deterministic under a scripted stdin, so a
script and its output make a committed golden. It is also the surface an agent
reads. See [`src/cli/README.md`](src/cli/README.md) for the grammar.

`pnpm harness` runs all five modes, at the same time:

- 5000 lifecycles per raising policy, into `snapshots/raising-loop.json`
- 2000 nine-generation farms per disposition, into
  `snapshots/generations/chained-runs.json`
- 100 sampled keywords under ten policies, plus the access experiment, into
  `snapshots/shrine/keyword-sweep.json`
- 300 keywords under eight players, plus a grid of habits, into
  `snapshots/character/character.json`
- the centre of every breed raised in eight ways, into
  `snapshots/breeds/breeds.json`

The harness exits non-zero if a design assertion fails in any of them. None
currently do. The whole run takes about two minutes. The first two modes
run on a fixed reference keyword, and they say so in their headers.
`--keyword <s>` runs another creature. Like `--policy <name>`, it prints its
summaries and writes nothing.

## Current status

The raising loop, the tournament ladder, the generational ratchet, the shrine,
and techniques are all in. That means:

- one farm and eight actions: `train`, `rest`, `play`, `respond`, `feed`,
  `enter_tournament`, `succeed`, `advance_month`
- a creature with a temper, tastes, spirits, a bond, and habits. It does
  something about two months in three, and praise or a scolding shapes it
- six pastimes, three of which open at a later generation of the farm
- training, fatigue, and aging systems
- a technique-driven battle resolver with an emitted battle log
- a fixed calendar of ranked meets, with entry fees and prizes
- money, and a five-step rank ladder from E to A
- a coach roster and offspring inheritance
- a frozen keyword hash that seats every creature in the game
- three scripted raising policies and four dispositions
- the balance harness in five modes, and the headless CLI

There is no targeting. The game is playable by hand in two places.
The ranch (`src/ranch`) shows a creature, its ranch, and its battles in 3D.
`pnpm sim --play` reads commands from stdin. It prints the portal's text
render of the whole state after each one.
Vercel serves the ranch at `onomancy.eddie.land`, and `ono.eddie.land` redirects there.
`/ranch.html` forwards to the front page, so that older links to a creature work
([ADR 0021](docs/decisions/0021-the-ranch-is-the-front-page.md)).

**The React client waits for the owner.** The ranch is the web client now
([ADR 0021](docs/decisions/0021-the-ranch-is-the-front-page.md)). The portal half of
roadmap item 9 is done and stands on its own. The client half needs the feel
section of `docs/design.md`. That section must name four things:

- a palette of four to six values
- two typefaces with roles
- a layout concept
- the one memorable element

The Feel section now names all four. An agent cannot see a screen
([ADR 0005](docs/decisions/0005-agent-cannot-see-the-game.md)), so the owner
chose the direction from three rendered directions. An agent then wrote the
brief at [`docs/brief/web-client.md`](docs/brief/web-client.md) and the Feel
section, at the owner's request. The React tasks are open.

**All thirty-two assertions pass on the committed tuning.** Five belong to
single mode, ten to chained mode, and eight to the sweep. Seven belong to the
character mode, and two to the breeds mode. The files in `snapshots/` hold the
current numbers. The table shows an earlier run, when the game had three breeds.
The two uniformity thresholds rise with the number of breeds. The table omits
`money-stays-bounded` and the two breeds rows.

| Assertion | Observed | Threshold |
| --- | --- | --- |
| `train-heavy-lives-shorter` | -1.000 | <= -0.33 |
| `train-heavy-climbs-higher` | 0.873 | >= 0.33 |
| `train-heavy-ends-stronger` | 1.000 | >= 0.33 |
| `balanced-reaches-rank-a` | 0.098 | 0.05 to 0.40 |
| `shrine-breeds-are-uniform-hash` | 0.788 | <= 9.210 |
| `shrine-breeds-are-uniform-short` | 3.239 | <= 9.210 |
| `shrine-no-dead-keywords` | 1.000 | >= 0.5 |
| `shrine-no-dead-corners` | 1.000 | >= 0.5 |
| `shrine-ceilings-differ` | 0.807 | >= 0.25 |
| `shrine-play-differs` | 0.300 | >= 0.2 |
| `no-dominant-technique-class` | 0.100 | >= 0.10 |
| `technique-access-differentiates-breeds` | 0.407 | >= 0.33 |
| `no-answer-is-always-right` | 0.070 | >= 0.05 |
| `a-habit-plan-beats-random-answers` | 0.340 | >= 0.25 |
| `a-habit-plan-seldom-costs` | 0.000 | <= 0.05 |
| `pastimes-are-worth-using` | 0.270 | >= 0.10 |
| `pastimes-do-not-pull-away` | 0.015 | <= 0.33 |
| `pastimes-do-not-replace-training` | -1.000 | <= -0.33 |
| `every-habit-has-two-sides` | 0.338 | >= 0.33 |

The ten chained rows are in
[`snapshots/generations/chained-runs.json`](snapshots/generations/chained-runs.json).
[`snapshots/README.md`](snapshots/README.md) explains how to read them.

Rank, and not the stat sum, is the harness's primary measure of a build. The
single-lifecycle mode asserts five things. Train-heavy lives shorter than
rest-heavy. It climbs higher, and it ends stronger. All three hold at Cliff's
delta 0.33. Between 5% and 40% of `balanced` runs reach rank A. No run's purse
outruns the curve that invariant 4 names.

Every battle, tournament, and money constant here is still a starting guess.
The snapshot says as much. Two things in it are findings rather than design.
First, `balanced` still outlives and outgrows the other policies. Second, the
rank E and D brackets are soft. Every policy reaches rank C by month 2, so the
ladder only constrains a creature from rank C upward. Both findings wait on a
real tuning pass.

## What the harness has found

The sections below record findings in the order they landed. Each section
names the numbers as they read at the time. The files in `snapshots/` hold the
current numbers.

### No answer is right for every creature

The creature does something about two months in three. The player praises it,
scolds it, or says nothing. The character mode raises three hundred keywords under
each answer. The median difference between any two of them is under 0.07. Each
one still beats each other one for at least 7% of keywords.

A player who praises what serves a training plan, and scolds what works
against it, beats random answers for 34% of keywords. The plan loses to random
answers for none of them.

### The shrine is not decorative

All six sweep assertions passed on the committed bands. They passed on the
first run, and with no tuning pass. Two of them were the real questions.

**Ceilings differ.** Sampled keyword pairs separate on the climb order at
Cliff's delta 0.33. The row read 0.789 at the time.
The noise floor is 0.060. That floor is the same statistic computed within
each keyword, its even seeds against its odd ones.

**Play differs.** Most sampled keywords have a decided best drill. Some of
them prefer a drill that is not the population's modal one. The row read 0.290
at the time. Undecided keywords count against that
share and never for it, so noise cannot inflate it.

The regression proof is worth naming separately. Set every `shrine.*.spread`
to 0, and the shrine collapses to the breed exactly. A keyword that reads to
the first breed then reproduces the pre-shrine `snapshots/raising-loop.json`
summary. It does so for every policy, number for number. The shrine changed
nothing about the raising game itself. It changed who plays it.

Two things moved that are worth knowing. The reference keyword's creature is
not the old default breed. It was a loam-strider, read 8 months short of its
breed's lifespan, while there were three breeds. Both existing snapshots therefore regenerated once. Every
existing assertion still passed on it. No threshold and no tuning key moved.
`balanced-reaches-rank-a` fell from 0.17 to 0.097, against a range of 0.05 to
0.40.

The cadence axis is reported and not asserted, and it split evenly. 37
keywords preferred `balanced`, and 37 preferred `train-heavy`. The
single-lifecycle snapshot on one creature says `balanced` outlives and
outgrows the rest. Which cadence suits you is a keyword-level question.
Nothing before the sweep could ask it.

### What the chained harness found, and what it cost to fix

The first chained run failed three of its ten assertions. None of them failed
because the prestige ratchet does not work.

| Assertion | Observed | Threshold |
| --- | --- | --- |
| `control-is-flat` | 17 | 10 |
| `ratchet-climbs` | -835 | 0 |
| `ratchet-does-not-regress` | -56 | -10 |

One root cause appeared in three places. **A farm's month counter never
resets.** Once the farm outlived the creature, `state.month` stopped being any
creature's age. Three quantities still read it as though it were.

- The reference raising policy counted the training months already spent *on
  the farm*. Generation 1 therefore opened its life on the fourth drill rather
  than the first. It grew a different early stat profile. It won different
  early meets. That is the 17-point control drift.
- The climb order scored the raw age at which a peak rank was held. The
  calendar's floor depends on the arrival month. A creature that climbs higher
  competes more and pays for it in fatigue. It dies at 69 months instead of
  72, and it hands its successor an out-of-phase arrival. The successor was
  then scored against a floor that had moved. That is the -835.
- The purse persisted across successions, and `money.initial` is small next to
  the entry fees.
  A creature that spent its winnings left its successor unable to pay the D or
  C meet. The successor then stalled a rank below, through no decision of the
  player's. Rank A reach under the control climbed on this alone. It went from
  134 runs in 800 at generation 0 to 335 at generation 4. That is a hidden
  ratchet and a poverty trap at once.

[ADR 0009](docs/decisions/0009-the-farm-remembers-an-arrival.md) fixes all
three. It gives the farm an `arrival` month and phases the cadence off it. It
measures the climb against each creature's own floor. It resets the purse at
every succession. All ten assertions then passed. No threshold moved, and no
tuning key moved.

Two things are worth knowing about the result. `snapshots/raising-loop.json`
stayed **byte-identical** across the whole ratchet feature. The farm's first
creature arrives in month 0, so every rebased quantity reads as it always did.
The coach term is zero with an empty roster. The control disposition caught
all of this on its first run. It keeps nothing, and it exists only to prove
that the generation index alone moves nothing. It was worth building.

The snapshot left one question open. By generation 2, every creature under
`coach-then-combine` sits at the calendar's floor. Rank therefore stops
carrying information, and the ladder wants to be taller. The perfect-climb
share in the snapshot makes that legible.

### What techniques cost, and what they did not buy

Techniques are the first feature where *how you raised it* decides *how it
fights*. Two assertions failed on the content that shipped with the feature.
The snapshots were committed with `passed: false` as they were.

| Assertion | Observed | Threshold |
| --- | --- | --- |
| `no-dominant-technique-class` | 0 | >= 100 |
| `technique-access-differentiates-breeds` | 2 | >= 330 |

**The regression proof came first, and it holds.** Reduce `techniques.json` to
the innate blow alone. List only that blow on every opponent. Every
pre-existing block of all three snapshots then matches the file committed
before the change, number for number. The fifty pinned resolver vectors replay
bit for bit. The plain resolver is exactly the case `power = scale,
accuracy = 0, tempo = scale`. It is not an approximation of it. A creature
that learned nothing plays the game it played before.

**The first run on the shipped guesses failed five rows.** The diagnosis was
one mistake made eight times. Every ward and feint that shipped was worth less
than the action it cost. A ward that spends 0.8 of an action to prevent half a
hit is worth 0.4 of an attack. A feint at `power` 700 for `tempo` 700 is worth
what the innate blow is worth. It adds only its accuracy. So no class but
`strike` was ever worth fighting in. Worse, every opponent that adopted a
style got *weaker* than it had been. The C bracket in particular went soft
enough that `rest-heavy` started clearing it. That collapsed
`train-heavy-climbs-higher` from 0.992 to 0.191.

The change allowed one tuning pass, on the new keys only. That pass set each
technique's `power`-to-`tempo` ratio deliberately. It also softened the two
hardest styles in the rank B bracket, once the rank A reach overshot to 0.001.
Four rows came back: `train-heavy-climbs-higher` to 0.777, `control-is-flat`
to 5, `balanced-reaches-rank-a` to 0.098, and `shrine-play-differs` to 0.230.
No threshold and no pre-existing tuning key moved. `tuning.json` stayed
untouched.

**The two new rows read 0, and the ladder was not the reason.** The first
telling of this section blamed the climb order for saturating. That was the
symptom. The cause sits in the sweep snapshot, in a field the change added so
it could not be missed again. `p50RoundsFought` read **14**, over a life of 64
months.

Walk one creature and it is obvious. It enters a meet in months 1, 2, 3, 7, 11
and 15. It loses at rank C. Its purse starts at 100, against a 50 entry fee it
pays win or lose. The purse is empty by month 19. `enter_tournament` is
inapplicable from then on. The creature spends its remaining 45 months
training for meets it can never enter. Its `p50TechniquesKnown` at death was
5. It learned all four of the non-innate ones *after its last fight*. Every
creature in the population fought its entire career knowing one technique: the
innate blow.

So techniques were not a costume on a saturated ladder. They were unreachable.
No stance can differ from another when the only technique thrown is
`plain-blow`. No breed's access can matter when nothing it grants is ever
used. The two rows read 0 because they measured a system the creature never
reached. They were right to.

The trap was not in the sim. It was in `meetThisMonth`, which only ever entered
a meet at the creature's own rank. A creature that plateaued therefore lost,
paid, and never earned again. A player stuck at C drops to a D meet, wins it
easily, and buys another try at C. Letting the policy do that was tried at the
time. The creature then competes all its life. It reaches rank A around month
36, and it fights its late career with a full list. It also breaks three other
rows. With a working economy, the tournament ladder was never the difficulty.
The purse was, and `balanced-reaches-rank-a` goes to 1.000. Restoring the
design's claims from there means a full re-tune of the ladder. That re-tune
runs against the creature's own growth curve. It moves the rank A range and the
train/rest trade-off together. It was a balance project of its own. It landed
as its own, and the next section describes it.

Two pieces of the groundwork did land with techniques. The rows cannot be read
without them. `roundWins` is the share of bracket rounds a life took. The two
technique rows were read on it at the time. The climb order is peak rank with
a speed tiebreak. Once a rank pins, it therefore reads the same number for
every stance forever. 75 of 100 keywords pinned at the calendar's floor, and
all nine cells of the access experiment read exactly 188. `roundsFought` is
reported beside it, and it is the number that gave the finding away. Both rows
read the climb order again now that the ladder unpins the rank. The section
below explains why.

#### The ratchet row is fixed, and the calendar was the cause

`ratchet-does-not-regress` read -19 against a slack of 10. Nothing about the
ratchet had regressed. A creature lives about 64 months against a 12-month
year. Each successor therefore arrives about four months later in the year
than its parent. Arrival phase cycles with period three. Phase decides which
meets a creature meets, so it is worth a few points. Every farm in the sample
opened in month 0, so phase was not noise. It correlated *perfectly with
generation index*. Generation 2 was a month-8 creature in all 2000 farms, and
generation 3 a month-0 one.

On the plateau it showed as a cycle rather than a curve. `always-coach` read

    517, 724, 736, 717, 729, 736, 717, 730, 736

and the worst step in it, -19, is what the row reported.

Spreading the sample across the calendar decorrelates the two. Each
generation's pool now covers every phase in the same proportion. Phase
therefore cancels out of the median. A generation-to-generation difference is
then the ratchet's alone. The same run now reads

    515, 730, 736, 737, 736, 736, 737, 737, 736

with a worst regression of -2, the control flat at 514, and all ten chained
rows passing. One farm read by hand is still a month-0 farm, so
`pnpm sim --generations` still agrees with `runFarm`. No threshold and no
`tuning.json` key moved. ADR 0012 holds the reasoning.

One measurement is worth recording. The whole harness took about 21 seconds at
the defaults after this change, against 14 before it. The sweep grew from 3 to
7.5 seconds, because of three more policies and the access experiment. Chained
grew from 9 to 13, because battles run longer once wards and cheap tempo are
in play. `--keywords` is the knob the design named, but it only touches the
sweep. Lowering it would cost sample quality for about two seconds, and it
would still not reach 18. The measurement is reported instead.

### An economy the creature can stay in, and a ladder that is the difficulty

`p50RoundsFought` read **14** against a 64-month life. It reads **52** now,
and all twenty-three assertions pass. Five things moved, and they had to move
together. [ADR 0013](docs/decisions/0013-the-ladder-is-the-difficulty.md)
holds the reasoning. This is what it bought.

| Assertion | Before | After | Threshold |
| --- | --- | --- | --- |
| `no-dominant-technique-class` | 0.000 | 0.120 | >= 0.10 |
| `technique-access-differentiates-breeds` | 0.002 | 0.786 | >= 0.33 |
| `balanced-reaches-rank-a` | 0.098 | 0.238 | 0.05 to 0.40 |
| `train-heavy-climbs-higher` | 0.777 | 0.874 | >= 0.33 |
| `shrine-play-differs` | 0.230 | 0.360 | >= 0.2 |
| `shrine-ceilings-differ` | 0.480 | 0.661 | >= 0.25 |

**The policy stops trapping the creature.** `meetThisMonth` now takes the
highest meet below the creature's rank that it can afford. It does so only
when it cannot afford the cheapest meet at its own rank. That guard is the
whole rule. Without the guard, a creature with a meet below it every month
farms that meet forever and never trains. That trades one broken extreme for
the other.

**The ladder becomes the difficulty.** With a working purse,
`balanced-reaches-rank-a` went to 1.000. The economy had been the entire
brake. Rank A is gated by the B bracket, and not by the A one. Promotion needs
a win at your own rank, and `crown-meet` is rank A, so it promotes nobody. The
rescale is therefore per rank, and the B bracket is where it counts: E
unchanged, D +10%, C +45%, B +54%, A +52%. The C bracket now carries the
trade-off, where the A bracket used to. Train-heavy reaches B, and rest-heavy
stalls at C. `train-heavy-climbs-higher` now reads 0.874. It read 0.777 when
both policies reached A and only the speed separated them.

**`bypass` closes the class triangle.** A ward stops a share of whatever lands
next. The bigger the blow, the more the brace was worth. Without a way through
a ward, the class that hits hardest is the class a warder most wants to meet.
`strike` was the decided best stance for nobody. `bypass` is an attack's share
of a held ward that it drives through. A strike carries one, and a feint does
not. `bypass` 0 is exactly the plain case. The innate-only bound therefore
still holds, and the fifty pinned resolver vectors still replay bit for bit.

**A breed's kit points at a stance.** Each breed now holds one exclusive
technique in each class, beside the innate blow. The weights make a different
class the best one for each breed. With three breeds, the loam-strider warded,
the cinderstrut struck, and the mirefox feinted. `snapshots/breeds/breeds.json` says
who leads each class now. Content validation rejects a breed with
nothing in a class. Selection falls through, so such a breed would fight two
of its three stances identically. The liveness row would then read a tie as a
preference. The learning thresholds are cut too. The reference creature used
to learn all four of its techniques after its last fight. It now knows its
whole kit by month 13.

**A drill has to be worth choosing.** `shrine-play-differs` collapsed to 0.08.
`stone-haul` was the decided best drill for 77 of 100 keywords. Damage is
`might - guardWeight x guard`, floored at 1. A creature that trains no might
therefore deals one point a hit, whatever else it has. `ridge-circuit` and
`puzzle-box` could not promote past C at all. No affinity band of any width
flips a choice between a drill that works and one that cannot. Both drills now
carry 2 of their 14 points in might. They keep their identity in the 6-point
stat. The race now reads 45 keywords for `stone-haul` against 36 for
`ridge-circuit`.

Two things are worth knowing about the cost. `tuning.json` moved for the first
time since the ratchet landed, and not for the ratchet's sake. A ladder that
is the difficulty costs a life some of its training months. That cost coaching
its lead over combining. It also cost the chain the perfect-climb share that
the climb assertion's ceiling clause needs. `coach.perPoint`,
`coach.perStatCap`, `coach.totalCap`, and `combine.inheritance` are re-tuned
together. Both bounds that invariant 7 names still hold, and
`ratchet-stays-under-the-cap` still reads 0.

The economy is now tight rather than rich. The reference creature's purse ends
at a median of 160, against a start of 100. It ended at 20 before. It ended at
1440 with the policy fix alone and no ladder behind it.

The ratchet section left one question open. By generation 2, every creature
under `coach-then-combine` sits at the calendar's floor, so rank stops carrying
information. That question is still open. The climb assertion's ceiling clause
now handles it. It is no longer a reason to build a taller ladder.

## Roadmap

1. ~~Sim core, deterministic replay, and a seeded RNG. No UI.~~ Done for the
   raising loop, the tournament ladder, and the prestige ratchet.
2. ~~Content schema and validator.~~ Done for breeds, drills, foods,
   tournaments, techniques, and tuning.
3. ~~Balance harness with three player policies and distribution assertions,
   wired into CI before there is a playable game.~~ Done.
4. ~~Battles, tournaments, money, and rank.~~ Done. It covers a
   technique-driven battle resolver, a twelve-meet calendar, entry fees and
   prizes, and the E-to-A ladder. Targeting is not in it.
5. ~~The prestige ratchet: coaching, combining, and a farm that outlives its
   creature.~~ Done and measured. All ten chained assertions pass.
6. ~~The shrine: a frozen keyword hash, bounded bands, and a sweep.~~ Done and
   measured. All six sweep assertions pass. The ceiling and play rows say the
   shrine is not decorative.
7. ~~Techniques: content, learning, stances, wards, and the emitted battle
   log.~~ Built and measured. The two technique rows it left failing belong to
   item 8.
8. ~~An economy the creature can stay in, and a ladder that is the
   difficulty.~~ Done and measured. It covers the rank-drop fallback and the
   ladder re-tune. It also covers the `bypass` field, per-breed technique
   kits, drills worth choosing, and a re-tuned ratchet. All twenty-three
   assertions passed. The median life now fights fifty-two rounds instead of
   fourteen.
9. Ugly text and web UI over the CLI API. **Half done.** The portal half is
   in. It covers `src/portal` (the session, the save, the frozen canonical
   keyword, the move enumeration, the views, and the text renderer). It also
   covers seven curated scenes with a committed text golden each, and
   `pnpm sim --play`. That is a playable game, on stdin, that an agent can
   read. The React half waits for the owner (ADR 0021). See "Current status" above.
10. ~~A creature with a character that the player shapes.~~ Built and measured
    as a proposal. ADR 0017 is not accepted yet.
11. Content scale-up.

## Working on it

- [`AGENTS.md`](AGENTS.md) is the constraint sheet for agents and humans
  alike. Read it first. It holds the invariants, the boundary rules, and the
  documentation style.
- [`docs/balance.md`](docs/balance.md) holds the balance targets.
- [`docs/design.md`](docs/design.md) is the vision doc. An agent edits it only
  when the owner asks.
- Feature-shaped work goes through OpenSpec (`/opsx:propose`). See
  `openspec/`. Balance changes do not go through OpenSpec. They are a
  `tuning.json` diff plus a snapshot diff.
- OpenSpec is a dev dependency, and `pnpm specs` validates the tree. The
  `/opsx:*` slash commands call a bare `openspec` binary. Install it globally
  once: `npm install -g @fission-ai/openspec`. Regenerate the generated files
  under `.claude/` with `openspec update`, never by hand.

### Writing prose here

Every piece of prose in this repo follows the documentation style in
[`AGENTS.md`](AGENTS.md). It covers documentation, docstrings, OpenSpec
artifacts, commit messages, PR titles and bodies, and review comments. In
short: one idea per sentence, under 20 words, active voice, present tense, and
no dash between clauses. Fix prose that breaks a rule when you edit the file
that holds it.

Two kinds of file are exempt, because they record a moment. An ADR keeps the
wording it was accepted with. A dated research note under `docs/research/`
keeps the wording of its date.

## IP note

Onomancy is a spiritual successor to a particular Game Boy Advance monster
raising game. It borrows the loop, not the property. The game holds no name,
asset, breed, or copyrighted term from that game or its publisher. No one may
add one. All content is original. A research note,
[`docs/research/raising-and-daily-games.md`](docs/research/raising-and-daily-games.md),
names the games that it discusses, with its sources.

## License

Onomancy has the [MIT License](LICENSE). The bundled fonts keep their own
license, the SIL Open Font License 1.1. Its text is beside the fonts in
[`src/ranch/fonts/`](src/ranch/fonts/): one file for Atkinson Hyperlegible Next,
and one for Caprasimo.
