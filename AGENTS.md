# Working on Sunloop · Spoilers

Make the first minute feel like a summer holiday worth staying for. Let the swimmer notice the change by trying to get
back to shore. Every ending is final. The hatch never opens. No jump scares, no explanatory text. Keep the title, link
previews and the visible part of the README innocent. Keep every page noindex.

## See a moment

Use Node 26, `npm ci`, then `npm run dev`. Open `/?lab` and wait for **Go swimming**. In the console, try this.

```js
const lab = window.sunloop
lab.start(6, [{ at: 30, visit: 'boat' }])
lab.step(1200)
const phone = lab.frame(390, 844)
const wide = lab.frame(1440, 900)
```

This draws the same instant under the mast twice. `start` resets and seeks in **minutes**, `at` and `until` use elapsed
**seconds**, and `step` takes **ticks** at 60 Hz. A first visit delays the tide. Keep simulation independent of drawing.
`frame` returns a canvas PNG in `url` and render counts. Its size and detail setting stick. The HUD lives outside the
canvas. See [Replay](docs/REPLAY.md) for the poses.

## Check a change

- Run `npm run verify` and `npm run build`. Keep tests deterministic. Compare the same clock tick, choices, camera,
  detail, backend and dimensions before and after. Run `npm run capture` and **open the PNGs** at both sizes. Use
  `-- --all` for the twelve views. Software WebGL 2 checks pixels and counts. Check motion and sound on a device.
- Aim for smooth desktop play (about 16.7 ms per frame) and 30 fps on a recent phone (about 33 ms). Protect the water,
  hands and objects within reach. Keep Lower detail usable. Count all passes and report draw calls, triangles, renderer
  calls and texture MiB with pictures. Avoid per-frame allocations.
- Check wide hints against sun glare and portrait controls under a thumb. Preserve light mode and the Dark Reader lock.
  Gentle motion must still the title. Redraw paused settings immediately. Test clearing the hull and pier as they move.
  A wheel drag owns its pointer for one effort. Let manual look override the camera even at the end.
