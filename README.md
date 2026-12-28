# Sunloop

Sunloop is a first-person swimming game set on a sunny afternoon in Pippin Bay. Follow the gold rings around the bay or
pick a spot on the shore and swim your own way.

![The Sunloop title above the first gold ring, with a sailboat and a kite in the afternoon sun](docs/title.png)

## How to play

Choose **Go swimming**. Drag the water to look around, or tap the arrow to face the next ring.

| Action               | Keyboard and mouse                                    | Touch                                                           |
| -------------------- | ----------------------------------------------------- | --------------------------------------------------------------- |
| Swim                 | W and S move forward and back. A and D move sideways. | Slide the **Swim** button to steer. Pull down to back up.       |
| Follow the rings     | Hold F.                                               | Hold **Swim** still.                                            |
| Look                 | Drag or use the arrow keys.                           | Drag the water.                                                 |
| Dive                 | Hold Space, then release to rise.                     | Hold **Dive**, then release to rise. Slide to steer underwater. |
| Choose a destination | Press E.                                              | Tap **Explore**.                                                |
| Pause                | Press P or Esc.                                       | Tap the pause icon.                                             |

A quick tap of Space or **Dive** keeps you underwater. Tap again to rise. Open **About** on the title screen or pause
during a swim to change sound, motion or detail.

## Run locally

Use Node 26 and npm. A browser with WebGPU or WebGL 2 can play.

```sh
npm ci
npm run dev
```

Open the root of the address Vite prints. To check types, formatting, lint and tests, run `npm run verify`.
`npm run build` writes a static site to `dist/`. Run `npm run preview` to serve it.

<details>
<summary>Spoilers · Working on Sunloop</summary>

Read [the guide for contributors](AGENTS.md) before changing the swim. The [field book](docs/FIELD-BOOK.md) shows what
lies under the bay. [Decisions and lessons](docs/DECISIONS.md) covers the timing, the wheel and what players noticed.
See [the art notes](src/art/ART.md) for provenance and mesh generation.

Open `/?lab` to pause time. [Replay instructions](docs/REPLAY.md) show how to reach a particular stroke, visit or
ending. To take pictures, install Playwright's Chromium once and run the capture script.

```sh
npx playwright install --with-deps --only-shell chromium
npm run capture
```

The script builds and serves the game, then saves four moments at two sizes in `captures/`. `npm run capture -- --all`
takes all twelve. CI uploads the smaller set as the **captures** artifact.

Vercel builds production from `main`. Reserve `preview/<number>` for the workflow. Apply the `preview` label to a pull
request from this repository to deploy its current head. The workflow removes the label and reports the result on the
pull request. Apply it again for a later commit.

</details>
