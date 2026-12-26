# Brasswake menu parts

Use [index.ts](index.ts) from the first island or any of the four pages. It loads the CSS, icons and two local WOFFs.
There is no mount step. Add the returned elements to the page and keep game state in the game. The comparison materials
in `studies/` are separate. The neutral colors here can change when Eddie chooses.

Try [the working example](../studies/parts.ts) at `/menu-parts.html`. The load is local to this page. Hold a thing to
inspect it, tap it to open the choice, cancel or drop it, then switch to the yard. Aa enlarges letters. The second tab
shows [all drawings at both sizes](../../../../../docs/brasswake/drawings.png). Use `fishing` for the fishing rod and
`rod` for the kiln rod. `close` means step toward a rival.

```ts
import { button, cues, panel, slot, tooltip } from '../menus/index.ts'

const sound = cues()
const bread = slot('Hearth roll', 'roll', 2)
tooltip(bread, 'Heal 8. Two ready per bout.')
const pack = panel('Satchel', bread)
const open = button('Bag', 'bag')
open.addEventListener('click', () => {
    pack.hidden = !pack.hidden
    sound.cloth()
})
```

## Placement and focus

- Put a `.bw-stage` with a canvas inside `.bw-view`. Size the camera to the stage on resize. Sibling `.bw-tray` holds
  thumb actions. Put a single `panel(title, ...elements)` beside the stage. On portrait phones it opens below the world.
  Toggle with the same key, set `aria-expanded`, focus the first choice and return focus on Escape.
- In a fight, hide the panel and over-head labels. Show `.bw-score` for both lives and the beat. Orders and last result
  stay in the tray. In short landscape the score and tray move together to the side. Keep the stage free of overlays.
- `dialog(title, ...elements)` is for a commitment away from a fight. Append it once, call `showModal()` on a tap and
  `close()` on acceptance. Cancel gets focus. Escape, Cancel and outside taps in browsers supporting light dismissal
  restore the opener. If the action removes it, focus the next place or the bag key.
- `tabs(label, { Name: page })` takes one element per tab. Arrows wrap. Home and End select either end. `list(...rows)`
  takes strings or elements. Use normal button clicks for touch, Enter and Space. Set `disabled` on empty places.
- `bar(label, value, max)` returns a meter. Pair with `number(value, digits)`. Update their value and text in place.
  `headLabel(text)` returns a node and `place(x, y)` in stage CSS pixels. Append the node inside the stage.
- `tooltip(button, text)` uses hover, focus or a 420 ms hold. Keep essential information in sight. Put `toast().node` in
  the tray and call the same instance’s `show(text)` for brief results. Persistent decisions belong in the panel.
- Use `cues(existingWorkshop)` to share the game's audio switch. Call `cloth()` for a drawer and `brass()` for a choice
  from a user gesture. `toggle()` returns whether sound is muted. No cues carry information alone.

## Checks

At 1440 × 900 and 390 × 844 Chromium drew H at 15 and 17 px, 21 with `.bw-large` on the body. All digits have equal
advance. Text on the opaque panel measures 14.13 to 1 and the lowest pair, a hovered button, 7.27 to 1 over either scene
extreme. Smallest measured targets were 44 and 46 px. Button travel takes 140 ms and settling takes 180 ms. Reduced
motion removes both. Also try a physical phone for thumb reach, quiet audio and hold timing.

Bellwick Book, Bellwick Cut and the SVG drawings are original to this project and released under CC0 1.0. The twelve
west road drawings moved here from the bag. No network fonts or synthesized weights.
