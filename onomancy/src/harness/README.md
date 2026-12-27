# src/harness

The Monte Carlo balance harness. This is the real test suite (ADR 0004).

It has five modes, and all of them run by default
(`--mode single | chained | sweep | character | breeds | all`).

- **single** runs `--runs` lifecycles per raising policy (default 5000) over
  the same seed set. It writes `snapshots/raising-loop.json`. One creature per
  run, which is the whole game before the prestige ratchet.
- **chained** runs `--chain-runs` farms per disposition (default 2000). Each
  farm raises `--generations` creatures (default 9) in a line under
  `balanced`. It writes `snapshots/generations/chained-runs.json`. This is the
  mode that can say whether run N+1 is better than run N.
- **sweep** runs `--keywords` sampled keywords (default 100) under ten
  policies, over `--keyword-runs` paired seeds (default 40). It runs the
  access experiment on the same seeds. It hashes `--hash-samples` more
  keywords for the uniformity test alone (default 100000). It writes
  `snapshots/shrine/keyword-sweep.json`. This mode answers three questions.
  Does a keyword decide a game or a costume? Does any technique class sweep?
  Is a breed's technique list a costume on its stat block?

  The ten policies are three cadences, four focus policies, and three stance
  policies, in that order. There is one focus policy per drill, and one stance
  policy per technique class. The focus policies ask
  which drill a creature wants. The stance policies ask which class it wants
  to fight in. `stance:strike` is `balanced` action for action, because
  `strike` is the stance the reference cadences already enter in.

- **character** runs three times as many sampled keywords under eight players, and each
  habit under six cells for each breed (`--habit-runs`, default 100). It writes
  `snapshots/character/character.json`. This mode asks whether there is one
  right way to treat a creature.

  Five players raise each keyword on its own best drill, and differ only in
  what they say to a moment. They say nothing, praise, scold, answer at random,
  or follow a plan. The mode chooses the best drill on seeds that the
  comparison does not use. Three more players are `balanced`, `playful`, and
  `idler`. The habit grid holds one habit at full strength for a whole life. It
  covers the centre of every breed under six training plans.

- **breeds** raises the centre of every breed in eight ways, over
  `--breed-runs` seeds (default 100). It writes `snapshots/breeds/breeds.json`.
  This mode asks whether each breed is the best at something, and whether one is
  the best at most things.

All five modes collect the distributions the sim can currently produce. They
assert on those distributions. They write committed JSON snapshots to
`snapshots/`, which are diffed on every change. The exit code is the verdict
across all five files.

Single and chained mode run on the **reference keyword**. The shrine is the
only door, so a fixture is a keyword rather than a breed id. `--keyword <s>`
runs another one. Like `--policy <name>`, it prints its summaries and writes
nothing. A committed snapshot is always the reference creature's (design D8).

The agent cannot see or feel the game (ADR 0005). Every balance judgment has
to be a number in that snapshot.

| File | Responsibility |
| --- | --- |
| `run.ts` | One lifecycle to `{ lifetimeMonths, peakRank, promotionMonth, finalMoney, finalStatTotal, techniquesKnown }`, from a keyword or from a state the caller already has. |
| `reference.ts` | `REFERENCE_KEYWORD`. The one fixture single mode, chained mode, and the CLI share. Fixed blind, and not to be changed on account of what it reads to. |
| `sweep.ts` | The three keyword samples, the per-keyword runs, the breed corners and centres, the access experiment, and every statistic the sweep snapshot carries. |
| `character.ts` | The answer and pastime matchups, the habit grid, and the snapshot of both. |
| `breeds.ts` | The measures of the breeds mode, and who leads each one. |
| `generations.ts` | One farm, several creatures. Per-creature records dated from each arrival, the climb order, and the calendar's floor on the climb. |
| `stats.ts` | Nearest-rank percentile summaries and Cliff's delta. Integers only. |
| `targets.ts` | Assertion thresholds, mirrored from the balance targets table in `docs/balance.md`. |
| `assertions.ts` | The design assertions themselves. |
| `index.ts` | Argument parsing, the seeded loop, the snapshot writer, and the exit code. |

Run it with `pnpm harness`. It exits non-zero when an assertion fails. It
writes the snapshot either way, because a failing balance point is still a
balance point.

Ages in chained mode are per creature, measured from that creature's own
arrival. The farm's month counter never resets. A generation-3 creature
promoted in farm month 220 has not taken 220 months to do it.

The **climb order** folds peak rank and that age into one integer,
`rank * (L + 1) - age`. `L` is the longest lifespan any *reading* can have,
which is the longest breed's lifespan widened by `shrine.lifespan.spread`.
Cliff's delta therefore applies to "higher rank, sooner" unchanged.

The **perfect-climb age** is read off the calendar alone. Take a creature that
arrives in a given farm month. Assume it wins the first meet at its own rank
every month. The perfect-climb age is the age at which it would hold rank `A`.
Once a generation sits at that floor, its climb order cannot improve. That is
why the climb assertion has a ceiling clause.

Each mode is single-threaded. `--mode all` starts one process for each mode, all
at the same time. It prints what each one says when it is done. The whole run
takes about two minutes on four cores. More breeds make the sweep and the character
mode longer. `--chain-runs` and `--keywords` are the knobs.

The sweep's **corners** and **centres** are one exception. They are the one
place the harness assembles a state rather than asking the sim for one. A
corner is the pointwise weakest or strongest creature a breed's bands allow. A
centre is the breed itself, which is the reading every band cancels to. Neither
one is a creature any keyword reads to. The sim deliberately offers no entry
point that would seat one. Such an entry point would let any client seat any
creature. It would make the shrine a suggestion. A state is plain data, so
`sweep.ts` builds the farm itself and `runLifecycleFrom` drives it.

The **access experiment** is what those centres are for. For each breed `b`,
and each of the four breeds after it in content order as `a`, it seats `b`'s centre reading with its `breed` field
replaced by `a`. The creature therefore has `b`'s stats, affinities, and
lifespan, and `a`'s innate list and learning access. It runs the cell under
the three stance policies, on the same paired seeds as everything else. Each
cell is scored under its own decided best stance. When a cell decides none, it
is scored under the first in the tie-broken order. Each breed's row is the
largest absolute Cliff's delta any other access produced against its own. The
cell under its own access is the control its row is read against.

The claim is that no breed's technique list is a costume. Hold a breed's stats
still, hand it another breed's list, and how far it climbs has to change.
A cell gets five seeds for each one a keyword gets. Twelve breeds,
five lists, three stances, and two hundred seeds are 36 000 lifecycles. The
row is a minimum over a few breeds, so it has no population to average over. At forty
seeds it read the harness seed more than the content (ADR 0017).

Both technique rows are read on the **climb order**, as the drill and cadence
races are. ADR 0012 read them on `roundWins`, the share of bracket rounds a
life took. A rank pinned at the calendar's floor reads the same climb order
for every stance. ADR 0013 unpins the rank. With the ladder as the difficulty,
it is `roundWins` that goes flat instead. A creature that outgrows its bracket
moves into a harder one. It wins the same share of what it meets. Every
cell of the access experiment therefore reads within five hundredths of every
other on it. Both measures are still reported, and `roundsFought` sits beside
them. That is the field that found the trap.
