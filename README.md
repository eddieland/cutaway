# Cutaway

> Working title. The npm scope `@cutaway/*` is the only place the name is baked in; rename freely.

WebGPU demos that teach real-time rendering, and how games build their worlds, by showing their own insides. Built for
desktop and phone browsers alike.

Cutaway is a gallery of small 3D **exhibits**. Each one makes a single technique visible and playable inside the scene
itself. Freeze the culling camera and fly out to see that only a wedge of the world is being drawn. Throttle the network
and watch a world arrive chunk by chunk. Switch a technique off and watch the frame-time graph pay for it.

It is also a learning project. Coding agents write most of the code; the human predicts, measures on real phones, and
explains.

## Principles

1. **Phones are first-class.** Every exhibit holds 60 fps on the reference phones and works with one thumb. On desktop
   it takes advantage of the mouse, the keyboard and the bigger screen.
2. **Show the machinery.** No system ships without a way to see it working. If it cannot be seen, it does not teach.
3. **One runtime dependency.** three.js. Everything else is written here, because writing it is the point.
4. **Deterministic and linkable.** Seeded, fixed-step, and every state is a URL. That makes demos shareable and makes
   agent work checkable.
5. **Predict, build, measure, explain.** The learning loop every exhibit goes through.

## Status

Phases 0 to 5 are built as far as they can be without a phone, Phase 6 (scale) has its compute step, and the Worlds
track has all but its stretch goals. Phase 4 (onto the GPU) was built before its spikes ran on a phone; running them,
and measuring every exhibit, is one tap: open [`/?pass`](https://cutaway.eddie.land/?pass) on the phone (see "The device
pass" in [docs/TOOLING.md](./docs/TOOLING.md)).

Live at <https://cutaway.eddie.land>. Every pull request gets its own Vercel preview.

- The gallery is the front page: a live hero (E02 playing its own reveal) and a card for every exhibit in the catalogue.
- **E00 Hello, X-ray**, **E02 The Frozen Frustum**, **E12 The Conveyor** and **E13 Hitch Hunter** are live. The last two
  share a streamed world of 1,024 chunks that wraps.
- The GPU-driven wing is live, on devices with WebGPU compute: **E20 Swarm** steps half a million particles in a compute
  pass, **E04 The Sieve** culls a million objects on the GPU and draws the survivors with indirect draws, and **E05 Hide
  and Seek** culls a city by occlusion against a depth pyramid, in two phases. E21 Flow can step its crowd on the GPU
  too.
- Detail is live: **E06 Far Enough** picks a level for each of 50,000 objects by its error in pixels, **E14 Horizon**
  draws the streamed world to three kilometres as a tree of tiles, and **E32 Fewer Pixels** puts the resolution governor
  on a plot.
- Scale is live, on the CPU: **E21 Flow** routes 20,000 agents with one flow field and shows it re-solve as a ripple
  when you drop a wall, and **E22 Crowd** animates 3,000 skeletons in one draw from poses baked into a texture. **E41
  Siege** is a small tower defence made from the two, in the streamed city: playable in a couple of minutes.
- The Worlds wing is live: **E50 Seed**, **E51 Octaves**, **E52 Blocks**, **E54 Rooms** and **E55 Doorways**. A world as
  a function of seed and position, noise terrain in layers, a voxel surface meshed in workers, a generated dungeon, and
  portal culling through it.
- Everything has been verified in headless Chromium on a software renderer (WebGL 2, and WebGPU drawn off screen for the
  compute exhibits), and the deployed site has loaded on one phone. **No device checklist has been worked through on a
  phone or a real GPU yet.** The device checklist is in each exhibit's `NOTES.md` and the open items in
  [docs/ROADMAP.md](./docs/ROADMAP.md).

Reference phones: _to be chosen in Phase 0._

## Getting started

```sh
npm install
git config core.hooksPath .githooks
npm run dev        # bake the kit and the world, then the dev server on the local network
npm run check      # format check, lint + type check, unit tests
npm run verify     # check + production build
npm run capture    # screenshots and counter checks in headless Chromium
```

`npm run capture` needs a Chromium for Playwright: `npx playwright install chromium`.

Needs Node 22.18 or newer; Node 26 LTS is the target. To open the dev server on a phone you need an HTTPS tunnel,
because WebGPU only exists on secure origins. See "The phone loop" in the tooling doc.

## Documents

| File                                           | What it answers                                              |
| ---------------------------------------------- | ------------------------------------------------------------ |
| [docs/ROADMAP.md](./docs/ROADMAP.md)           | What gets built, in what order, and how each phase ends      |
| [docs/EXHIBITS.md](./docs/EXHIBITS.md)         | The catalogue of demos and what makes one good               |
| [docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md) | Workspace layout, packages, the frame, the exhibit contract  |
| [docs/TOOLING.md](./docs/TOOLING.md)           | npm, TypeScript, oxlint, Vite, tests, CI, testing on a phone |
| [docs/DECISIONS.md](./docs/DECISIONS.md)       | Why each choice was made and when to reopen it               |
| [AGENTS.md](./AGENTS.md)                       | Rules for coding agents                                      |

## Licence

Code: [MIT](./LICENSE). Assets keep their own licences; only CC0 assets are committed (see decision D8). The art kit is
a subset of KayKit City Builder Bits by Kay Lousberg (CC0), in `assets/kaykit-city-builder-bits/`; the animated
character is one skeleton from his KayKit Character Pack: Skeletons (CC0), in `assets/kaykit-skeletons/`.
