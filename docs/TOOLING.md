# Tooling

How to go from an empty repository to a linted, tested, deployed workspace, and how to work in it day to day.

**What was tested.** The config files on this page were assembled into a scratch workspace with a few sample packages
and run on 2026-11-30: `npm run verify` passed on Node 22.23 with npm 10.9, and a clean install with the `.npmrc` below
passed under npm 12.2. Phase 0 then created the real workspace from them on Node 26.13 with npm 11.20, where
`npm run verify` and `npm run capture` pass. The CI workflow has since passed on a pull request, and Vercel has built
and deployed `main` from `vercel.json` unchanged. A pull request can have a preview deployment, and the human has opened
the site on a phone. The phone tunnel has **not** been confirmed; where this page differs from the scratch version, the
difference is called out. Phase 3 added three workspaces (`packages/stream`, `tools/journeys`, `tools/spike-s3`), a
second page to the Vite build and a worker; `npm run verify` and `npm run capture` pass with them.

## Stack

| Concern             | Choice                    | Pinned              | Why this one                                                    |
| ------------------- | ------------------------- | ------------------- | --------------------------------------------------------------- |
| Runtime             | Node.js                   | 26 LTS, floor 22.18 | Runs `.ts` files directly; has a built-in test runner           |
| Packages            | pnpm workspaces           | 12.31.0             | A package can import only what it declares (D94)                |
| Language            | TypeScript                | 7.0.2               | Native compiler; the type check takes well under a second here  |
| Dev server, bundler | Vite                      | 8.4.3               | Hot reload, one lazy chunk per exhibit                          |
| Lint and type check | oxlint + oxlint-tsgolint  | 1.98.0, 7.0.2009    | One command reports lint, type-aware rules, and compiler errors |
| Format              | oxfmt                     | 0.83.0              | Same toolchain; also formats JSON and Markdown, sorts imports   |
| Unit tests          | `node:test`               | built in            | No dependency                                                   |
| Engine              | three                     | 0.187.0 (r187)      | The one runtime dependency                                      |
| Types               | @types/three, @types/node | 0.187.0, 26.6.12    | Needed by the type check                                        |
| Browser capture     | Playwright                | 1.63.0              | Lets an agent see what it built                                 |

That is one runtime dependency and nine dev dependencies: the eight above and rumdl, the Markdown linter. Playwright is
pinned to 1.63.0 rather than the newest release because that is the version whose Chromium build the agents' cloud
machines ship; bump it together with that image. The reasoning behind each choice, and what was rejected, is in
[DECISIONS.md](./DECISIONS.md).

## Prerequisites

- Node 26 LTS. Anything from 22.18 up works, because that is where running TypeScript without flags became the default.
- pnpm. `packageManager` in `package.json` pins the version and its hash. `corepack enable` supplies it with Node 22
  and 24. Any recent pnpm switches to it by itself.
- git.
- uv, for the three lint tools `pnpm lint` runs through `uvx`.
- For testing on a phone: Tailscale or cloudflared (either gives you an HTTPS URL without adding a package).

## Root files

**File: `package.json`**

```json
{
    "name": "cutaway",
    "private": true,
    "type": "module",
    "scripts": {
        "bake": "node tools/bake/src/bake.ts",
        "dev": "pnpm bake && pnpm --filter @cutaway/lab dev",
        "build": "pnpm bake && pnpm --filter @cutaway/lab build",
        "preview": "pnpm --filter @cutaway/lab preview",
        "fmt": "oxlint -c .oxlintrc.unused-imports.json --fix --quiet && oxfmt",
        "fmt:check": "oxfmt --check",
        "lint": "pnpm -s lint:ts && pnpm -s lint:repo",
        "lint:ts": "oxlint --type-aware --type-check --deny-warnings",
        "lint:repo": "rumdl check . && pnpm -s lint:ec && pnpm -s lint:actions && pnpm -s lint:zizmor",
        "lint:ec": "uvx --from editorconfig-checker==3.11.1 ec",
        "lint:actions": "uvx --from actionlint-py==1.7.12.25 actionlint",
        "lint:zizmor": "uvx zizmor==1.33.1 --offline --quiet .",
        "lint:fix": "oxlint --type-aware --fix",
        "test": "node --test --test-reporter=dot \"{packages,exhibits,tools}/*/src/**/*.test.ts\"",
        "check": "pnpm fmt:check && pnpm lint && pnpm test",
        "verify": "pnpm check && pnpm build",
        "capture": "pnpm bake && node tools/capture/src/capture.ts"
    },
    "devDependencies": {
        "@types/node": "26.6.12",
        "@types/three": "0.187.0",
        "oxfmt": "0.83.0",
        "oxlint": "1.98.0",
        "oxlint-tsgolint": "7.0.2009",
        "playwright": "1.63.0",
        "rumdl": "0.4.1",
        "typescript": "7.0.2",
        "vite": "8.4.3"
    },
    "engines": {
        "node": ">=22.18"
    },
    "packageManager": "pnpm@12.31.0+sha512.…"
}
```

After creating the files on this page, run `pnpm fmt` once before the first commit. oxfmt has its own layout for
`package.json` (it orders some keys), so the committed file will differ slightly from the block above.

**File: `pnpm-workspace.yaml`**

```yaml
packages:
    - packages/*
    - exhibits/*
    - apps/*
    - tools/*

minimumReleaseAge: 4320
savePrefix: ''
engineStrict: true
```

pnpm runs a dependency's install script only when `allowBuilds` in this file names the package, and it fails the install
when a script is not named. None is needed today. `minimumReleaseAge` refuses versions published less than three days
ago (in minutes), a cooldown that gives a hijacked release time to be noticed and pulled. To take an urgent fix sooner,
name that version in `minimumReleaseAgeExclude`. pnpm reads none of these settings from `.npmrc`.

**File: `.node-version`**

```text
26
```

**`.gitignore`**

The repository already has GitHub's Node template, with these project lines appended:

```text
.lab/
assets-src/
apps/lab/public/baked/
*.local
```

Keep it in place before the first lint run: with no ignore file present, oxlint walked into `node_modules` and produced
megabytes of output.

**File: `tsconfig.json`**

```json
{
    "compilerOptions": {
        "target": "es2023",
        "lib": ["es2023", "dom", "dom.iterable"],
        "module": "preserve",
        "moduleResolution": "bundler",
        "allowImportingTsExtensions": true,
        "noEmit": true,
        "strict": true,
        "noUncheckedIndexedAccess": true,
        "exactOptionalPropertyTypes": true,
        "noImplicitOverride": true,
        "noFallthroughCasesInSwitch": true,
        "noImplicitReturns": true,
        "noUnusedLocals": true,
        "noUnusedParameters": true,
        "moduleDetection": "force",
        "verbatimModuleSyntax": true,
        "erasableSyntaxOnly": true,
        "isolatedModules": true,
        "skipLibCheck": true,
        "types": ["node", "vite/client"]
    },
    "include": ["packages/*/src", "exhibits/*/src", "apps/*/src", "apps/*/vite.config.ts", "tools/*/src"]
}
```

One config for the whole repository. Three settings carry the design:

- `erasableSyntaxOnly` forbids the TypeScript features that need a compiler to produce JavaScript (enums, namespaces,
  constructor parameter properties). What remains can be run by Node after it simply deletes the types.
- `allowImportingTsExtensions` with `noEmit` lets every import name its real file, `./frustum.ts`. Node requires that;
  Vite accepts it.
- `verbatimModuleSyntax` makes `import type` explicit, so type-only imports vanish cleanly.

WebGPU types such as `GPUDevice` come from TypeScript's own DOM library. No `@webgpu/types` package is needed.

**File: `.oxlintrc.json`**

The file is its own reference: each group of rules, each rule turned off and each override carries a comment saying why.
Its shape is canopy's (D18):

- Every rule in the `correctness`, `suspicious`, `pedantic` and `perf` categories is an error.
- Rules from `style` and `restriction` are listed by name, one way to write each thing. Those two categories are not on
  whole because their rules contradict each other.
- A rule is turned off only with a comment giving the reason. `--deny-warnings` makes a warning fail the lint.
- `overrides` hold the layer rules (see ARCHITECTURE), and the few relaxations: `technique.ts` (written for a learner),
  `*.tsl.ts`, config files, tests and tools.

The `overrides` are where the architecture is enforced. See "What the linter taught us" below before editing them.

**Files: `.rumdl.toml`, `.editorconfig-checker.json`**

`pnpm lint` runs four more checks after oxlint, the ones canopy runs (D18):

| Check                | Holds                                                                 | Runs through |
| -------------------- | --------------------------------------------------------------------- | ------------ |
| rumdl                | Markdown, every default rule, 120 columns                             | pnpm         |
| editorconfig-checker | Every file but Markdown to `.editorconfig`, the 120 columns above all | `uvx`        |
| actionlint           | The workflow's syntax and expressions                                 | `uvx`        |
| zizmor               | The workflow's security: actions pinned to a commit, no kept token    | `uvx`        |

The last three have no proper npm package, so their versions are pinned in the `lint:*` scripts and `uvx` fetches them
on first use. zizmor runs offline, so it needs no token and answers the same everywhere. `pnpm lint:ts` is oxlint alone,
for a machine without uv.

**File: `.editorconfig`**

Whitespace for every file type: UTF-8, LF, a final newline, 120 columns, four-space indent (two for JSON and YAML).
oxfmt reads it, so the indent is set in one place.

**File: `.oxfmtrc.json`**

```jsonc
{
    "$schema": "./node_modules/oxfmt/configuration_schema.json",
    // 120 columns for every file type, and the indent, come from .editorconfig too: keep the two in step.
    "printWidth": 120,
    "semi": false,
    "singleQuote": true,
    "trailingComma": "all",
    // Markdown is wrapped at the print width, not left one paragraph to a line. A table's row and a code block's line
    // cannot be wrapped and stay as written.
    "proseWrap": "always",
    // Imports sorted by path in groups, a blank line between: node's builtins, packages, the workspace's own
    // (`@cutaway/`), then relative paths, then stylesheets. Unused imports are removed by `pnpm fmt` too
    // (.oxlintrc.unused-imports.json).
    "sortImports": {
        "internalPattern": ["@cutaway/"],
        "groups": ["builtin", "external", ["internal", "subpath"], ["parent", "sibling", "index"], "style", "unknown"],
    },
    // The art kit is committed as its author ships it (D15), and the lockfile is pnpm's.
    "ignorePatterns": ["assets/**", "pnpm-lock.yaml"],
}
```

The format is canopy's (D18): 120 columns for every file type, single quotes, no semicolons, trailing commas, sorted
imports, and Markdown wrapped at the print width. The indent (four spaces; two for JSON and YAML) comes from
`.editorconfig`, which oxfmt reads and editors honor. `pnpm fmt` first removes unused imports, with oxlint and
`.oxlintrc.unused-imports.json`, so run it rather than tidying them by hand.

A formatter does not break a long string, and the lint fails on a line over 120 (editorconfig-checker): split the
string. A Markdown table's row, a code block's line and a long URL are the exceptions.

**File: `.githooks/pre-commit`**

```sh
#!/bin/sh
pnpm check
```

Enable it once per clone with `git config core.hooksPath .githooks`, and make the file executable. No hook library is
needed.

## Workspace packages

Every package is source-only. Nothing is compiled to a `dist` folder and nothing is published. A package is a folder
with a `package.json` whose `exports` points straight at TypeScript:

**File: `packages/core/package.json`**

```json
{
    "name": "@cutaway/core",
    "version": "0.0.0",
    "private": true,
    "type": "module",
    "sideEffects": false,
    "exports": {
        ".": "./src/index.ts"
    }
}
```

A package that uses a sibling or three says so:

**File: `packages/gfx/package.json`**

```json
{
    "name": "@cutaway/gfx",
    "version": "0.0.0",
    "private": true,
    "type": "module",
    "sideEffects": false,
    "exports": {
        ".": "./src/index.ts"
    },
    "dependencies": {
        "@cutaway/core": "workspace:*",
        "three": "0.187.0"
    }
}
```

Rules for packages:

- Sibling dependencies use `"workspace:*"`. pnpm links them from the workspace and never asks the registry for them.
- `three` is declared, with the exact same version, in every package that imports it. pnpm gives a package only what it
  declares, so an undeclared import does not resolve. What the root declares (Vite, Playwright, the types) every folder
  below it finds.
- Relative imports always include the `.ts` extension.
- Named exports only. One `src/index.ts` per package is the public surface.
- Tests sit next to the code as `*.test.ts`.
- Shader graphs written in TSL live in `*.tsl.ts` files. They get a slightly relaxed lint profile and are easy to find.

The app is the only package with scripts of its own:

**File: `apps/lab/package.json`**

```json
{
    "name": "@cutaway/lab",
    "version": "0.0.0",
    "private": true,
    "type": "module",
    "scripts": {
        "dev": "vite",
        "build": "vite build",
        "preview": "vite preview"
    },
    "dependencies": {
        "@cutaway/core": "workspace:*",
        "@cutaway/exhibit-hello-xray": "*",
        "@cutaway/exhibit-frozen-frustum": "*",
        "@cutaway/exhibit-the-conveyor": "*",
        "@cutaway/exhibit-hitch-hunter": "*",
        "@cutaway/gfx": "*",
        "@cutaway/kit": "*",
        "@cutaway/shell": "*",
        "@cutaway/spike-s3": "*",
        "@cutaway/stream": "*",
        "three": "0.187.0"
    }
}
```

**File: `apps/lab/vite.config.ts`**

```ts
import { appendFile, mkdir } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'

import { defineConfig, type Plugin } from 'vite'

const reportDir = fileURLToPath(new URL('../../.lab/', import.meta.url))

/** Dev only. Phones POST console output and perf reports here; agents read them from .lab/. */
function deviceBridge(): Plugin {
    return {
        name: 'cutaway-device-bridge',
        apply: 'serve',
        configureServer(server) {
            server.middlewares.use('/__lab/report', (req, res) => {
                const chunks: Buffer[] = []
                req.on('data', (chunk: Buffer) => chunks.push(chunk))
                req.on('end', () => {
                    const line = Buffer.concat(chunks).toString('utf8').replaceAll('\n', ' ')
                    void mkdir(reportDir, { recursive: true })
                        .then(() => appendFile(`${reportDir}device.ndjson`, `${line}\n`))
                        .then(() => res.writeHead(204).end())
                })
            })
        },
    }
}

export default defineConfig({
    base: './',
    plugins: [deviceBridge()],
    build: {
        target: 'es2023',
        sourcemap: true,
        // Two pages: the lab, and the S3 spike's measuring page (decision D20).
        rolldownOptions: {
            input: {
                main: fileURLToPath(new URL('./index.html', import.meta.url)),
                spike: fileURLToPath(new URL('./spike-s3.html', import.meta.url)),
            },
        },
    },
    worker: { format: 'es' },
    server: {
        host: true,
        allowedHosts: ['.ts.net', '.trycloudflare.com'],
    },
})
```

`base: "./"` makes the build independent of the path it is served from. `worker.format` is `es` because the decode
worker (`packages/stream/src/decode-worker.ts`) is a module worker; it is started with
`new Worker(new URL("./decode-worker.ts", import.meta.url), { type: "module" })`, which is the form Vite recognizes and
bundles. `allowedHosts` lets the dev server answer requests that arrive through a tunnel; Vite refuses unknown hostnames
otherwise.

The page-side half of the bridge lives in the shell package and is installed only in development
(`if (import.meta.env.DEV) installDeviceBridge()` in the app's entry file):

**File: `packages/shell/src/device-bridge.ts`**

```ts
/** Dev only. Forwards errors, warnings and reports from the page to the Vite dev server. */
export function report(kind: string, data: unknown): void {
    const body = JSON.stringify({ kind, t: Date.now(), ua: navigator.userAgent, data })
    navigator.sendBeacon('/__lab/report', body)
}

export function installDeviceBridge(): void {
    addEventListener('error', (event) => report('error', event.message))
    addEventListener('unhandledrejection', (event) => report('rejection', String(event.reason)))
    const warn = console.warn.bind(console)
    const error = console.error.bind(console)
    console.warn = (...args: unknown[]) => {
        report('warn', args.map(String))
        warn(...args)
    }
    console.error = (...args: unknown[]) => {
        report('error', args.map(String))
        error(...args)
    }
}
```

## Commands

| Command           | What it does                                                                                                  |
| ----------------- | ------------------------------------------------------------------------------------------------------------- |
| `pnpm dev`        | Bake, then the Vite dev server, visible on the local network                                                  |
| `pnpm bake`       | Write the kit, its LOD chains, the crowd, the chunked world and its tile tree into `apps/lab/public/baked/`   |
| `pnpm capture`    | Bake, then headless screenshots and checks into `.lab/captures/`                                              |
| `pnpm pass-check` | Bake, then the device pass driven headless: probes on WebGPU, the page on WebGL 2, `full` exhibits off screen |
| `pnpm clips`      | Bake, then film every exhibit's clip into `apps/lab/public/clips/` (committed); `--only meshlets` for one     |
| `pnpm og`         | Draw the link-preview card and the iOS icon into `apps/lab/public/` (committed)                               |
| `pnpm check`      | Format check, lint with type check, unit tests. The pre-commit gate                                           |
| `pnpm verify`     | `check` plus a production build. The CI gate                                                                  |
| `pnpm fmt`        | Remove unused imports, then format everything in place                                                        |
| `pnpm lint:fix`   | Apply safe lint fixes                                                                                         |
| `pnpm test`       | Unit tests only                                                                                               |
| `pnpm build`      | Bake, then a production build into `apps/lab/dist`                                                            |

Agents get terser linter output with `pnpm exec oxlint --type-aware --type-check -f agent`.

Three tools are run directly, after a bake: `node tools/journeys/src/report.ts` prints the simulated-journey tables kept
in E3.3's notes, `node tools/journeys/src/infinite.ts` prints the one in E3.6's, and `node tools/spike-s3/src/node.ts`
(or `browser.ts`, for a Chromium worker) reruns the payload-format benchmark of D20.

PyTorch is a development tool of one folder, `tools/referee`, with its own `uv` project and README. Its fixtures are
committed, so neither `pnpm test` nor CI needs it.

To pass a flag to Vite, run it in the app's folder (`cd apps/lab && pnpm exec vite --port 5173`), or add it to the
script: `pnpm dev --port 5173` reaches Vite. Leave out npm's `--` before the flag: pnpm would pass it on.

On the scratch workspace the whole lint-and-type-check pass took about 0.6 seconds. That is why there is no task runner
or build cache in this stack: there is nothing slow enough to cache yet.

## What the linter taught us

Found while testing this setup. Each one cost a failed run, so they are written down.

1. **Overrides replace, they do not merge.** When two `overrides` blocks match the same file and set the same rule, the
   later block wins outright. An early draft had a general "packages don't import exhibits" block after the headless
   block, which silently deleted the "no three in core" rule. The fix is the ordering above: general first, specific
   later, and each specific block restates the general restriction.
2. **`node:test` returns promises.** `test(...)` returns a promise, so `no-floating-promises` flags every test. It is
   switched off for `*.test.ts`.
3. **TSL trips one type-aware rule.** Node chains such as `buffer.element(i).assign(x)` raise
   `no-unsafe-class-instance-assignment`. That rule is off in `*.tsl.ts` and nowhere else.
4. **three's WebGPU renderer is promise-flavored.** In r187 the types for `setAnimationLoop` and `compute` return
   promises. Mark deliberate fire-and-forget calls with `void`.
5. **Type assertions are flagged.** `value as Narrower` fails `no-unsafe-type-assertion`. Write a type guard instead
   (`"device" in backend`, a `value is T` function). This is a feature: assertions are where agent-written code hides
   wrong guesses.
6. **A stylesheet import is allowed by pattern.** `import './style.css'` trips `import/no-unassigned-import`, so the
   rule allows `**/*.css` and nothing else.
7. **TypeScript checks returns, not the linter.** `consistent-return` wants a return after an exhaustive `switch`, which
   `switch-exhaustiveness-check` has already proved unreachable. The lint rule is off and `noImplicitReturns` in
   `tsconfig.json` does the job, since the compiler knows an exhaustive `switch`.
8. **Multiplying by a literal zero is an error.** `out[0 * STRIDE + i]` trips `oxc/erasing-op`. Name the offsets
   instead.
9. **Typed-array reads are `number | undefined`.** `noUncheckedIndexedAccess` applies to `Float32Array` too. Library
   code uses `?? 0`; `technique.ts` files use `!` and say why at the top, because a hot loop should read like the math.
10. **`await` wants a promise.** `await null`, the usual way to yield one microtask, is flagged twice over. Call a
    function that returns `Promise.resolve()` (`settle()` in `packages/stream/src/testing.ts`).
11. **`then` callbacks must return.** `promise/always-return` rejects `.then(() => { count += 1; })`. An `async`
    function with `await` reads better anyway and satisfies it.
12. **A worker's `postMessage` looks like a window's.** `unicorn/require-post-message-target-origin` fires on
    `worker.postMessage(data)`. A worker has no origin argument; the one call that trips it carries a suppression with
    that reason. Inside a worker, `postMessage(message, { transfer })` passes.
13. **Helpers that capture nothing must move out.** `unicorn/consistent-function-scoping` flags a function declared
    inside a test that uses none of the test's variables.
14. **`--type-check` reports compiler errors too.** `pnpm lint` is therefore the whole static gate.
    `pnpm exec tsc --noEmit` still works when you want a second opinion.
15. **An autofix can be wrong.** `unicorn/prefer-spread` rewrote a typed array's `.slice()` as `[...indices]`, an array
    of numbers where a `Uint16Array` was needed. The type check caught it. Read the diff `pnpm lint:fix` makes.
16. **The formatter and one rule disagree about hex.** oxfmt writes hex digits in lower case, so
    `unicorn/number-literal-case` is not on.
17. **A global is a `var`.** `unicorn/prefer-global-this` refuses `window.x`, and `globalThis.x` type-checks only when
    `x` is declared with `var` inside `declare global`. The one place that does it carries a suppression.
18. **Wrapped Markdown breaks a line-based reader.** The catalog test quotes sentences from `docs/EXHIBITS.md`; it
    collapses the document's whitespace first, because a sentence may now span a line break.

## Testing strategy

Three rings, cheapest first.

1. **Headless unit tests** (`node:test`). Everything in `core`, `sim` and `stream` runs in plain Node: frustum math, the
   chunk scheduler against a simulated network, flow fields. Thousands of simulated frames run in milliseconds:
   `packages/stream/src/journey.ts` flies a camera for minutes of simulated time in about a tenth of a second and counts
   holes, reloads and bytes over budget. This ring catches most logic errors and is where agents should spend most of
   their verification effort.
2. **Capture tests** (Playwright, from Phase 1). Each exhibit accepts `?shot=<name>`: it applies a fixed seed, camera
   and parameters, renders a fixed number of frames, then exposes a JSON blob of counters and sets a ready flag. The
   harness saves a screenshot and the counters. Assertions are on counts (instances drawn, chunks live, draw calls),
   never on milliseconds, because a headless GPU is not a phone.
3. **Device passes** (a human with a phone). Frame time, heat, memory and feel can only be judged on hardware. The
   device pass below measures every exhibit in one go. For one exhibit by hand, the HUD has a "send report" button that
   posts a perf snapshot through the device bridge into `.lab/device.ndjson`, where an agent can read it.

Spike S2 answered the Phase 1 question (full write-up in D13): headless Chromium offers a WebGPU adapter with
`--enable-unsafe-webgpu`, but on a machine without a GPU the device is lost as soon as a canvas presents, whatever flags
are added. three's WebGL 2 backend renders correctly in the same browser. So:

- `pnpm capture` bakes, then opens every shot listed in `tools/capture/src/shots.ts` with `?gl=1` at 960×540, waits for
  `window.cutawayProbe.ready`, saves a screenshot and the counters to `.lab/captures/`, and checks each counter against
  a range. It then opens each exhibit, goes back to the gallery, and fails if the kit's leak check warned.
- The run also drives the gallery's search at both viewports: `/` must focus it, `lod` must narrow the cards and include
  E2.6, a query with no match must show the empty state, and its button must bring every card back. The screenshots are
  `gallery-search.png` and `gallery-search-phone.png`.
- The same check then drives the gallery's section navigator: it must be hidden over the hero, mark exactly one section
  as the one being read, scroll to the wing whose entry is clicked and close, and close on Escape. The screenshots are
  `gallery-nav.png` and `gallery-nav-phone.png`.
- The first shot of each exhibit runs a second time as a phone: 390×844 in portrait, pixel ratio 2, touch on. Its files
  end in `-phone`. Counters there are checked against the shot's `phone` ranges, since counts change with the screen's
  shape.
- A check may say `samePixelsAs`: the shot's scene must match an earlier shot's, with at most so many pixels differing
  by more than a tolerance. The log line gives both the count of pixels that are not exactly equal and the count over
  the tolerance, and a picture of where they are is written beside the screenshots (D30). E6.4 and E2.1 use it to show
  that a technique changed the counters and not the picture.
- A check may list `pictures`: the exhibit's own off-screen targets, which it hands over through `shotPictures()` when
  the frame is held (D73). Each is saved as `<exhibit>-<shot>.<name>.png` and must not be blank, and a listed picture
  that does not arrive fails the shot. E5.5 hands over `three` and `raw`: the town as three drew it and as the raw
  WebGPU pass did.
- Every shot also fails on a blank canvas. The harness screenshots the canvas without the interface, shrinks it to 32×32
  in the page, and requires the brightest and darkest pixels to differ by at least 16 of 255. A lost device or a scene
  that drew nothing is one flat color.
- The harness asks for reduced motion, which turns off every CSS transition and animation. The canvas fades in when a
  scene first draws, and a screenshot must never catch it halfway.
- Each line of output carries the frame's draw calls and triangles from `renderer.info.render`, as the HUD shows them,
  and the measured contrast.
- `pnpm capture --only frustum` runs only the exhibits whose id contains `frustum`.
- `pnpm capture --only gallery` runs only the gallery search check.
- `pnpm capture --since origin/main` runs only the exhibits that the changes since that ref can reach (D86), counting
  uncommitted and untracked files. `tools/capture/src/affected.ts` reads the imports: a file in an exhibit's folder
  selects that exhibit; a shared file selects the exhibits whose code imports it, following the names asked of a
  package's `index.ts` and leaving out type-only imports; a file the app's boot, the bake or the harness loads selects
  them all, and so does a file it does not recognize. Documents, tests, lint settings and committed pictures select
  nothing. `shots.ts`, the catalog and the lockfile are compared with the base entry by entry, because every new exhibit
  touches all three. The gallery check runs when the app's own files or a catalog card changed. The run prints why each
  exhibit was chosen.
- `pnpm capture --shard 2/6` runs the second of six slices of the work, for jobs that run side by side (D87). The work
  is split by shot, not by exhibit: a shot's phone run stays with it, and a shot that is compared with an earlier one
  (`samePixelsAs`) stays with that one. Each exhibit's lifecycle check and the gallery check are pieces of their own. A
  slice writes `slice-2-of-6.json` beside its screenshots: each check's name, seconds and problems.
- `pnpm capture --plan 16` prints how many slices the work is worth, at most 16, aiming at four minutes a slice, and
  stops. `--list` prints the exhibits that would run and stops. Both combine with `--since`, `--only` and `--shard`.
- `node tools/capture/src/merge.ts 6 <folder>` merges the slices of one run: it reads every `slice-*-of-6.json` under
  the folder, prints one report (each problem, minutes a slice, the slowest checks), and fails if any check failed or
  any of the six slices left no file.
- `pnpm capture --thumbs` also rewrites the gallery thumbnails in `apps/lab/public/thumbs/`, which are committed.
- `pnpm capture --webgpu` uses the WebGPU backend, for a machine with a real GPU.
- A `full` exhibit cannot run on WebGL 2, so its shots run on WebGPU with `?offscreen=1` (D52): the renderer draws into
  an off-screen target and never presents, which the software adapter survives, and the held frame is read back and
  painted into a 2D canvas over the real one, so the screenshot, the blank check and the counters are what they are for
  every other shot. The log line says `webgpu, off screen`. `pnpm capture --offscreen` runs every shot that way. It
  works on a GitHub-hosted runner too (D52).
- Indirect draws are not in `renderer.info` (three r187 counts only direct draws), so an exhibit that draws indirectly
  reports its own counts beside `drawCalls` and `triangles`.
- An exhibit whose content arrives asynchronously implements `shotReady()`; the harness holds the frame only once the
  frame count is reached and that returns true. The streaming exhibits use it to wait until every wanted chunk is live.
  Their shots also run on a pretend upload clock, so the counts repeat from run to run.
- A software renderer needs most of a second per frame for the town, so shots render about a dozen frames. Each shot's
  frame count is in its exhibit's `shots` table. The whole run, ten shots and two leak checks, takes about 100 seconds
  on the agents' cloud machine.

### Clips

`pnpm clips` films the gallery's short clips: each exhibit's `clip` (the hook, then the reveal, five to eight seconds),
declared beside its shots. The page runs in hero mode with `?clip=1`, one fixed step of 1/24 s per frame, and holds each
frame until the harness has screenshotted it, so the film is the same however slowly the software renderer draws. A
second page encodes the frames to H.264 with the browser's own WebCodecs encoder, drawing the headline number in a
corner, and `tools/capture/src/mp4.ts` boxes them into an MP4 (tested in `mp4.test.ts`). Nothing is installed for this;
why is D60. The files are committed, like the thumbnails: refilm an exhibit after changing what its hook or reveal
shows. The whole set took about forty minutes on the agents' cloud machine; the `full` exhibits are the slow ones.

An exhibit that opens a wing of the gallery (`WING_INTROS` in `apps/lab/src/landing.ts`) is filmed twice: for its card
at 640 by 360, and for the wing at 960 by 540 into `clips/wing/`, drawn at twice the page's size and scaled down, with
the encoder held to finer quantizers. `pnpm clips --wings` films only those; give a wing a different exhibit and its
film has to be made. What the encoder does with a bit rate, and why the two films are encoded differently, is D75.

This is how an agent checks its own work: it cannot see the canvas, so it runs the capture and then opens the PNGs. Why
this and not a scene-inspection MCP server is D19.

Useful URL switches while testing by hand: `?gl=1` forces the WebGL 2 backend, `?tier=basic` does the same and is how to
preview the `basic` tier, `?tier=none` shows what a device with no usable renderer sees, and `?offscreen=1` draws on
WebGPU without ever presenting (a capture's held frame is then painted from a read-back; otherwise the canvas stays
empty).

## The device pass

`/?pass` is a page that measures a device with one tap (D41). Open it on the phone, check the device's name in the box,
tap Start, and put the phone down with the tab in front. On the live site that is `https://cutaway.eddie.land/?pass`; a
pull request's preview URL works the same way.

What it does, in order, and how long it takes:

| Step                | What                                                                                                                                                                                                                                                   | Time  |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----- |
| Facts               | Backend, tier, adapter, features and limits, screen, pixel ratio, refresh rate, cores                                                                                                                                                                  | 1 s   |
| Probes (S1, S4, S5) | Compute with a buffer read back; a compute-written indirect draw, read back; the GPU culler against the CPU's frustum test; a depth pyramid built by compute; 4,096 learning cars driven against script, then timed (LEARNING.md). Pass, fail or error | 2 s   |
| Rays (SR1, SR2)     | Track R's spikes, with the probes and needing no compute: three walks in the fragment stage against script, on this backend and on WebGL 2; then a million rays, timed                                                                                 | 5 s   |
| Every exhibit       | Its first capture shot's state: 3 s of warm-up, then 10 s measured, every pass timed. Thirty exhibits                                                                                                                                                  | 7 min |
| Compute states      | On a `full` device, the GPU path of an exhibit whose first shot is its script path: E4.2's and E8.1's `gpu`                                                                                                                                            | 15 s  |
| Rays again (SR2)    | The million rays once the exhibits are measured, and once more after the soak                                                                                                                                                                          | 2 s   |
| Soak (S0)           | E3.3 playing itself for five minutes; the first and last half minute compared                                                                                                                                                                          | 5 min |
| Summary             | A table on screen, and one button: Copy as Markdown                                                                                                                                                                                                    |       |

About thirteen minutes in all. The screen is asked to stay on; the tab must stay in front.

Where the Markdown goes. It is laid out by destination:

- **Device** is a table for the README's list of reference devices.
- **Spikes** is four lines to paste under S0 and S1 in Phase 0 of the roadmap, and S4 and S5 in Phase 4; then a line for
  each of the Rays track's probes (SR1, SR2) and each guided step (SW1, SW3), for Track R and Track W2.
- **Measurements** has one row per exhibit, under a heading that names the file: paste each into the Measurements table
  of that exhibit's `NOTES.md`. The columns are the template's.
- **Passes** is one row per exhibit: each pass's median and 95th-percentile milliseconds, largest first, and whether
  they came from the GPU's timestamp queries or are the CPU's time to submit (D57).
- **Budgets** is one table of every exhibit against the frame budget, for calibrating the table in ARCHITECTURE.

Then run `pnpm fmt`, which wraps the pasted lines.

Switches, all optional: `?pass=probes` runs the facts and the probes only, in a second; `&only=flow` measures the
exhibits whose id contains `flow`, and `&only=meshlets,lights,engine` those whose id contains any item of the list;
`&warm=3&measure=10` are the seconds per exhibit; `&soak=600&soakx=horizon` are the soak's seconds (0 for none) and
exhibit; `&device=Pixel+8` names the device; `&auto=1` starts without the tap. On the dev server the whole report is
also appended to `.lab/device.ndjson`.

**Only what still waits for a phone: `/?pass&pending=1`.** The build reads the repository when it starts
(`pendingPhoneJobs` in `apps/lab/vite.config.ts`) and writes two lists into the page: the exhibits whose `NOTES.md` has
no row from a device pass in its Measurements table (a row whose notes begin "Device pass" and a date), and the spikes
the roadmap has not ticked. With `&pending=1` the pass measures only those exhibits, and it begins with a guided step
for each pending spike that needs a hand:

| Spike | Opens                                | Asks, by tap                                                        |
| ----- | ------------------------------------ | ------------------------------------------------------------------- |
| SW3   | E3.6 with `dig=1`: a tap marks a dig | Can the steering thumb dig without stopping the walk; did taps land |
| SW1   | E6.3                                 | Did each hole appear within a frame or two                          |

A guided step shows a card at the top of the screen over the live exhibit, with one Done button, then each question with
Yes and No. The answers, the seconds spent, how long the exhibit took to arrive and its counters at the end go into the
Markdown as one line a spike, under Spikes. `&guide=0` skips them. Pasting a row into an exhibit's notes, or ticking a
spike, takes it off the list at the next build, so the same address always means "what is left".

A traced exhibit (E5.6 to E5.9) is measured twice: in its first shot, which is the picture settled and traces nothing,
and in its `moving` shot, where the camera turns so that every frame traces at the size the ray budget gives that device
(D80). The second row is the one that says what the rays cost.

If the tab dies part-way, opening `/?pass` again offers "Show the last run": everything measured before it died, marked
as interrupted. A soak that did not finish is a result.

`pnpm pass-check` is the headless check of the page itself. It cannot say anything about a phone. It proves that the
five probes and the Rays track's seven (SR1 on both backends, SR2 cold) run and pass on Chromium's software WebGPU
adapter, that on WebGL 2 every `basic` exhibit mounts in its shot's state, reports frames and counters and unmounts, the
soak runs, and the Markdown is produced (in `.lab/captures/pass-*.md`, with a screenshot of the summary), and that every
`full` exhibit, which WebGL 2 skips, is measured by a third run on WebGPU drawn off screen (`&needs=full&offscreen=1`).
A fourth run is `&pending=1` with a thumb: Playwright taps the canvas, Done and an answer to each question, and the run
must record a dig (while SW3 is pending) and measure something. With no spike left pending there is no card, and the run
only has to measure. `pnpm pass-check --pending` runs that one alone, in half a minute. The whole check takes about six
minutes on a machine with a GPU's worth of cores; on a slow software renderer the third run can report "content had not
all arrived after 60 s" for an exhibit measured straight after E2.5, whose frames the GPU is still working through.

## The phone loop

WebGPU only exists on secure origins. A phone loading `http://192.168.x.x:5173` will not get it. Two ways around that:

- **While developing:** run `pnpm dev`, then expose the port over HTTPS with `tailscale serve 5173` or
  `cloudflared tunnel --url http://localhost:5173`. Open the resulting URL on the phone. Hot reload works through the
  tunnel.
- **For sharing:** a pull request gets a Vercel preview URL when it is given the label `preview`, and `main` is live at
  `cutaway.eddie.land`. Both are HTTPS.

Seeing what the phone is doing:

- The device bridge above writes every warning, error and perf report from the phone to `.lab/device.ndjson`. This needs
  no cable and is the channel agents use.
- For a real debugger, Safari's Web Inspector (needs a Mac) covers iOS and `chrome://inspect` covers Android.

## CI and deploy

GitHub Actions checks every pull request and every push to `main`. Vercel builds and hosts the site: `main` is
production at `cutaway.eddie.land`, and a pull request gets a preview URL when it is given the label `preview` (D93).
Each preview is a real HTTPS deployment, so you can open a PR's exhibit on a phone before merging.

**File: `.github/workflows/ci.yml`**

```yaml
name: ci

on:
    push:
        branches: [main]
    pull_request:

permissions:
    contents: read

concurrency:
    group: ci-${{ github.ref }}
    cancel-in-progress: true

jobs:
    verify:
        runs-on: ubuntu-latest
        steps:
            - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1
              with:
                  persist-credentials: false
            # Installs the pnpm that package.json's packageManager names.
            - uses: pnpm/action-setup@73e46992e05b19abd31f2f3c20e0e7370d762115 # v6.1.1
            - uses: actions/setup-node@949feb2413d6458794dcd2491c4babbbce0c15c1 # v7.1.0
              with:
                  node-version-file: .node-version
                  cache: pnpm
            # The lint runs editorconfig-checker, actionlint and zizmor through uvx (docs/TOOLING.md).
            - uses: astral-sh/setup-uv@68559e99cc807c1eb7e9238fd43a15bba460eec2 # v10.3.3
            - run: pnpm install --frozen-lockfile
            - run: pnpm verify
```

**File: `vercel.json`**

```json
{
    "$schema": "https://openapi.vercel.sh/vercel.json",
    "framework": null,
    "installCommand": "pnpm install --frozen-lockfile",
    "buildCommand": "pnpm build",
    "outputDirectory": "apps/lab/dist",
    "headers": [
        {
            "source": "/assets/(.*)",
            "headers": [{ "key": "Cache-Control", "value": "public, max-age=31536000, immutable" }]
        },
        {
            "source": "/baked/world-(.*)/(.*)",
            "headers": [{ "key": "Cache-Control", "value": "public, max-age=31536000, immutable" }]
        },
        {
            "source": "/baked/hlod-(.*)/(.*)",
            "headers": [{ "key": "Cache-Control", "value": "public, max-age=31536000, immutable" }]
        }
    ]
}
```

Vite puts content-hashed file names in `assets/`, so those files can be cached forever. The bake names the world's
directory after a hash of its chunks and the tile tree's after a hash of its tiles, so they can be too. Everything else
gets Vercel's defaults. The second and third header rules have not been checked against a deployment.

The workflow in the repository adds a second, non-blocking `capture` job to this one, which runs the capture tests on
the WebGL 2 backend. It passed on its first run on a hosted runner; make it blocking once it has done so a few more
times. It is three jobs (D86, D87). `capture-plan` asks `--plan` how many slices the work is worth, up to `MAX_SLICES`
in the workflow, which is the number to raise for more hardware. `capture-slice` is a matrix of that many jobs, each
with `--shard n/m`. `capture` downloads what the slices left, merges it with `merge.ts` into one report on the run's
summary page and one `captures` artifact, and is the one result to read: red if any check failed or a slice went
missing. On a pull request the plan and the slices also pass `--since HEAD^1`, which is `main`, since the checkout is
the pull request's merge into it: only the exhibits the change can reach are captured, in as few slices as that takes,
and none at all for a change that reaches nothing. A push to `main` captures everything.

Vercel's production build of `main` succeeded with `vercel.json` as shown. Its `buildCommand` works unchanged because
`pnpm build` bakes first. The lab routes with query strings (`?x=…`), not paths, so no rewrites are needed. `.vercel/`,
which `vercel link` creates, is ignored by git.

One-time setup, done by the human in Phase 0:

- Import the repository into Vercel and leave the root directory at the repository root. `vercel.json` supplies the
  commands.
- In the Vercel project settings, choose the newest Node version Vercel offers, as long as it is 22.18 or later.
- Add the `cutaway.eddie.land` domain and its DNS record.
- Decide whether preview deployments should require a Vercel login. If they do, a phone has to be signed in to Vercel to
  open them.
- Turn on Web Analytics for the project (Analytics tab, Enable). The build already adds the script on Vercel and nowhere
  else (D33); until this is on, that script is a 404 on the deployed site.

**Cross-origin isolation is off.** Vercel could send the two headers that enable `SharedArrayBuffer`, but the embedder
policy also blocks any cross-origin file that is not served with permission headers. Workers exchange transferable
buffers instead (see D11). Turning isolation on is a single `headers` entry, so it waits until an exhibit actually needs
shared memory.

## Dependency policy

The default answer to "should we add a package" is no. The project exists to learn how these systems work, and its
dependency list is short enough to audit by eye.

A new dependency needs an entry in [DECISIONS.md](./DECISIONS.md) that answers three questions: what it replaces,
roughly how many lines it would take to write the needed part here, and what it costs in download size if it ships to
the phone. Then:

- Install with an exact version (`savePrefix` does this).
- Runtime dependencies are added to the specific package that imports them, never the root.
- Things that ship inside three (`three/addons/*`, including the Basis transcoder, the meshopt decoder, simplifier and
  clusterizer, and a KTX2 parser) count as part of three, not as new dependencies.

Explicitly not needed: a UI framework, a GUI-panel library, a stats widget, a tweening library, a physics engine, a
state manager, a git-hooks package, a task runner.

## Upgrading three

three's WebGPU renderer and TSL are still moving. APIs get renamed between releases (r183 renamed the post-processing
entry point, for example), so an upgrade is a deliberate task, not a routine bump.

1. Read the release notes and migration guide for every release being skipped.
2. Change the version in every `package.json` that lists `three`, and `@types/three` at the root, in one commit.
3. Run `pnpm verify`, then the capture tests, then one device pass on the reference phone.
4. Note any behavior change in the affected exhibit's `NOTES.md`.

Upgrade when an exhibit needs something newer or a device bug is fixed upstream. Otherwise stay put.
