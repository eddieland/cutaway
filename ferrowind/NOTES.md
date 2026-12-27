# FERROWIND: working notes

State of the job, kept on the branch so any fresh session or subagent can pick it up. Read this first. Keep it short and
current: when you finish a piece, update "Status" and add a line to "Decisions" if you chose between real options.

## The job

A brand new single-player movement FPS in three.js that feels astonishing in the hands and looks it too. It is its own
project. It began as a prototype on a branch of `eddieland/cutaway` and moved here on Dec 23.

What the owner asked for, in his order of weight:

- Feel: slide, wall-run, mantle, grapple, air control, momentum that rewards skill. Three or four weapons that each feel
  great and change how you move. Hit feedback, recoil, sound and screen language like a love letter to arena and
  movement shooters.
- Art: visual direction, lighting, materials and effects carry the same weight as feel. Original world, names and art,
  stylized and procedural. Sound synthesized.
- Bots are a headline feature: a clean documented bot API over the headless simulation (observations in, inputs out),
  several built-in bots with distinct styles and skill levels that use slides, wall-runs and the grapple well, a bot
  arena where bots fight each other and you can watch or join, a fast headless tournament runner with ratings, and an
  in-game panel to edit or load a bot script and see its senses and decisions drawn in the world.
- Enemies that flank, flush you out and die satisfyingly. One superb level with a strong silhouette and several routes,
  a time trial with ghosts, an endless arena mode.
- Desktop first: mouse, keyboard and gamepad, unlocked frame rate up to 240 Hz, fixed-step simulation with
  interpolation, raw mouse input, adjustable field of view and sensitivity.
- Tuned with bots and numbers (time to kill, speed kept through a route, input-to-photon frames) and with critic agents
  who study frame captures and argue about what is missing: at least four rounds.
- No multiplayer and no netcode.
- Deliverables: a single self-contained HTML build, a README with controls, a morning summary with screenshots.

Working rules: never stop to ask, take the sensible default and write it under "Decisions". Cut scope before polish. The
build is playable at every commit. Never merge, deploy, publish a release, bypass branch protection, change settings or
secrets, or touch another session's pull request.

## Phases

Each phase is finished, verified and committed before the next starts. Each ends with a critic round on frame captures
and numbers.

1. **Grey room**: movement and gun feel in a gym level with practice targets. Loop, input, camera, viewmodels, hit
   feedback, sound, HUD, settings, the single-file build, capture and metrics tools.
2. **Level, art and light**: the real level (Anvil Spire), the art bible, lighting, materials, sky, effects.
3. **Enemies and bots**: the enemy roster and its AI, the bot API, the built-in bots, the time trial with ghosts.
4. **Arena, tournament and panel**: endless arena mode, the bot arena you can watch or join, the headless tournament
   runner with ratings, the in-game bot script panel with debug drawing.

## Status

- Phase 0 (research, scaffold, contracts): done. Briefs in `docs/research/`.
- Phase 1 (grey room): playable, committed and pushed on Dec 23. Title, click to lock, run, slide, wall-run, mantle,
  grapple, four weapons, practice Targets, pause, settings, controls. Four critic rounds are in `docs/critics/`, each
  with its fixes applied and all six commands rerun green afterwards. Round 4 also made the capture tool able to shoot
  dense sequences around an event (`--seq <shot> --around <suffix>`), which later rounds need to judge recoil.
- Phases 2, 3 and 4: not started in code. `docs/ART.md` and `docs/LEVEL.md` are written for Phase 2. There are no
  enemies beyond the practice Target, no bots, no bot API, no time trial, no arena, no tournament runner yet.
- The session stopped at the owner's 06:45 UTC stop time. Ready-to-run prompts for the next sessions are under
  "Follow-ups".

Phase 1, what works (all six pass on the live tree: `npm run typecheck`, `npm test` (88), `npm run build`,
`npm run capture`, `npm run metrics`, `npm run latency`):

- Build: `dist/ferrowind.html`, one file, 834 KiB (246 KiB gzip), opens from `file://`.
- Capture: 21 frames for 11 shots, no console or page errors, 26 to 34 draw calls and 55k to 69k triangles a frame.
- Metrics: 24 of 24 FEEL checks in band. Run 8.50 m/s, strafe-jump top 17.2, slide entry 11.47, slide ramp 15.06,
  wall-kick chain 16.56, lap 19.18 s at 12.23 m/s. Time to kill at 8 m: Stitch 0.68 s, Kickshot 0 to 0.75 s, Thumper
  0.23 s, Lance 0.61 s. About 215,000 ticks a second for one actor.
- Latency: 1 rendered frame from mouse to camera and to pixels, 1 from fire to muzzle flash (2 when the next frame holds
  no tick, as above 120 Hz).
- Controls checked end to end in the built page (real key events, injected mouse counts, the camera matrix read back): W
  moves along the camera's forward, D along its right, mouse right turns right, mouse down looks down.
- A 7,600-tick random-input soak in the page (every weapon, grapple, slides, wall-runs, a death and respawn): no throw,
  no console error, no NaN in the actor or the camera.

Phase 1, what does not work or is ugly:

- Nobody has played it on a real GPU, heard the audio, or held a gamepad: every check ran on software GL, headless.
- On software GL the real-time loop starves the page above about 640x360 (the canvas is read back for every frame), so
  tools must drive the page with `__fps.advance()` or `?manual=1`; `locator.click` times out, `mouse.click` works.
- Raw mouse input was refused by headless Chromium, so only the plain pointer-lock fallback has run.
- Esc closes a panel but cannot resume (a browser grants no pointer lock to an Esc press); menus have no gamepad
  navigation; the settings panel scrolls at 720p and its frame-cap row wraps.
- A Thumper shell is born at the eye; it now grows in over its first two meters (`fx.ts`) instead of filling the view.
  The simultaneous jump-and-fire rocket jump reaches 4.85 m, under FEEL's 5.5 m band.
- A close Thumper burst throws large flat lilac discs over the view and whites out a near wall; the Lance flash washes
  out its own viewmodel.
- Stitch held at 45 m never kills (8 hits of 120); no step-down snap, so crests and descending stairs launch you; the
  grapple bites the world and enemies but not other actors; same-team actors never hurt each other.
- Jump pads raise no dust (no pad event); damage direction arcs are unproven (nothing in the gym shoots back).
- `tools/shots.ts` routes and spawn indices are the gym's and need new ones for the Anvil Spire.

## Fiction and names (all original)

FERROWIND is a wind-foundry station above a sea of cloud. You are a Runner. Weapons: Stitch (carbine), Kickshot
(shotgun), Thumper (concussion launcher), Lance (rail). Enemies are foundry constructs: Stoker (rusher, flanker), Warden
(bolt shooter), Bellows (mortar, flushes you out), Mote (flying harasser), plus a practice Target drone. The level is
the Anvil Spire.

## Architecture

```text
src/sim/     headless and deterministic: no three, no DOM, no Math.random, no clocks. Plain data + functions.
src/bots/    bots and metrics over the simulation: also headless.
src/game/    the browser: main loop, input, render/ (three), audio/ (WebAudio), hud/ (DOM).
tools/       build.ts (single HTML), capture.ts (Playwright frames), metrics.ts, latency.ts, tournament.ts
docs/        research/, FEEL.md (tuning tables), later ART.md, LEVEL.md, BOT_API.md
```

- TypeScript that Node 26 runs directly (types are stripped): no enums, no namespaces, no parameter properties. Relative
  imports end in `.ts`. Type-only imports use `import type`. Named exports only.
- Tests sit beside the code as `*.test.ts` and run with `npm test` (node:test). `npm run typecheck` is `tsc`.
- Format: 4 spaces, no semicolons, single quotes, trailing commas, lines at most 120 columns, American spelling. No
  formatter is set up: do not run `npx oxfmt`, whose defaults rewrite most of the tree.
- The simulation ticks at 120 Hz (`DT`). Rendering is unlocked; positions interpolate between `prevPos` and `pos`; view
  angles come straight from input every rendered frame.
- Conventions: meters, seconds, radians, Y up. Yaw 0 looks down -Z, positive yaw turns left, positive pitch looks up.
  `viewDir`, `yawForward`, `yawRight` in `src/sim/math.ts` are the reference. Actor `pos` is the feet center.
- Renderer: three r187 `WebGLRenderer` (WebGL 2) with GLSL and `EffectComposer` post. Check any three API in
  `node_modules/three` before using it; do not rely on memory.
- Nothing allocates per tick in the simulation's hot paths or per frame in the renderer: reuse scratch objects.
- Every `Object3D` gets a short stable `.name`.

### Contracts

`src/sim/types.ts` (data), `src/sim/math.ts` (vectors, rng), `src/game/api.ts` (Game, System, Settings) are the shared
contract. Add a field to a type your module owns with a targeted edit; never rename or remove one.

Simulation modules and their exported functions:

| File               | Exports                                                                                        |
| ------------------ | ---------------------------------------------------------------------------------------------- |
| `sim/collide.ts`   | `buildCollision`, `makeTrace`, `traceBox`, `traceRay`, brush builders, `brushPolygons`         |
| `sim/sweep.ts`     | the traces and the edge planes; import the traces from `collide.ts`                            |
| `sim/hullmove.ts`  | `moveHull`: the last step of `stepActorMove`, sliding along surfaces and stepping up           |
| `sim/tuning.ts`    | `MOVE` (movement constants), owned by player.ts's author                                       |
| `sim/player.ts`    | `createActor`, `spawnActor`, `stepActorMove`, `eyePos`, `applyKnockback`                       |
| `sim/weapons.ts`   | `WEAPONS`, `stepActorWeapons`, `stepProjectiles`, `damageEnemy`, `damageActor`, `radiusDamage` |
| `sim/enemies.ts`   | `spawnEnemy`, `stepEnemies`                                                                    |
| `sim/level.ts`     | `buildGym` (Phase 1), later `buildLevel`                                                       |
| `sim/world.ts`     | `createWorld`, `stepWorld`, `makeCmd`, `hashWorld`                                             |
| `bots/scripted.ts` | scripted input sequences and `runScript` for metrics and capture                               |

Signatures (exact):

```ts
// collide.ts
buildCollision(brushes: Brush[]): CollisionWorld
makeTrace(): Trace
traceBox(col: CollisionWorld, out: Trace, start: Vec3, end: Vec3, mins: Vec3, maxs: Vec3): Trace
traceRay(col: CollisionWorld, out: Trace, start: Vec3, end: Vec3): Trace
boxBrush(minX, minY, minZ, maxX, maxY, maxZ, mat?, flags?): Brush
obbBrush(center: Vec3, half: Vec3, yaw: number, pitch: number, roll: number, mat?, flags?): Brush
prismBrush(pointsXZ: number[], y0: number, y1: number, mat?, flags?): Brush   // convex footprint, x,z pairs
wedgeBrush(minX, minY, minZ, maxX, maxY, maxZ, dir: 0 | 1 | 2 | 3, mat?, flags?): Brush // ramp rising toward +X,-X,+Z,-Z
brushPolygons(b: Brush): Vec3[][]   // one convex polygon per face, counter-clockwise seen from outside

// player.ts
createActor(id: number, name: string, team: number): Actor
spawnActor(w: World, a: Actor, sp: SpawnPoint): void          // resets state, emits actorSpawn
stepActorMove(w: World, a: Actor, cmd: InputCmd): void         // one tick of movement
eyePos(a: Actor, out: Vec3): Vec3
applyKnockback(a: Actor, impulse: Vec3): void                 // adds velocity, suspends ground friction briefly

// weapons.ts
stepActorWeapons(w: World, a: Actor, cmd: InputCmd): void      // switching, charging, firing
stepProjectiles(w: World): void
damageEnemy(w, e: Enemy, amount, dir: Vec3, pos: Vec3, weapon, attacker: number, crit: boolean): void
damageActor(w, a: Actor, amount, dir: Vec3, weapon, attacker: number): void
radiusDamage(w, pos: Vec3, radius, damage, knockback, weapon, attacker: number): void

// enemies.ts
spawnEnemy(w: World, kind: number, pos: Vec3): Enemy
stepEnemies(w: World): void

// world.ts
createWorld(opts: { seed: number; level?: Level; actors?: { name: string; team: number }[] }): World
stepWorld(w: World, cmds: InputCmd[]): void    // cmds[i] drives actors[i]; missing entries are neutral
makeCmd(): InputCmd
hashWorld(w: World): number
```

`stepWorld` order: clear events, tick++, for each actor (copy prev, move, weapons), enemies, projectiles, respawns.

Browser modules each export `create*(game: Game): System` (see `src/game/api.ts`) and react to simulation events
themselves; they do not call each other.

| File                       | Role                                                                                 |
| -------------------------- | ------------------------------------------------------------------------------------ |
| `game/main.ts`             | boot, fixed-step loop, world lifecycle, `window.__fps` test hook                     |
| `game/input.ts`            | pointer lock with raw mouse, keyboard, gamepad, builds the `InputCmd`                |
| `game/settings.ts`         | defaults, load and save (localStorage, guarded)                                      |
| `game/render/renderer.ts`  | WebGLRenderer, post stack, resize, `render()`                                        |
| `game/render/camera.ts`    | camera rig: interpolation, FOV kick, roll, bob, landing dip, recoil kick, shake      |
| `game/render/level.ts`     | level meshes from brushes, materials, lights, sky                                    |
| `game/render/viewmodel.ts` | first-person weapons, recoil and sway animation, muzzle flash, grapple rope          |
| `game/render/fx.ts`        | tracers, impacts, particles, explosions, projectiles, enemies and their deaths       |
| `game/audio/audio.ts`      | WebAudio synth: weapons, movement, hits, wind by speed                               |
| `game/hud/hud.ts`          | crosshair, hit markers, speed, health and ammo, damage direction, menus and settings |

Export names: `createRenderer` (first: it constructs the renderer, both scenes and cameras and assigns them to the game,
and returns `System & { render(): void }`), `createInput` (returns
`System & { sample(cmd: InputCmd): void; injectMouse(dx: number, dy: number): void }`), `createCamera`,
`createLevelView`, `createViewmodel`, `createFx`, `createEnemyView` (`game/render/enemies.ts`: targets and enemies,
their hit flashes and deaths), `createAudio`, `createHud`. Frame order: input, camera, level, enemies, viewmodel, fx,
audio, hud, then `render()`.

Test hook, for capture and latency tools:
`window.__fps = { ready: Promise<void>, game, advance(ticks, cmd?), renderNow(), frames }`. URL parameters: `?auto=1`
(skip the menu, no pointer lock needed), `?seed=N`, `?quiet=1` (no audio).

## Decisions

- D1. Separate package with its own `node_modules` (three 0.187.0, esbuild, typescript). Not a workspace of the root.
- D2. `WebGLRenderer` and GLSL, not `WebGPURenderer` and TSL: one self-contained file has to open anywhere, and the
  capture runs on software GL.
- D3. Simulation at 120 Hz with interpolation; view angles applied at render rate for the lowest input latency.
- D4. Collision is a box hull swept through convex brushes, with slide moves and step-up, as arena shooters do it. It
  gives ramps, angled walls and surf for free and is the proven base for this kind of movement.
- D5. Several input-driven actors live in one world from the start (the player, bots, ghosts), so bot matches need no
  rewrite. No netcode.
- D6. Recoil is cosmetic (camera and viewmodel kick that recovers): aim is never moved by the simulation. Spread (bloom)
  is simulated and seeded.
- D7. No reloads. Ammo per weapon, refilled by pickups and kills later; Phase 1 has generous ammo.
- D8. The first commit is the scaffold and contracts (nothing to play yet). From the first playable commit on, every
  commit builds and plays.
- D10. No linter is set up yet. The gate is `npm run verify`.
- D9. Stop time (owner, restated at 04:40 UTC): after 06:45 UTC on Dec 23 start no new work or agents; push, leave the
  pull request in a clear state, morning summary by 07:15 UTC. Later sessions continue from these notes.
- D11. Art and level briefs disagreed in three places (LEVEL.md section 12); the level wins: the Spire's horn points
  toward -X, the sun sits about 20 degrees west of north so the mast's shadow crosses the arena, and the upper cloud
  shell rises to y -40 so the kill plane at y -30 is inside the cloud.
- D12. The repository is MIT, so no code here may follow engine source. The box sweep and its edge planes
  (`sim/sweep.ts`) and the hull's move and step-up (`sim/hullmove.ts`) used to follow GPL Quake III functions. They were
  replaced on Dec 23: one agent wrote a behavior description without code, another wrote the code from that, the types
  and the tests, without seeing the old functions. Keep it that way: take ideas and published numbers from the briefs
  in `docs/research/`, never code, names or structure from engine source, and do not paste engine source here. The old
  versions are still in the git history before pull request 4: do not copy from them. The descriptions are in pull
  request 4. Old and new give the same results down to rounding, with one kind of exception: when several surfaces are
  met in one tick, the old code could already jump between two answers on the last bits of its input, and the new code
  can take the other one. Recorded inputs in cluttered geometry may therefore end elsewhere than before.
- D13. In `redirect` (`sim/hullmove.ts`) only the first limit acted on is checked again. Checking the direction of
  travel again too looks like an improvement, but it changes airborne slides into angled corners by several m/s.

## Follow-ups

Each prompt below is written for a fresh session. Start every one with: "Read `NOTES.md` first and keep it current.
Finish with all of `npm run verify`, `npm run capture`, `npm run metrics` passing, a critic round on fresh captures
saved under `docs/critics/`, and a pull request."

1. **Phase 2, level, art and light.** "Build the Anvil Spire from `docs/LEVEL.md` as `buildLevel()` in
   `src/sim/level.ts` (keep `buildGym()` as a practice room in the menu), with a headless check that every trial route
   is passable. Then implement `docs/ART.md` ('Last Light'): one palette module, the sun and static shadow rig, baked
   vertex occlusion, the patched standard material and its six recipes, the cloud sea, sky and backdrop, the post stack
   with its low-quality fallback, and the effects language event by event. Decisions D11 in NOTES.md settle the three
   places the two documents disagree. Add shots for the new level to `tools/shots.ts`. Use builders with separate file
   ownership and at least two critic rounds on frame captures; art carries the same weight as feel."
2. **Phase 3, enemies and bots.** "Add the enemy roster (Stoker, Warden, Bellows, Mote) with a waypoint graph, flank
   routes that avoid the player's line of sight, attack tokens, telegraphs and satisfying deaths, following
   `docs/research/enemy-ai.md`. Design and document the bot API in `docs/BOT_API.md` and `src/bots/`: observations in,
   one `InputCmd` out per tick, fair senses, a turn-rate limit, deterministic. Write at least four built-in bots with
   distinct styles and skill levels that slide, wall-run and grapple well, and use them to produce time-trial ghosts and
   medal times. Add the time trial mode with checkpoints, splits and ghosts. Tune with numbers: time to kill, speed kept
   through each route, deaths per wave."
3. **Phase 4, arena, tournament and panel.** "Add the endless arena mode with a wave director, the bot arena where bots
   fight each other and the player can watch or join, `tools/tournament.ts` (a fast headless round-robin with Elo
   ratings and a results table), and the in-game bot panel: edit or load a bot script, run it live, and draw its senses
   and decisions in the world. Note that the artifact host may block `eval`; test the script loader under a strict
   content security policy and fall back to an interpreter-free design if it does."
4. **Phase 1 leftovers a person has to judge.** "Play `dist/ferrowind.html` on a real display with a real mouse and a
   gamepad and tune by hand what no bot can: default sensitivity (2.2 may feel slow), the audio mix (nobody has heard
   it), raw mouse input (`unadjustedMovement` never ran headless), pointer relock after Esc, frame pacing at 144 and 240
   Hz. Then fix what the integrator listed under 'what does not work or is ugly' above, starting with step-down snap on
   crests and stairs and gamepad menu navigation."
