# Rules for agents

realgameplay: playable versions of the fake mobile games from social media ads (run through the
gates, pull the pins, grab the bigger gun). One site: a launcher, and one page per game under a
common header. Vite, TypeScript, pnpm, no framework: the UI is plain DOM. A game may bring its
own renderer (canvas 2D, three.js) as a dependency of its own chunk.

**The premise** ([docs/premise.md](docs/premise.md)): the ads themselves are the world. Milo is stuck inside
them, a giant cursor hand plays him terribly, and you are the first to play him right. Every story, set,
prop, caption and end card serves it.

## Commands

```bash
pnpm install
pnpm dev          # http://localhost:5173
pnpm typecheck
pnpm test         # every src/**/*.test.ts; one file: pnpm exec tsx --test src/router.test.ts
pnpm build
pnpm capture      # after a build: screenshots of every shot, desktop and phone (`pnpm capture gates`: one game's)
pnpm capture kit  # the art kit's gallery at phone size, with what each scene costs (no `pnpm build` needed)
pnpm frames gates # after a build: a game at phone size, frame by frame, its own bot playing
```

The gate, as CI runs it: `pnpm typecheck && pnpm test && pnpm build && pnpm capture`, and
`pnpm capture kit`. The captures take minutes: here, run the ones your change reaches (`pnpm capture site`,
one game's, the kit's). They are the only thing that looks at the page, so run them after any visual change
and open the screenshots in `.captures/`. They draw in software and say nothing about speed.

pnpm is pinned by `packageManager`. Its settings are in `pnpm-workspace.yaml`: `allowBuilds` must
name every dependency with an install script, allowed or not. Node 26 (`.nvmrc`).

## How to work

- Work on a branch and open a pull request; never push to `main`. One concern per pull request, kept small.
- **Title a pull request in words a player can read**: it goes on the site as it is. Pull requests are
  squash-merged, and the title (or a single commit's subject) becomes the commit on `main`: give both the
  same words. Start one a player never sees with `chore:`, `ci:`, `docs:`, `test:`, `refactor:` or `build:`.
  No commit hash on the site.
- **What changed for a player** (`src/changelog/`) is made from those titles when the site is built.
  `overrides.json`, by pull request number, says it better where a title does not speak to a player, or
  leaves it out with `null`; an entry can be written before its pull request merges.
- Run the gate before every push (of the captures, the ones your change reaches). Say in the pull request
  what changed, how you checked it and what you could not check.
- Open it as a draft. A fresh reviewer (an agent that did not write it) reads the diff, and its findings
  are settled, before it merges. Leave merging to Eddie unless he says otherwise.
- **Vercel builds a preview only when a pull request asks for one**, with the label `preview`:
  `gh api repos/eddieland/realgameplay/issues/<number>/labels -f 'labels[]=preview'`. Ask when Eddie
  should look at or play something, not for your own checks. The address is on the pull request about a
  minute later. The same label again gives the newest commit. Open the address yourself before you give
  it to anyone. Nothing happens while there is a merge conflict: solve it, take the label off, put it on
  again.
- Record in the repository what a future session needs (a decision, a trap, a measurement): nothing else is kept.
  `docs/` holds it, and stays true when the code changes.

## Rules

- **Genre, not copies.** A game here takes the mechanic the ads share (gates that multiply a crowd,
  pins that release lava) and makes its own game of it. Never a recreation of a specific game: no
  real game's name, characters, art, levels, music or sounds, and no logos or footage from real ads.
  Captions are our own lines in the ad voice. Nothing from a real brand on anything in a game.
- **A game is a folder.** It touches the shell only through `GameContext`. It cleans up with
  `ctx.signal` (and `destroy` for what a signal cannot hold). It works in any portrait stage from
  9:16 to a tall phone, with touch and with a mouse, and pauses when told.
- **`src/shell/types.ts` changes additively.** Every game depends on it.
- **The launcher stays small.** A game's code and its dependencies load only from its `load`
  (`() => import('./game.ts')`), never from `info.ts`. Never import the kit from `info.ts` or the
  launcher, or `src/kit/bake/` from the page.
- **Look:** `docs/look.md`. The launcher speaks in the ad voice; the header stays quiet; a game looks
  like the ad, and is held to the checklist there from phone captures. Settled by Eddie (written down
  2026-12-24): it has to look like the ads that it plays on, never generic shapes.
- **The kit's budget:** 300k triangles and 100 draw calls in a busy scene, shadows included
  (`pnpm capture kit` fails over it). Its characters are the site's own; add to the cast in the kit,
  not in a game.
- There is no linter or formatter. Match the file you are in: 2 spaces, single quotes, no semicolons.

## Where to look

- `docs/architecture.md`: where things live and what each folder is for; read it before you add a file.
- `docs/adding-a-game.md`: the contract, the shared helpers and the checklist; before you touch a game.
- `docs/premise.md`: before you write a story, a caption or a prop. `docs/art-kit.md`: before you draw.
- `docs/roadmap.md`: the games planned, what is playable, and where the next session starts; read it before
  you begin a new game.
