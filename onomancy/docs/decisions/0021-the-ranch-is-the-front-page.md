# 0021. The ranch is the front page

Status: accepted. Date: 2026-12-23. Amends ADR 0014, ADR 0016, and ADR 0019.

## Context

The site opened on the plain page: a bare form, with a text link to the ranch.
The owner wants the ranch to be the first thing that a player sees. The owner
allows the removal of the plain page.

The plain page showed the portal's text render. `pnpm sim --play` prints the
same text. The plain page could not read a farm of the ranch, because each page
had its own save.

## Decision

1. `index.html` is the ranch. The site has no other page for a player.
2. `ranch.html` stays as an address. It forwards to `/` and keeps the query and
   the part after the `#`. Links that players sent point there (ADR 0020).
3. A new link points to `/`.
4. `src/web` is removed. `src/ranch` is the web client, and the rules that
   named `src/web` now name `src/ranch`. The layering is
   `cli -> harness -> policies -> sim -> content`, with `cli -> portal -> sim`
   and `ranch -> portal -> sim` beside it.
5. The ranch keeps its save under `onomancy.ranch.save`. When that key is empty,
   the ranch reads `onomancy.save`, the key of the plain page. The format is the
   same. The ranch never writes the older key.
6. The plain page wrote `?seed=…&keyword=…` into its address. A player without a
   farm who opens such an address finds the word in the jar. The creature then
   hatches from that seed. The page removes both from the address after that.

## Consequences

- An address, a storage key, and the format of a link are now promises to
  players. `test/stage-door.test.ts` holds them.
- A player who has a farm on both pages sees the farm of the ranch. The other
  farm stays in the browser, and no page shows it.
- A player with a farm who opens an address of the plain page sees their own farm.
- The site needs WebGL 2. A browser without it had the plain page before.
- `pnpm build:ranch` still writes `dist-ranch/ranch.html`. It builds that file
  from `index.html`.
- The open change `openspec/changes/web-client` describes a React client in
  `src/web`. The owner decides whether to archive it.
