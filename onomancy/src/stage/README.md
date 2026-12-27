# src/stage

The picture and the sound: creatures, their voices, and a small ranch. It knows no rule of any game. It imports only
itself and three. A caller gives it plain data and tells it what happens. `src/ranch` is that caller.

| Folder | Role |
| --- | --- |
| `core/` | Seeded random numbers and small math. It needs no page. |
| `looks/` | `Looks`, what a creature looks and sounds like, as plain JSON. `completeLooks` fills the gaps from a seed. |
| `look/` | The shared material look, and the stage: renderer, camera, and a loop that a tool can step. |
| `creature/` | Looks to body, face, movement, and behavior. `plans/` has one file for each body plan (`docs/creatures.md`). |
| `world/` | The ranch: ground, plants, buildings, sky, weather, and seasons. |
| `audio/` | Voices, effects, ambience, and music. Web Audio makes all of it. |
| `lab/` | Development pages: `lab.html?view=<file>`. The build never holds them. |

## The feeling

A storybook ranch the size of a village green, like a model on a table. It is warm, handmade, and a little dry in its
humor. The creatures are the stars. They have weight, opinions, and bad habits.

Nothing is a plain primitive. Wood is bent, roofs sag, and stones lean on each other. Colors are saturated and warm in
the light, and plum and teal in the shade.

## Rules for work here

- No downloaded asset. Code makes all textures and all sound at start-up, and all geometry except the models in
  `world/models/`. A model is a shape that code cannot make well, such as cloth that hangs over something. A script in
  `tools/models/` makes it in Blender, and the build puts it into the page (ADR 0022).
- A phone is the first target: 390 x 844, touch, 60 frames a second. The ranch with five creatures has a budget of 120
  draw calls and 350k triangles. A per-frame loop allocates nothing. A touch target is 44 px or more.
- `pnpm shot` takes pictures with a page that a tool steps by hand. An agent cannot see the canvas (ADR 0005), so an
  agent takes pictures and looks at them. `.shots/` is not committed.
- `three` is pinned. Check its API in `node_modules/three` before you use it.
- Every `Object3D` has a short, stable `name`.
