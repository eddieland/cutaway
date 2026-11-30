# Cutaway

> Working title. The npm scope `@cutaway/*` is the only place the name is baked in; rename freely.

WebGPU demos that teach real-time rendering by showing their own insides. Built for desktop and phone browsers alike.

Cutaway is a gallery of small 3D **exhibits**. Each one makes a single technique visible and playable inside the scene itself. Freeze the culling camera and fly out to see that only a wedge of the world is being drawn. Throttle the network and watch a world arrive chunk by chunk. Switch a technique off and watch the frame-time graph pay for it.

It is also a learning project. Coding agents write most of the code; the human predicts, measures on real phones, and explains.

## Principles

1. **Phones are first-class.** Every exhibit holds 60 fps on the reference phones and works with one thumb. On desktop it takes advantage of the mouse, the keyboard and the bigger screen.
2. **Show the machinery.** No system ships without a way to see it working. If it cannot be seen, it does not teach.
3. **One runtime dependency.** three.js. Everything else is written here, because writing it is the point.
4. **Deterministic and linkable.** Seeded, fixed-step, and every state is a URL. That makes demos shareable and makes agent work checkable.
5. **Predict, build, measure, explain.** The learning loop every exhibit goes through.

## Status

Phase 0 has not started. This repository currently holds the plan only.

Reference phones: _to be chosen in Phase 0._

## Getting started

Phase 0 in [docs/ROADMAP.md](./docs/ROADMAP.md) creates the workspace from the files in [docs/TOOLING.md](./docs/TOOLING.md). Once that exists:

```sh
npm install
git config core.hooksPath .githooks
npm run dev        # dev server on the local network
npm run check      # format check, lint + type check, unit tests
npm run verify     # check + production build
```

Needs Node 22.18 or newer; Node 26 LTS is the target. To open the dev server on a phone you need an HTTPS tunnel, because WebGPU only exists on secure origins. See "The phone loop" in the tooling doc.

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

Code: [MIT](./LICENSE). Assets keep their own licences; only CC0 assets are committed (see decision D8).
