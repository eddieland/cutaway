# 0012. A sample of farms spreads across the year

Status: accepted. Date: 2026-09-06. Amends 0009.

## Context

ADR 0009 stopped reading a creature's age off the farm's clock. This is the
same mistake one level up: reading a *generation's* strength off the farm's
calendar phase.

A creature lives about 64 months against a 12-month year, so each successor
arrives about four months later in the year than its parent and arrival phase
cycles with period three. Phase decides which meets a creature meets in its
life, so it is worth a few stat points on its own. That would be noise, except
that every farm in the chained sample opened in month 0. Generation 2 was
therefore a month-8 creature in all 2000 farms and generation 3 a month-0 one:
phase was not noise, it was *perfectly correlated with generation index*.

The chained medians showed it plainly. `always-coach` plateaus, and on the
plateau it read

    517, 724, 736, 717, 729, 736, 717, 730, 736

which is a period-3 cycle of about nineteen points, not a curve. The worst
generation-over-generation drop was -19 against a slack of 10, and
`ratchet-does-not-regress` was committed failing on it. Nothing about the
ratchet had regressed: the curve, the knee, and the climb-order increments
were where they had always been. The calendar was being read as a ratchet
effect.

The climb order was already immune, because ADR 0009 made it measure excess
over the calendar's floor *for that arrival month*. The final stat total was
not, and that is what the row reads.

## Decision

**A sample of farms spreads across the calendar. One farm read on its own does
not.**

`initialState` takes a start month, defaulting to the first. `runFarm` takes
one too, and also defaults to the first, so a farm read by hand -- what
`pnpm sim --generations` prints -- is still a month-0 farm and still agrees
with `runFarm` called plainly. The chained *sampler* passes
`farmStartMonth(seed)`, which is the seed modulo the year, so the 2000 farms
cover every phase in the same proportion.

Each generation's pool is then a phase average, phase cancels out of the
median, and a generation-to-generation difference is the ratchet's alone. It
is a function of the seed rather than a draw, so a farm is still reproducible
from its seed.

The same run now reads

    515, 730, 736, 737, 736, 736, 737, 737, 736

with a worst regression of -2, and the control disposition is flat at 514.

## Consequences

- Every chained number moves once, and the committed snapshot moves with it.
  The shape of what it measures does not: nine of the ten chained assertions
  passed before this and all ten pass after.
- A sampled farm is no longer reproducible by `--generations` alone, because
  the CLI prints the month-0 phase. Reproducing a specific sampled farm means
  passing its start month, which nothing currently exposes. If that becomes a
  debugging problem the flag is small; it is not worth adding before it does.
- This is a harness sampling fix, not a balance change. No threshold moved and
  no `tuning.json` key moved.

## The measure the technique rows are read on

Recorded here because it is the same kind of decision: a row is only as good
as the measure under it.

`climbOrder` is peak rank with a speed tiebreak. It is the right question for
a drill or a cadence, which decide what a creature *becomes*. It is the wrong
question for a stance, which decides how a creature fights the bracket it is
already in. Three quarters of sampled keywords pin their rank at the
calendar's floor, and a pinned step function reads the same number for every
stance forever -- all nine cells of the access experiment read a p50 climb
order of exactly 188.

So the two technique rows are read on `roundWins`, the share of bracket rounds
a life took, which has resolution inside a rank. `climbOrder` is still
reported beside it, and the drill and cadence races still read it.

That did not make the rows pass, and the reason it did not is worth writing
down where the next person will find it: see `roundsFought` in the sweep
snapshot, and the note under **The technique rows** in `README.md`.
