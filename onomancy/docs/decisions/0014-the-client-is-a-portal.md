# 0014. The client is a portal, not an owner

Status: accepted. Date: 2026-09-11.

## Context

Every layer above the sim so far has been a measuring instrument. The
harness reads distributions, the policies play blind, and the CLI prints
what `reduce` returned. None of them wants anything the sim does not
already hold, so the question of who owns a game fact has never come up.

A client is the first consumer that renders. A screen wants to know why a
button is disabled, what a drill would still teach, and how many months
until the next meet -- none of which the sim exports today, and each of
which is a fact a screen could just as easily derive for itself from
`State` and content. That second copy is the failure mode. `canEnter`
already decides whether a meet is enterable; a client that computed "wrong
month" from `state.month` and the calendar would be the second
implementation of that rule, and nothing in the repo could tell when the
two drifted -- the harness never looks at a screen.

The mirror failure is a state field added for a screen's sake:
`selectedTab`, `seen`, `reviewing`, a `name` on the creature so a page can
title it. Each is small and each breaks something the repo has already
paid for -- `STATE_VERSION` moves, a save carries UI state, the replay
carries a decision the sim did not make. ADR 0002 says an action exists
because the game has a move. The same rule has to hold for a field.

ADR 0005 says the agent cannot see or feel the game and must gate on
distributions instead. A screen is not a distribution, so this is the
first change that rule does not answer on its own.

## Decision

The client is a portal into the sim. The sim is the store, the action log
is the session, and a layer between them arranges facts without deriving
any.

1. **The sim is the store.** The session is `(content, seed, keyword, actions, state)`
   with `state === replay(seed, keyword, actions, content)` at all times.
   `dispatch` is `reduce` plus an append, `undo` is a replay of a shorter
   log, and the save is the log (ADR 0002). No state library holds `State`,
   because the reducer already does.
2. **No field and no action for a screen.** `State` gains nothing a
   mechanic does not need and no action exists because a button does. UI
   state -- what panel is open, which month is being reviewed, which beat
   has been revealed -- lives in the client and is never dispatched and
   never saved.
3. **A derived game fact is the sim's; a derived arrangement is the
   portal's.** Whether an action would apply and why, what a drill would
   still teach, when a meet next falls: each is true of a state under
   content, each is a pure function exported from `src/sim/index.ts`, and
   each is tested against the mechanic it must agree with. Joining a
   drill's name to its id, ordering a list for a screen, and formatting a
   line are the portal's.
4. **The portal is a layer.** `src/portal` sits between the clients and the
   sim: `web -> cli -> portal -> sim -> content`, beside the existing
   harness branch. It imports the sim's barrel, the content schemas, and
   zod; it imports no DOM, no React, no Node built-in, no harness, no
   policy, and nothing below the CLI imports it. It holds no wall clock, no
   RNG, no timer, and no `async`.
5. **The text renderer is the reference renderer.** The portal prints every
   view as text, one fact per line. The play mode prints it, the scene
   goldens are it, and the completeness test for any later renderer is the
   same walk of the same views. A fact a renderer cannot show is a missing
   sim query, not a missing line -- and a value a renderer does not expose
   is a value the agent could not have verified.

## Consequences

- A second client costs the portal and nothing else: the session, the
  moves, the views, and the save are already written and already tested.
- The refactor that gives `applicability` its reasons cannot change
  behaviour, because `isApplicable` becomes `applicability(...).ok` and a
  property says so; the committed snapshots are the backstop.
- Every fact on a screen has a name in a view and a line in the text
  render, so the agent can diff what it cannot see.
- The cost is one indirection and one rule: a fact goes in the sim even
  when only a screen wants it, which makes the sim's public surface grow
  with the client. That is the intended direction -- the alternative is a
  second copy of a rule nobody is measuring.
- A client that needs a fact nobody exported stops and adds a sim query.
  That is slower than reaching into `State`, and it is the whole point.
