## Why

A new player meets a jar, five bars, and four buttons, and nobody says what they
are for. The game assumes a player who has raised creatures in another game. The
owner wants the ranch to welcome a player who has not. A strong female lead walks
that player through the ranch. The owner also wants more of what makes a creature
dear.

## What Changes

- **A rancher lives on the ranch.** Her name is Etta Thrupp. She is a character
  on the stage, with a face, a voice, and gestures. `docs/brief/lead.md` holds
  who she is, and the two designs that were not chosen.
- **She teaches by doing.** Each idea arrives once, in the panel where the player
  makes the choice it is about. A returning player hears none of it again.
- **A book holds what she explained.** The player opens it from the top of the
  page. It also holds a few pictures of the life.
- **The bars arrive one at a time.** A new player sees a bar when she has
  explained it.
- **She helps with the first goodbye.**
- **The creatures have more small habits.** They react to a poke and a pat, they
  nap, they take a treat, and small things stand around the ranch.
- **The ranch is the front page.** The plain page is removed (ADR 0021).

## Non-goals

- No change to `src/sim`, to the rules, to `tuning.json`, or to `snapshots/`.
- No new action. A pat, a treat, and a picture change nothing in the farm.
- No choice is hidden or refused to teach a lesson.
- No changelog on the page. A separate change adds one.

## Invariants

- **All seven.** `src/sim` does not change. The guide reads the portal's views and
  dispatches only the moves that the portal lists.
- **What she explained is not part of a farm.** It stays in the browser, beside
  the save. A replay and a link do not hold it.

## Capabilities

### New Capabilities

- `ranch-guide`: when the rancher speaks, how much she says, and what the page
  remembers of it.
- `front-page`: what each address of the site opens, and which saves and links
  still work.

## Impact

`src/ranch`, `src/stage`, `index.html`, `ranch.html`, and the removal of
`src/web`. `docs/design.md` does not change. `docs/brief/lead.md` proposes a text
for its Vision section.
