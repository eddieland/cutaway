# realgameplay

Live at <https://realgameplay.eddie.land>, unlisted (`noindex`).

Playable versions of the fake mobile games from social media ads. Milo is stuck inside them, a giant
cursor hand plays him terribly, and you are the first to play him right
([the premise](docs/premise.md)). Run through the gates, grow the crowd, collect the weapons: the ad
shows a game you can't actually play; here it is, built so you can.

These are original games in the genre, not copies of any one game (see [AGENTS.md](AGENTS.md)).

![The launcher](docs/launcher.png)

Vercel deploys `main`, and builds a preview of a pull request that has the label `preview`.

## Run it

```bash
pnpm install
pnpm dev          # http://localhost:5173
```

`/` is the launcher; each game lives at `/<slug>`, under a common header with back, restart,
sound and how to play.

## Checks

```bash
pnpm typecheck
pnpm test         # every src/**/*.test.ts
pnpm build
pnpm capture      # after a build: screenshots in .captures/, fails on errors or a wrong page
```

## Docs

- [The premise](docs/premise.md): who everyone is, what a win and a loss mean, and the nine ads.
- [Adding a game](docs/adding-a-game.md): the folder, the contract, the checklist.
- [The art kit](docs/art-kit.md): the cast, the stage and the effects every game draws with.
- [The look](docs/look.md): the launcher, the header, and what every game shares.
- [How the code fits together](docs/architecture.md): the folders and what each file is for.
- [Roadmap](docs/roadmap.md): the games planned, and what the shell needs next.
