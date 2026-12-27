# src/sim

The pure, deterministic, tick-based simulation core. The whole game is
`reduce(state, action) -> state`.

oxlint and dependency-cruiser enforce the rules below. `AGENTS.md` restates
them.

- `src/sim` imports only from `src/sim`, `src/content`, and `pure-rand`.
  pure-rand 8 has no root export. Import subpaths instead, such as
  `pure-rand/generator/xoroshiro128plus` and
  `pure-rand/distribution/uniformInt`.
- No I/O, no `Date`, no `Math.random`, no `console`, and no `async`.
- Time is an input. Randomness comes from the seeded RNG in `rng.ts`, which is
  threaded through state.
- Integer or fixed-point arithmetic only. `Math.pow`, `Math.exp`, `Math.log`,
  and the trigonometric functions are banned. They are not bit-identical
  across engines.
- No numeric literals, with exactly one exception. The constants in `hash.ts`
  belong to the frozen shrine hash's algorithm, and not to balance (ADR 0010).
  Every balance constant lives in `src/content/data/tuning.json` and arrives
  as an argument.
- **Do not edit `hash.ts`.** The shrine hash is frozen. A different hash is a
  new exported function with a new `SHRINE_VERSION` beside it. It is never an
  edit to the one that shipped. Every keyword a player has shared depends on
  it.

The public surface for clients is `index.ts`. `src/web` may import nothing
else from here.

| File | Responsibility |
| --- | --- |
| `rng.ts` | Seeded PRNG wrapper over pure-rand. Pure functions of the form `(rng) -> [value, rng]`. |
| `math.ts` | Integer division and clamping. The whole of the fixed-point toolkit. |
| `hash.ts` | The shrine's frozen digest: `keywordDigest`, the lane expander, and the map from a lane onto a band. Never edited (ADR 0010). |
| `state.ts` | The `State` type, `Coach`, and the re-exported `Origin`. Serializable, versioned, plain data. `newborn` builds an arriving creature from its origin, and both `initialState` and every succession use it. |
| `actions.ts` | The `Action` union, and `applicability`: whether `reduce` would do anything, plus the clause that refused. |
| `reduce.ts` | `reduce(state, action, content)`. Total: an inapplicable action returns the input state by reference. Dispatches to `systems/`. |
| `replay.ts` | `replay(seed, keyword, actions)`. Folds `reduce` over an action log. `generations` does the same and keeps the state each creature ended in. |
| `systems/` | One module per mechanic. Pure functions on state slices. |

Four modules hold the creature's character. `temper.ts` moves spirits and
bond. `habits.ts` says what a habit is worth. `moments.ts` opens a moment after
a regimen action and applies the answer. `pastimes.ts` spends a month on
neither work nor rest. The open moment is in the ledger, so it ends with the
month.

Inside `systems/`, four modules carry most of the game. `techniques.ts` says
what a breed arrives knowing, what a month of training taught, and which
technique comes out this action. `battle.ts` resolves one battle between two
combatants from the RNG state. It returns a winner, and it narrates the same
battle from the same loop. `tournament.ts` runs a bracket, charges the fee,
pays the prize, promotes, and narrates the meet. `coaching.ts` values a
retired creature as a coach and seats it. `combine.ts` gives an offspring its
share of its parent's trained surplus.

**The sim narrates. The renderer paces** (ADR 0011). A battle log is a pure
function of the state before an action and the action. `narrateBattle` and
`narrateTournament` produce it on demand, and nothing stores it. No field of
`State` holds a log or an event. A log is a sequence of semantic beats in
logical order, with unitless magnitudes. The order of the events is the only
temporal information in it. No field of `State` holds a log or an event. No
value anywhere in the sim encodes timing, frames, or position. `resolveBattle`
and `narrateBattle` are one loop with a sink parameter, so the outcome and the
telling cannot disagree.

**Derived values are functions, never fields.** These sit on the public
surface. Something above the sim needs each one, and nothing else may compute
it a second time:

- `coachBonus` and `contribution`: what a roster is worth in the gym.
- `offspringStats`: what an heir starts with.
- `applicability`: whether an action would do anything, and which clause
  refused when it would not.
- `techniqueProspects`: what this creature's breed may still learn, on which
  drill, and how far off each threshold is.
- `calendar`: every meet, with the months until it next falls.
- `knownTastes`: the loved and the hated food, each `null` until it is eaten.
- `restingSpirits`, `spiritsBonus`, `praiseWorth`, and `scoldingCost`: what the
  creature's feelings are worth now.
- `effectAt`, `heldHabits`, `innateHabits`, `inheritedHabits`, and `ringStats`:
  what a habit is worth, who has it, and who will have it.
- `generations`: the state each creature of a log ended in, then the current
  state.

Each one is a pure function of its arguments. Each one is tested against the
mechanic it must agree with. Prospects are tested against `learnTechniques`,
the calendar against the entry check, and applicability against `reduce`'s own
identity. None of them is a field of `State`.

Most of them exist because a screen asked for them, which is the rule ADR
0014 sets. A thing that is true of a state under content is a game fact. It
belongs here even when only a client wants it. A client that derived it
instead would be the second copy of a rule nobody is measuring. Arranging
those facts for a screen is the portal's job, and not this layer's.

The state is the farm, not the creature (ADR 0008). It carries a `generation`
counter, an `arrival` month, and a `coaches` roster, alongside the single
`creature` slice. `succeed` is the one action a dead creature admits. It
retires that creature and seats its successor in one step, at no month and no
RNG draw. Death stays absorbing for a creature, because nothing revives one.
It stops being absorbing for a farm.

**The shrine is the only door.** Every creature the sim seats comes from
`consultShrine(keyword, content)`. That is `initialState(seed, keyword,
content)` for the first creature, and `succeed(legacy, keyword)` for every one
after it. There is no entry point that takes a breed id or a caller-supplied
origin. Either one would make the shrine a suggestion. The keyword decides who
arrives, and the seed decides how the dice fall. The shrine touches no RNG, so
those two inputs stay independent and the stream belongs to the seed alone.

A creature carries its whole reading in `creature.origin`. That reading holds
the shrine version, the keyword, the breed id, its own base stats and
affinities, and its starting lifespan. Training reads that affinity, and
`combine` reads that base. A disposition policy reads that keyword to name the
successor. A policy is a pure function of the state. Anything it cannot read
from the state, it cannot know (ADR 0009).

**`month` is the farm's clock, and `month - arrival` is the creature's age.**
They are the same number only for the farm's first creature. Confusing them is
the bug ADR 0009 exists to record: anything phased off `month` drifts
generation to generation. Use `creatureAge(state)`. A succession moves
`arrival` to the current month. It also resets the purse to `money.initial`.
Each creature's economy is therefore its own.
