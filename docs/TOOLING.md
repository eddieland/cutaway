# Tooling

How to go from an empty repository to a linted, tested, deployed workspace, and how to work in it day to day.

**What was tested.** The config files on this page were assembled into a scratch workspace with a few sample packages and run on 2026-11-30: `npm run verify` passed on Node 22.23 with npm 10.9, and a clean install with the `.npmrc` below passed under npm 12.2. Phase 0 then created the real workspace from them on Node 26.13 with npm 11.20, where `npm run verify` and `npm run capture` pass. The CI workflow has since passed on a pull request, and Vercel has built and deployed `main` from `vercel.json` unchanged. Pull requests get preview deployments, and the human has opened the site on a phone. The phone tunnel has **not** been confirmed; where this page differs from the scratch version, the difference is called out. Phase 3 added three workspaces (`packages/stream`, `tools/journeys`, `tools/spike-s3`), a second page to the Vite build and a worker; `npm run verify` and `npm run capture` pass with them.

## Stack

| Concern             | Choice                    | Pinned              | Why this one                                                    |
| ------------------- | ------------------------- | ------------------- | --------------------------------------------------------------- |
| Runtime             | Node.js                   | 26 LTS, floor 22.18 | Runs `.ts` files directly; has a built-in test runner           |
| Packages            | npm workspaces            | npm 11.10 or newer  | Already installed; one runtime dependency does not need more    |
| Language            | TypeScript                | 7.0.2               | Native compiler; the type check takes well under a second here  |
| Dev server, bundler | Vite                      | 8.4.0               | Hot reload, one lazy chunk per exhibit                          |
| Lint and type check | oxlint + oxlint-tsgolint  | 1.95.0, 7.0.2009    | One command reports lint, type-aware rules, and compiler errors |
| Format              | oxfmt                     | 0.80.0              | Same toolchain; also formats JSON and Markdown                  |
| Unit tests          | `node:test`               | built in            | No dependency                                                   |
| Engine              | three                     | 0.187.0 (r187)      | The one runtime dependency                                      |
| Types               | @types/three, @types/node | 0.187.0, 26.6.11    | Needed by the type check                                        |
| Browser capture     | Playwright                | 1.63.0              | Lets an agent see what it built                                 |

That is one runtime dependency and eight dev dependencies. Playwright is pinned to 1.63.0 rather than the newest release because that is the version whose Chromium build the agents' cloud machines ship; bump it together with that image. The reasoning behind each choice, and what was rejected, is in [DECISIONS.md](./DECISIONS.md).

## Prerequisites

- Node 26 LTS. Anything from 22.18 up works, because that is where running TypeScript without flags became the default.
- npm 11.10 or newer, for the `min-release-age` setting. npm 12 additionally blocks dependency install scripts by default.
- git.
- For testing on a phone: Tailscale or cloudflared (either gives you an HTTPS URL without adding a package).

## Root files

**File: `package.json`**

```json
{
  "name": "cutaway",
  "private": true,
  "workspaces": ["packages/*", "exhibits/*", "apps/*", "tools/*"],
  "type": "module",
  "scripts": {
    "bake": "node tools/bake/src/bake.ts",
    "dev": "npm run bake && npm run dev -w @cutaway/lab",
    "build": "npm run bake && npm run build -w @cutaway/lab",
    "preview": "npm run preview -w @cutaway/lab",
    "fmt": "oxfmt",
    "fmt:check": "oxfmt --check",
    "lint": "oxlint --type-aware --type-check",
    "lint:fix": "oxlint --type-aware --fix",
    "test": "node --test --test-reporter=dot \"{packages,exhibits,tools}/*/src/**/*.test.ts\"",
    "check": "npm run fmt:check && npm run lint && npm test",
    "verify": "npm run check && npm run build",
    "capture": "node tools/capture/src/capture.ts"
  },
  "devDependencies": {
    "@types/node": "26.6.11",
    "@types/three": "0.187.0",
    "oxfmt": "0.80.0",
    "oxlint": "1.95.0",
    "oxlint-tsgolint": "7.0.2009",
    "playwright": "1.63.0",
    "typescript": "7.0.2",
    "vite": "8.4.0"
  },
  "engines": {
    "node": ">=22.18"
  }
}
```

After creating the files on this page, run `npm run fmt` once before the first commit. oxfmt has its own layout for `package.json` (it orders some keys and expands the `workspaces` array), so the committed file will differ slightly from the block above.

**File: `.npmrc`**

```ini
ignore-scripts=true
min-release-age=3
save-exact=true
engine-strict=true
```

`ignore-scripts` stops dependencies from running code at install time. It also skips this repo's own `pre*` and `post*` script hooks, so don't rely on those. `min-release-age` refuses versions published less than three days ago, a cooldown that gives a hijacked release time to be noticed and pulled. To take an urgent fix sooner, pass `--min-release-age 0` for that one install.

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

Keep it in place before the first lint run: with no ignore file present, oxlint walked into `node_modules` and produced megabytes of output.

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
    "verbatimModuleSyntax": true,
    "erasableSyntaxOnly": true,
    "isolatedModules": true,
    "skipLibCheck": true,
    "types": ["node", "vite/client"]
  },
  "include": [
    "packages/*/src",
    "exhibits/*/src",
    "apps/*/src",
    "apps/*/vite.config.ts",
    "tools/*/src"
  ]
}
```

One config for the whole repository. Three settings carry the design:

- `erasableSyntaxOnly` forbids the TypeScript features that need a compiler to produce JavaScript (enums, namespaces, constructor parameter properties). What remains can be run by Node after it simply deletes the types.
- `allowImportingTsExtensions` with `noEmit` lets every import name its real file, `./frustum.ts`. Node requires that; Vite accepts it.
- `verbatimModuleSyntax` makes `import type` explicit, so type-only imports vanish cleanly.

WebGPU types such as `GPUDevice` come from TypeScript's own DOM library. No `@webgpu/types` package is needed.

**File: `.oxlintrc.json`**

```json
{
  "$schema": "./node_modules/oxlint/configuration_schema.json",
  "plugins": ["typescript", "unicorn", "oxc", "import", "promise"],
  "categories": {
    "correctness": "error",
    "suspicious": "error",
    "perf": "error"
  },
  "env": {
    "builtin": true,
    "browser": true
  },
  "ignorePatterns": ["**/dist/**", "apps/lab/public/**"],
  "rules": {
    "eqeqeq": "error",
    "no-console": ["error", { "allow": ["warn", "error"] }],
    "import/no-cycle": "error",
    "import/no-default-export": "error",
    "typescript/no-explicit-any": "error",
    "typescript/consistent-type-imports": "error",
    "typescript/no-floating-promises": "error",
    "typescript/no-misused-promises": "error",
    "typescript/switch-exhaustiveness-check": "error"
  },
  "overrides": [
    {
      "files": ["packages/**"],
      "rules": {
        "no-restricted-imports": [
          "error",
          {
            "patterns": [
              {
                "group": ["@cutaway/exhibit-*", "@cutaway/lab"],
                "message": "Layer rule: packages never import exhibits or the app."
              }
            ]
          }
        ]
      }
    },
    {
      "files": ["packages/shell/**"],
      "rules": {
        "no-restricted-imports": [
          "error",
          {
            "patterns": [
              {
                "group": ["@cutaway/exhibit-*", "@cutaway/lab", "@cutaway/kit", "@cutaway/gfx"],
                "message": "Layer rule: shell is the DOM layer. It sits below kit and beside gfx."
              },
              {
                "group": ["three", "three/*"],
                "message": "Layer rule: shell never touches three. Pass plain data across the boundary."
              }
            ]
          }
        ]
      }
    },
    {
      "files": ["packages/core/**", "packages/sim/**", "packages/stream/**"],
      "rules": {
        "no-restricted-imports": [
          "error",
          {
            "patterns": [
              {
                "group": [
                  "@cutaway/exhibit-*",
                  "@cutaway/lab",
                  "@cutaway/kit",
                  "@cutaway/gfx",
                  "@cutaway/shell"
                ],
                "message": "Layer rule: headless packages import only other headless packages."
              },
              {
                "group": ["three", "three/*"],
                "message": "Layer rule: core, sim and stream run in plain Node. Only gfx, kit and exhibits import three."
              }
            ]
          }
        ],
        "no-restricted-globals": ["error", "window", "document", "navigator"]
      }
    },
    {
      "files": ["**/*.tsl.ts"],
      "rules": {
        "typescript/no-unsafe-class-instance-assignment": "off"
      }
    },
    {
      "files": ["**/*.config.ts"],
      "rules": {
        "import/no-default-export": "off"
      }
    },
    {
      "files": ["**/*.test.ts", "tools/**"],
      "env": {
        "node": true
      },
      "rules": {
        "no-console": "off",
        "typescript/no-floating-promises": "off"
      }
    }
  ]
}
```

The `overrides` are where the architecture is enforced. See "What the linter taught us" below before editing them.

**File: `.oxfmtrc.json`**

```json
{
  "$schema": "./node_modules/oxfmt/configuration_schema.json",
  "printWidth": 100
}
```

**File: `.githooks/pre-commit`**

```sh
#!/bin/sh
npm run check
```

Enable it once per clone with `git config core.hooksPath .githooks`, and make the file executable. No hook library is needed.

## Workspace packages

Every package is source-only. Nothing is compiled to a `dist` folder and nothing is published. A package is a folder with a `package.json` whose `exports` points straight at TypeScript:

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
    "@cutaway/core": "*",
    "three": "0.187.0"
  }
}
```

Rules for packages:

- Sibling dependencies use `"*"`. npm links them from the workspace.
- `three` is declared, with the exact same version, in every package that imports it. npm hoists everything into one `node_modules`, so an undeclared import would still resolve; the lint layer rules are what actually stop it.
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
    "@cutaway/core": "*",
    "@cutaway/exhibit-00-hello-xray": "*",
    "@cutaway/exhibit-02-frozen-frustum": "*",
    "@cutaway/exhibit-12-the-conveyor": "*",
    "@cutaway/exhibit-13-hitch-hunter": "*",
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
import { appendFile, mkdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { defineConfig, type Plugin } from "vite";

const reportDir = fileURLToPath(new URL("../../.lab/", import.meta.url));

/** Dev only. Phones POST console output and perf reports here; agents read them from .lab/. */
function deviceBridge(): Plugin {
  return {
    name: "cutaway-device-bridge",
    apply: "serve",
    configureServer(server) {
      server.middlewares.use("/__lab/report", (req, res) => {
        const chunks: Buffer[] = [];
        req.on("data", (chunk: Buffer) => chunks.push(chunk));
        req.on("end", () => {
          const line = Buffer.concat(chunks).toString("utf8").replaceAll("\n", " ");
          void mkdir(reportDir, { recursive: true })
            .then(() => appendFile(`${reportDir}device.ndjson`, `${line}\n`))
            .then(() => res.writeHead(204).end());
        });
      });
    },
  };
}

export default defineConfig({
  base: "./",
  plugins: [deviceBridge()],
  build: {
    target: "es2023",
    sourcemap: true,
    // Two pages: the lab, and the S3 spike's measuring page (decision D17).
    rolldownOptions: {
      input: {
        main: fileURLToPath(new URL("./index.html", import.meta.url)),
        spike: fileURLToPath(new URL("./spike-s3.html", import.meta.url)),
      },
    },
  },
  worker: { format: "es" },
  server: {
    host: true,
    allowedHosts: [".ts.net", ".trycloudflare.com"],
  },
});
```

`base: "./"` makes the build independent of the path it is served from. `worker.format` is `es` because the decode worker (`packages/stream/src/decode-worker.ts`) is a module worker; it is started with `new Worker(new URL("./decode-worker.ts", import.meta.url), { type: "module" })`, which is the form Vite recognises and bundles. `allowedHosts` lets the dev server answer requests that arrive through a tunnel; Vite refuses unknown hostnames otherwise.

The page-side half of the bridge lives in the shell package and is installed only in development (`if (import.meta.env.DEV) installDeviceBridge()` in the app's entry file):

**File: `packages/shell/src/device-bridge.ts`**

```ts
/** Dev only. Forwards errors, warnings and reports from the page to the Vite dev server. */
export function report(kind: string, data: unknown): void {
  const body = JSON.stringify({ kind, t: Date.now(), ua: navigator.userAgent, data });
  navigator.sendBeacon("/__lab/report", body);
}

export function installDeviceBridge(): void {
  addEventListener("error", (event) => report("error", event.message));
  addEventListener("unhandledrejection", (event) => report("rejection", String(event.reason)));
  const warn = console.warn.bind(console);
  const error = console.error.bind(console);
  console.warn = (...args: unknown[]) => {
    report("warn", args.map(String));
    warn(...args);
  };
  console.error = (...args: unknown[]) => {
    report("error", args.map(String));
    error(...args);
  };
}
```

## Commands

| Command            | What it does                                                                                   |
| ------------------ | ---------------------------------------------------------------------------------------------- |
| `npm run dev`      | Bake, then the Vite dev server, visible on the local network                                   |
| `npm run bake`     | Write the kit's mesh table and the chunked world into `apps/lab/public/baked/` (D16, D17, D19) |
| `npm run capture`  | Headless screenshots and counter checks into `.lab/captures/`                                  |
| `npm run check`    | Format check, lint with type check, unit tests. The pre-commit gate                            |
| `npm run verify`   | `check` plus a production build. The CI gate                                                   |
| `npm run fmt`      | Format everything in place                                                                     |
| `npm run lint:fix` | Apply safe lint fixes                                                                          |
| `npm test`         | Unit tests only                                                                                |
| `npm run build`    | Bake, then a production build into `apps/lab/dist`                                             |

Agents get terser linter output with `npx oxlint --type-aware --type-check -f agent`.

Two tools are run directly, after a bake: `node tools/journeys/src/report.ts` prints the simulated-journey tables kept in E12's notes, and `node tools/spike-s3/src/node.ts` (or `browser.ts`, for a Chromium worker) reruns the payload-format benchmark of D17.

To pass a flag to Vite, run it in the app's folder (`cd apps/lab && npx vite --port 5173`). `npm run dev -- --port 5173` goes through two layers of `npm run`, and Vite receives `5173` as its root directory.

On the scratch workspace the whole lint-and-type-check pass took about 0.6 seconds. That is why there is no task runner or build cache in this stack: there is nothing slow enough to cache yet.

## What the linter taught us

Found while testing this setup. Each one cost a failed run, so they are written down.

1. **Overrides replace, they do not merge.** When two `overrides` blocks match the same file and set the same rule, the later block wins outright. An early draft had a general "packages don't import exhibits" block after the headless block, which silently deleted the "no three in core" rule. The fix is the ordering above: general first, specific later, and each specific block restates the general restriction.
2. **`node:test` returns promises.** `test(...)` returns a promise, so `no-floating-promises` flags every test. It is switched off for `*.test.ts`.
3. **TSL trips one type-aware rule.** Node chains such as `buffer.element(i).assign(x)` raise `no-unsafe-class-instance-assignment`. That rule is off in `*.tsl.ts` and nowhere else.
4. **three's WebGPU renderer is promise-flavoured.** In r187 the types for `setAnimationLoop` and `compute` return promises. Mark deliberate fire-and-forget calls with `void`.
5. **Type assertions are flagged.** `value as Narrower` fails `no-unsafe-type-assertion`. Write a type guard instead (`"device" in backend`, a `value is T` function). This is a feature: assertions are where agent-written code hides wrong guesses.
6. **A stylesheet import needs a suppression.** `import "./style.css"` trips `import/no-unassigned-import`. The one place it happens (the app's entry) carries an inline suppression with its reason.
7. **Two rules disagree about `switch`.** `consistent-return` wants a return after an exhaustive `switch`; `switch-exhaustiveness-check` rejects a `default` that hides a missing case. An `if` chain that ends in a plain `return` satisfies both.
8. **Multiplying by a literal zero is an error.** `out[0 * STRIDE + i]` trips `oxc/erasing-op`. Name the offsets instead.
9. **Typed-array reads are `number | undefined`.** `noUncheckedIndexedAccess` applies to `Float32Array` too. Library code uses `?? 0`; `technique.ts` files use `!` and say why at the top, because a hot loop should read like the maths.
10. **`await` wants a promise.** `await null`, the usual way to yield one microtask, is flagged twice over. Call a function that returns `Promise.resolve()` (`settle()` in `packages/stream/src/testing.ts`).
11. **`then` callbacks must return.** `promise/always-return` rejects `.then(() => { count += 1; })`. An `async` function with `await` reads better anyway and satisfies it.
12. **A worker's `postMessage` looks like a window's.** `unicorn/require-post-message-target-origin` fires on `worker.postMessage(data)`. A worker has no origin argument; the one call that trips it carries a suppression with that reason. Inside a worker, `postMessage(message, { transfer })` passes.
13. **Helpers that capture nothing must move out.** `unicorn/consistent-function-scoping` flags a function declared inside a test that uses none of the test's variables.
14. **`--type-check` reports compiler errors too.** `npm run lint` is therefore the whole static gate. `npx tsc --noEmit` still works when you want a second opinion.

## Testing strategy

Three rings, cheapest first.

1. **Headless unit tests** (`node:test`). Everything in `core`, `sim` and `stream` runs in plain Node: frustum maths, the chunk scheduler against a simulated network, flow fields. Thousands of simulated frames run in milliseconds: `packages/stream/src/journey.ts` flies a camera for minutes of simulated time in about a tenth of a second and counts holes, reloads and bytes over budget. This ring catches most logic errors and is where agents should spend most of their verification effort.
2. **Capture tests** (Playwright, from Phase 1). Each exhibit accepts `?shot=<name>`: it applies a fixed seed, camera and parameters, renders a fixed number of frames, then exposes a JSON blob of counters and sets a ready flag. The harness saves a screenshot and the counters. Assertions are on counts (instances drawn, chunks live, draw calls), never on milliseconds, because a headless GPU is not a phone.
3. **Device passes** (a human with a phone). Frame time, heat, memory and feel can only be judged on hardware. The HUD has a "send report" button that posts a perf snapshot through the device bridge into `.lab/device.ndjson`, where an agent can read it.

Spike S2 answered the Phase 1 question (full write-up in D13): headless Chromium offers a WebGPU adapter with `--enable-unsafe-webgpu`, but on a machine without a GPU the device is lost as soon as a canvas presents, whatever flags are added. three's WebGL 2 backend renders correctly in the same browser. So:

- `npm run capture` opens every shot listed in `tools/capture/src/shots.ts` with `?gl=1`, waits for `window.cutawayProbe.ready`, saves a screenshot and the counters to `.lab/captures/`, and checks each counter against a range. It then opens each exhibit, goes back to the gallery, and fails if the kit's leak check warned.
- `npm run capture -- --thumbs` also rewrites the gallery thumbnails in `apps/lab/public/thumbs/`, which are committed.
- `npm run capture -- --webgpu` uses the WebGPU backend, for a machine with a real GPU.
- `npm run capture -- --only=12` runs only the exhibits whose id contains `12`.
- An exhibit whose content arrives asynchronously implements `shotReady()`; the harness holds the frame only once the frame count is reached and that returns true. The streaming exhibits use it to wait until every wanted chunk is live. Their shots also run on a pretend upload clock, so the counts repeat from run to run.
- A software renderer needs most of a second per frame for the town, so shots render about a dozen frames. Each shot's frame count is in its exhibit's `shots` table.

Useful URL switches while testing by hand: `?gl=1` forces the WebGL 2 backend, `?tier=basic` does the same and is how to preview the `basic` tier, and `?tier=none` shows what a device with no usable renderer sees.

## The phone loop

WebGPU only exists on secure origins. A phone loading `http://192.168.x.x:5173` will not get it. Two ways around that:

- **While developing:** run `npm run dev`, then expose the port over HTTPS with `tailscale serve 5173` or `cloudflared tunnel --url http://localhost:5173`. Open the resulting URL on the phone. Hot reload works through the tunnel.
- **For sharing:** every pull request gets a Vercel preview URL, and `main` is live at `cutaway.eddie.land`. Both are HTTPS.

Seeing what the phone is doing:

- The device bridge above writes every warning, error and perf report from the phone to `.lab/device.ndjson`. This needs no cable and is the channel agents use.
- For a real debugger, Safari's Web Inspector (needs a Mac) covers iOS and `chrome://inspect` covers Android.

## CI and deploy

GitHub Actions checks every pull request and every push to `main`. Vercel builds and hosts the site: `main` is production at `cutaway.eddie.land`, and every pull request gets its own preview URL. Each preview is a real HTTPS deployment, so you can open a PR's exhibit on a phone before merging.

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
      - uses: actions/checkout@v6
      - uses: actions/setup-node@v6
        with:
          node-version-file: .node-version
          cache: npm
      - run: npm ci
      - run: npm run verify
```

**File: `vercel.json`**

```json
{
  "$schema": "https://openapi.vercel.sh/vercel.json",
  "framework": null,
  "installCommand": "npm ci",
  "buildCommand": "npm run build",
  "outputDirectory": "apps/lab/dist",
  "headers": [
    {
      "source": "/assets/(.*)",
      "headers": [{ "key": "Cache-Control", "value": "public, max-age=31536000, immutable" }]
    },
    {
      "source": "/baked/world-(.*)/(.*)",
      "headers": [{ "key": "Cache-Control", "value": "public, max-age=31536000, immutable" }]
    }
  ]
}
```

Vite puts content-hashed file names in `assets/`, so those files can be cached forever. The bake names the world's directory after a hash of its chunks, so they can be too. Everything else gets Vercel's defaults. The second header rule has not been checked against a deployment.

The workflow in the repository adds a second, non-blocking `capture` job to this one, which runs the capture tests on the WebGL 2 backend. It passed on its first run on a hosted runner; make it blocking once it has done so a few more times. Vercel's production build of `main` succeeded with `vercel.json` as shown. Its `buildCommand` works unchanged because `npm run build` bakes first. The lab routes with query strings (`?x=…`), not paths, so no rewrites are needed. `.vercel/`, which `vercel link` creates, is ignored by git.

One-time setup, done by the human in Phase 0:

- Import the repository into Vercel and leave the root directory at the repository root. `vercel.json` supplies the commands.
- In the Vercel project settings, choose the newest Node version Vercel offers, as long as it is 22.18 or later.
- Add the `cutaway.eddie.land` domain and its DNS record.
- Decide whether preview deployments should require a Vercel login. If they do, a phone has to be signed in to Vercel to open them.
- In the workflow, confirm the current major version of each action and pin each one to a commit SHA.

If Vercel's npm is older than 11.10, it ignores `min-release-age` and logs a warning. That is harmless: `npm ci` installs exactly what the lockfile says, and the cooldown matters when versions are chosen, which happens locally.

**Cross-origin isolation is off.** Vercel could send the two headers that enable `SharedArrayBuffer`, but the embedder policy also blocks any cross-origin file that is not served with permission headers. Workers exchange transferable buffers instead (see D11). Turning isolation on is a single `headers` entry, so it waits until an exhibit actually needs shared memory.

## Dependency policy

The default answer to "should we add a package" is no. The project exists to learn how these systems work, and its dependency list is short enough to audit by eye.

A new dependency needs an entry in [DECISIONS.md](./DECISIONS.md) that answers three questions: what it replaces, roughly how many lines it would take to write the needed part here, and what it costs in download size if it ships to the phone. Then:

- Install with an exact version (`save-exact` does this).
- Runtime dependencies are added to the specific package that imports them, never the root.
- Things that ship inside three (`three/addons/*`, including the Basis transcoder, the meshopt decoder, simplifier and clusterizer, and a KTX2 parser) count as part of three, not as new dependencies.

Explicitly not needed: a UI framework, a GUI-panel library, a stats widget, a tweening library, a physics engine, a state manager, a git-hooks package, a task runner.

## Upgrading three

three's WebGPU renderer and TSL are still moving. APIs get renamed between releases (r183 renamed the post-processing entry point, for example), so an upgrade is a deliberate task, not a routine bump.

1. Read the release notes and migration guide for every release being skipped.
2. Change the version in every `package.json` that lists `three`, and `@types/three` at the root, in one commit.
3. Run `npm run verify`, then the capture tests, then one device pass per reference phone.
4. Note any behaviour change in the affected exhibit's `NOTES.md`.

Upgrade when an exhibit needs something newer or a device bug is fixed upstream. Otherwise stay put.
