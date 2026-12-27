# 0018. The calls are data on the entry

Status: accepted. Date: 2026-12-23.

## Context

A meet had one decision, before its first round. The owner wants decisions
during a battle. A battle that waits for the player looks like it needs a state
of its own: whose turn it is, what is left, and which question is open. ADR 0002
says that everything is an action, and ADR 0011 says that no state holds a log.

## Decision

1. **A meet stays one action.** `enter_tournament` can carry the player's calls,
   one list for each battle and one class for each corner.
2. **A client asks by narrating again.** It narrates the entry with the calls so
   far and shows the beats up to the first corner without a call. It asks, adds
   the call, and narrates again. It dispatches the entry when no corner is open.
3. **One more call never changes an earlier beat.** Draws are in order, and each
   corner draws only when the battle reaches it.
4. **An entry without calls has no corners.** Every policy, snapshot, and older
   log of this save version plays as before.
5. **Bond decides whether the creature listens.** This is the first use of bond.

## Consequences

- `State` does not change, and undo treats a meet as one step.
- A player who closes the page during a meet starts it again.
- The harness says nothing about called play until a policy calls.
- A program can look ahead at the answer to each call. This is acceptable in a
  game with no other player, and not in one that has a ladder for people.
