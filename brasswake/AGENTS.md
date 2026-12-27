# Working on Brasswake

- Keep the game original. Never take a name or a look from an existing game.
- Read [the decisions and open questions](docs/README.md) before changing a rule. Agents working for the maintainer
  author commits as Eddie Jones <e@eddie.land>. Everyone else uses their own name.
- Use Node 26. Run `npm ci`, then `npm run check` for strict types, every test and the production build. Use
  `node --test src/island/passage.test.ts` for a single file. Keep tests beside the code and relative imports ending in
  `.ts`.
- `index.html` and `src/main.ts` open Bellwick. `life.ts` runs the town. Geometry, motion and WebGL 2 live beside it.
  `island.html` uses `src/island/`. `workshop.html` lists the trials in `workshop/`. Vite builds each HTML file
  separately. Keep each page’s lock against dark mode extensions and explicit color scheme.
- Look in `src/combat/bout.ts` for resolution, `src/skills/` for work, `src/bag/` for carrying, `src/menus/` for
  controls and `src/sound/` for the mixer. `src/shared/` tests timing and ownership. `src/worth/` is a headless economy
  study. Keep rules deterministic and runnable without a browser. One tick lasts 600 ms. A bell is equipment.
- Aim for 16.7 ms per frame and at most 150 draw calls including shadows. Cap pixel ratio at 2, 1.5 on the island. Reuse
  scratch storage in hot loops. Keep the mixer within twelve voices. Keep documented images under 1 MB each.
- Run `npm run dev` or `npm run preview`. Look at 1440 × 900 and 390 × 844, inspect the console and try touch. Software
  rendering checks pictures. Measure speed and audio latency on a device.
- The host builds a preview only on request: put the label `preview` on the pull request
  (`gh api repos/eddieland/brasswake/issues/<number>/labels -f 'labels[]=preview'`). The address is on it about a minute
  later. Put the label on again for the newest commit.

## Incoming patches

Keep the subtree below `src/` in order for the bodies and beasts work. For a Git diff limited to
`apps/lab/src/old-world/`, run this in the standalone repository root with the appropriate patch file.

```sh
git apply -p5 --directory=src ../bodies.patch
```

This strips the Git side prefix and four old directories. Use only the new changes since the draft’s base.
