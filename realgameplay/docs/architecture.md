# How the code fits together

Read this before you add a file, or when you look for where something lives.

- **src/main.ts** - The single page: `/` is the launcher, `/<slug>` a game. In-site links change the
  page without a reload. `vercel.json` sends every path to `index.html`.
- **src/router.ts** - Paths to pages, and the slugs a game may not take.
- **src/launcher/** - The launcher (`home.ts`): the hero and one card per game; the missing page.
- **src/changelog/** - What changed for a player, in the ad voice: a starburst in the launcher's top bar
  (`door.ts`) opens "WE ACTUALLY UPDATED IT" (`updates.ts`, loaded when pressed). `plugin.ts` makes the words
  when the site is built, from the titles of merged pull requests (the rest of a shallow clone is
  fetched, as this repo is public; no git, no starburst). `overrides.json`, by pull request number, says
  it better where a title does not speak to a player, or leaves it out with `null`; an entry can be
  written before its pull request merges. The dot is what is newer than `realgameplay:news`.
- **src/shell/** - Everything around a game. `types.ts` is the contract (`GameInfo`, `GameModule`,
  `MountGame`, `GameContext`); `play.ts` a game's page (header, stage, help sheet, restart, sound, pausing);
  `header.ts` the common header; `endcard.ts` the end card (`ctx.end`); `placeholder.ts` the page
  of a game that is not built yet; `saved.ts` the browser's storage.
- **src/games/** - One folder per game, named by its slug: `info.ts` (a `GameInfo`, plain data)
  and, once built, `game.ts` (default export: a `MountGame`), `shots.ts` (its screenshots) and
  whatever else it needs. `registry.ts` lists them in launcher order. Shared by every game:
  `art.ts` (card pictures), `rng.ts` (seeded levels), `sfx.ts` (sounds), `flow.ts` (the level
  flow and the end card), `progress.ts` (the `level` and `best` saves), `juice.ts` (the feel).
- **src/kit/** - The art kit: the cast, the crowd, guns, blocks, numbers, effects, light, camera and
  dressed sets, in three.js, for any game (`index.ts` is the way in; `docs/art-kit.md` shows it).
  Everything is modelled in code: `bake/` sculpts the shapes in Node when they are first needed
  (`bake/plugin.ts`, cached in `node_modules/.cache/kit`), and the page only unpacks them. Never
  import `bake/` from the page, or the kit from `info.ts` or the launcher.
- **kit.html, src/kit/gallery/** - The kit's scenes, for development (`pnpm dev`, `/kit.html`) and
  captures. Not part of the built site. `/kit.html?game` is the docs' example in the shell.
- **scripts/capture.ts** - The only thing that looks at the page. Run it after any visual change
  and open the screenshots in `.captures/`. The site's shots are in it; a game's are in its own
  `shots.ts` (helpers: `scripts/shots.ts`). `scripts/frames.ts` films one game frame by frame.
- **docs/** - The premise, how to add a game, the art kit, the look, the roadmap. Keep them true when the code changes.
