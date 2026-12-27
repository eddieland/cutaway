# 0022. A script can make a model in Blender

Status: accepted. Date: 2026-12-23.

## Context

`src/stage` had the rule that code makes all geometry at start-up. `Mold` makes
planks, tubes, pots, rocks, and sheets, and most of the ranch is made of those.
A few shapes need other tools: a stuffed cushion, or a blanket that hangs over
an arm. Blender has subdivision for the first and a cloth simulation for the
second. An agent can run Blender without a screen, as a Python package.

The owner asked for a trial of this on the ranch.

## Decision

1. A model is a Python script in `tools/models/`, with pinned versions in its
   `.lock` file. The script writes a `.glb` file into `src/stage/world/models/`.
   Both are committed. Nobody edits the `.glb` file by hand.
2. The file holds shapes and names, and no color, texture, normal, bone, or
   animation. The first word of an object's name is its stuff (`cloth_seat`).
   The code that places the model gives the color for each material.
3. The build puts the file into the page as text. The page makes no request
   for it, and `ranch.html` stays one file.
4. `readModel` reads the file at once, because `createHollow` does not wait. It
   reads positions, triangles, and names. It throws on a file that holds a
   color, a texture, a normal, a bone, an animation, or an extension.
5. `place` gives the shapes to `Mold.part`. A model therefore gets the same
   shade, lamplight, snow, and grain as everything else.
6. A model has 4000 triangles or fewer. `test/stage-model.test.ts` checks it.
7. Code stays the first choice. A model is for a shape that `Mold` cannot make
   well.

## Consequences

- The armchair adds 80 kB to the script of the page, or 38 kB compressed. That
  is ten percent.
- Nothing checks that a `.glb` file is current with its script.
- The model has the same triangles on a phone. `Mold` can use fewer there.
- Blender's cloth can give other folds on another machine or in another version.
  The committed file is what players see.
- The rule in `src/stage/README.md` now names this exception.
