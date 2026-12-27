# 0016. A ranch client on a generic stage

Status: accepted. Date: 2026-12-23.

## Context

The game has rules and no picture. The brief at `docs/brief/web-client.md`
describes a flat chart with no creature art, no sound, and no motion outside
the ring. The owner then asked for a prototype that shows the creature: a body,
a face, a voice, and a place to live in.

That prototype needs a 3D renderer. AGENTS.md says to build no second renderer
before the first has played a life. The plain page at `src/web` has played
lives, and it stays as it is. The prototype is a second client beside it.

A renderer that knows the game is hard to replace. A creature generator that
reads breeds and stats is of no use to another design.

## Decision

1. `src/stage` holds the creatures, their voices, and the ranch. It takes
   plain data. It imports itself and three, and nothing else. It holds no
   content id and no rule.
2. `src/ranch` is the client. It maps portal views to stage data and
   dispatches portal moves. It follows every rule that `src/web` follows.
3. `three` is a runtime dependency, pinned to an exact version. Only
   `src/stage` and `src/ranch` import it.
4. `ranch.html` is the entry. Its own Vite config builds one self-contained
   file. `index.html`, `src/web`, and the deployed build do not change.
5. `tsconfig.stage.json` turns off `noUncheckedIndexedAccess` for these two
   directories. Geometry code reads typed arrays by computed index on almost
   every line.

## Consequences

- The owner can reject the look and keep the rules, or keep the stage under a
  different client.
- The map from breed and keyword to looks is one file in `src/ranch`.
- A rule that the ranch needs is a sim change or a portal change. It has its
  own review.
- The stage has no golden. An agent checks it with pictures from `pnpm shot`,
  and ADR 0005 still holds: the owner judges the feel.
