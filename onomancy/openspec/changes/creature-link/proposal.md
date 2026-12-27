## Why

A player raises a creature and has no way to show it to a friend. The word alone
names a newborn. It does not carry the months, the habits, or the rank. The game
has no server, and this change adds none.

## What Changes

- **A link holds the farm.** The portal writes a session as a short text, and
  reads it back. The text holds what a save holds: the seed, the keyword, and
  the log.
- **The ranch sends it.** The About page has a button that shows the link and
  copies it.
- **The ranch opens it.** The friend meets the creature as it is, and can read
  its About page. The friend then goes back to their own farm, or to the jar
  with the word already in it.
- **A link that does not hold is refused.** A check of the final state is part
  of the text.

## Non-goals

- The friend does not play the sender's farm, and the creature does not join the
  friend's farm. Either one needs a new action and a new bound on the ratchet.
- No short links, because a short link needs a server.
- No link on the plain page or in the CLI.
- No link from `dist-ranch/ranch.html` on a disk. Its address opens nothing for
  another person.

## Invariants

- **Replay determinism (1).** The link depends on it and does not change it. The
  reader replays the log through `reduce`.
- **All others.** `src/sim` does not change. There is no new action, no new field
  of `State`, and no new tuning key.

## Capabilities

### New Capabilities

- `creature-link`: a session as the text of a link, and what a client does with
  one.

## Impact

`src/portal` (one module) and `src/ranch`. The save version and the snapshots do
not change.
