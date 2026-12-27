# Balance targets

Read this file before you change `src/content/data/tuning.json` or a threshold
in `src/harness/targets.ts`. The invariants that it names are in `AGENTS.md`.

Each range becomes a harness assertion on the distribution across policies.
This table is the source of truth for those assertions.
`src/harness/targets.ts` mirrors every asserted threshold. Change the two
together.

Most rows are still TBD. They need mechanics that do not exist yet, or a real
tuning pass. Three of the asserted rows measure the train/rest trade-off. They
read it as Cliff's delta of train-heavy against rest-heavy. 0.33 is the
conventional medium effect size. Peak rank is the primary measure of a build,
and the final stat total is secondary. A stat sum cannot tell whether 700 pace
and 200 might beats the reverse. Rank can.

The seven ratchet rows belong to the chained harness. All ten chained
assertions pass on the committed tuning. `ratchet-does-not-regress` read -19
against a slack of -10 until ADR 0012. Every farm in the sample opened in month
0, so arrival phase correlated perfectly with generation index. The calendar
therefore read as a ratchet effect. Spreading the sample across the year
decorrelates the two, and the row now reads -4. That is the second confound the
chained mode has caught, after the one ADR 0009 fixed. Like that one, it moved
no threshold and no tuning key.

The chained tuning keys did move once, in ADR 0013, and not for the ratchet's
sake. A ladder that is the difficulty costs a life some of its training
months. That cost coaching its lead over combining. It also cost the chain the
perfect-climb share that the climb assertion's ceiling clause needs.
`coach.perPoint`, `coach.perStatCap`, `coach.totalCap`, and
`combine.inheritance` were re-tuned together. Both bounds that invariant 7
names still hold.

The eight shrine rows belong to the keyword sweep. They say whether a keyword
decides a game or a costume. The uniformity row is not tunable. The hash is
frozen (ADR 0010), so a failure there is a bug in `src/sim/hash.ts` and not a
balance finding. The other asserted rows respond to the `shrine.*` bands and
to nothing else. All six pass on the committed tuning.

The four technique rows belong to the techniques change. Two of them are
asserted. The harness reads both on the sweep's stance policies, rather than
on the reference creature. Liveness says that no technique class sweeps
the population. The access row says that no breed's technique list is a
costume on its stat block. The harness reads both on the climb order. ADR
0012 read them on rounds won, because a pinned rank told two stances apart
badly. ADR 0013 unpins the rank, and with the ladder as the difficulty it is
rounds won that goes flat instead. A creature that outgrows its bracket moves
into a harder one and wins the same share of what it meets. The learning
share and the rounds fought are reported.

Both asserted technique rows now pass, and the rounds-fought row explains why.
It used to read **fourteen** bracket rounds over a sixty-four month life. The
creature ran out of money around month 19, and `enter_tournament` was
inapplicable from then on. It learned every technique it knew after its last
fight. It now reads **fifty-two**. ADR 0013 holds the numbers behind that. It
covers the economy fix, the ladder re-tune, the `bypass` field that closes the
class triangle, and the per-breed kits.

The seven character rows belong to the character mode (ADR 0017). They ask
whether there is one right way to treat a creature. The harness reads all of
them on the climb order. Each keyword is raised on its own best drill, which is
chosen on other seeds. The mode takes three keywords for each one of the sweep.
At one hundred, the least common preference between two blanket answers read 0.01
to 0.08 on the seed alone. The first three rows vary only what the player says.
The next three vary only what the player does with a month. The last one holds
each habit at full strength for a whole life. It covers every breed and six
training plans.

The liveness row for technique classes had no margin with the first breeds. It
read 0.10 at seed 1. Then the Thatchback, the Stiltskein, and the Flummoth got
moves that make a ward or a feint their best plan. With twelve breeds the row
reads 0.18 at seeds 1 and 2, 0.19 at seed 7, and 0.22 at seed 23. Look at more than
one seed when a breed changes.

The player with a habit plan reads the creature as well as the training. A
habit that takes a share of guard costs a creature with a lot of guard more.
This player also praises less for haste in the stat that it trains most, and
more for grit. Both weights are measured and not derived. With eight breeds, the
earlier player lost for 0.06 of three hundred keywords and won for 0.25. This
one loses for 0.03 and wins for 0.37.

The access row runs on five times the sweep's seeds. It takes a minimum over
a few breeds, so one noisy cell decides it. ADR 0017 holds the numbers.

The three breed rows belong to the breeds mode. They ask whether each breed is
the best at something, and whether one is the best at most things. The mode
raises the centre of every breed in eight ways. It reads fifteen measures from
that, and each measure is a sentence that a player can say. Examples are "none
climbs higher in a ward stance" and "none gets as much poise". The snapshot
names the leader of each measure. Two breeds that are close share a measure, and
neither leads it.

A lead is 0.5% or more. The leads in a stat, in the weakest stat, and in the
length of a life hold at other seeds. The leads in a climb can change with the
seed when two breeds are close. Read a climb leader as one of the best, and not
as the best.

The ceiling share was 0.9 while the reference creature was slow. The ratchet
row asks for an effect of 0.33 over the generation before. When a share `p` of
that generation is at the floor, ties leave at most `1 - p` for the effect. From
`p` = 0.67 on, no generation can pass. The ceiling is therefore 0.67.

The uniformity sample holds each keyword once. It drew words of one and two
letters many times before, because there are so few of them. A longer list of
breeds makes that visible. The sample then measures those few words and not the
hash.

Rows marked "reported" are read off the committed snapshot and are not gates.
They move with any tuning change. They are here so that a later pass has a
starting point, not because the current value is right.

| Metric | Target range | Status |
| --- | --- | --- |
| Lifespan (months), balanced policy, run 1 | TBD | not asserted |
| Lifespan (months), spread across policies | TBD | not asserted |
| Months to first tournament win, run 1 | 1, every policy | reported, not asserted |
| Run N+1 speedup over run N (Cliff's delta, climb order, coach-then-combine) | >= +0.33 | asserted |
| Peak stat as fraction of cap, run 1 | TBD | not asserted |
| Money at end of run, as multiple of starting money | 0.1 to 10.5, median 1.6 (balanced) | reported, not asserted |
| Fraction of runs ending in bankruptcy, cautious policy | TBD | not asserted |
| Greedy policy lifespan penalty vs. balanced | TBD | not asserted |
| Fraction of balanced runs reaching rank A | 0.05 to 0.40 | asserted |
| Train/rest trade-off effect size, lifetime (Cliff's delta, train-heavy vs. rest-heavy) | <= -0.33 | asserted |
| Train/rest trade-off effect size, peak rank (Cliff's delta, train-heavy vs. rest-heavy), primary | >= +0.33 | asserted |
| Train/rest trade-off effect size, final stat total (Cliff's delta, train-heavy vs. rest-heavy), secondary | >= +0.33 | asserted |
| Ratchet generations (the climb assertion covers generations 0 to G-1) | 6 | asserted |
| Ratchet ceiling share (perfect-climb share at which "improve" becomes "hold": 1 less the effect size) | 0.67 | asserted |
| Ratchet minimum lead (final stat total, median, points) | 25 | asserted |
| Ratchet decay, second half of the chain over the first (final stat total) | <= 0.5 | asserted |
| Ratchet slack (points) | 10 | asserted |
| Ratchet cap-hit fraction, any generation | <= 0.05 | asserted |
| Shrine breed uniformity (chi-square significance, hash and short samples) | 0.01 | asserted |
| Shrine floor rank | C | asserted |
| Shrine floor share (a keyword's balanced runs reaching the floor rank, minimum over keywords and over breed floor corners) | >= 0.5 | asserted |
| Shrine effect size (Cliff's delta for two keywords or two policies to count as different) | 0.33 | asserted |
| Shrine ceiling spread (share of keyword pairs differing on the climb order, balanced) | >= 0.25 | asserted |
| Shrine contrarian share (keywords whose decided best drill is not the modal one) | >= 0.2 | asserted |
| Shrine noise floor (keywords whose own even and odd seed halves differ at the effect size) | 0.03, against a 0.78 pair share | reported, not asserted |
| Technique class liveness (share of sampled keywords whose decided best stance is each class, on the climb order, minimum over classes) | >= 0.10 | asserted |
| Technique access effect size (Cliff's delta on the climb order, same stats under own vs. another breed's access, minimum over breeds of the maximum over the next four breeds) | >= 0.33 | asserted |
| Bracket rounds fought per life (median over sampled keywords, balanced) | 46 | reported, not asserted |
| Technique learning share (share of balanced runs knowing each non-innate technique at death) | 0.99 or more for the three the reference breed can learn, 0.0 for those it cannot | reported, not asserted |
| Shrine cadence preference (decided share, and contrarian share against the modal cadence) | 0.82 decided, 0.12 contrarian | reported, not asserted |
| Character effect size (Cliff's delta on the climb order for two ways to treat a creature to count as different) | 0.33 | asserted |
| Blanket answer liveness (share of keywords for which one of silence, praise, and scolding beats another, minimum over the six ordered pairs) | >= 0.05 | asserted |
| Habit plan against random answers (share of keywords the plan wins) | >= 0.25 | asserted |
| Habit plan against random answers (share of keywords the plan loses) | <= 0.05 | asserted |
| Pastimes in place of half the rests, against balanced (share of keywords they win) | >= 0.10 | asserted |
| Pastimes in place of half the rests, against balanced (median Cliff's delta) | <= +0.33 | asserted |
| Pastimes in place of all training, against balanced (median Cliff's delta) | <= -0.33 | asserted |
| Habit two-sidedness (the smaller of a habit's best and worst effect over breeds and training plans, minimum over habits) | >= 0.33 | asserted |
| Breed lead (margin over the second breed at which a breed leads a measure, share of the second's mean) | 0.005 | asserted |
| Measures that each breed leads, minimum over breeds | >= 1 | asserted |
| Breed sweep (share of all measures that one breed leads, maximum over breeds) | <= 0.4 | asserted |
