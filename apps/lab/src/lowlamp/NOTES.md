# Lowlamp: notes for whoever moves it

What a reader of the code would not guess. The pictures have their own page, [SPRITES.md](./SPRITES.md).

## What moves together

- This folder, `apps/lab/lowlamp.html` and `tools/lowlamp/` (the bots and the tests, which play `sim.ts` itself).
- From `@cutaway/core` it needs only `createRng` (`world.ts`, `head-start.ts`) and `MinHeap` (`paths.ts`). No three.
- One line in `apps/lab/vite.config.ts` (the page) and one in `vercel.json` (the address `/lowlamp`).
- The save is under `lowlamp.2` in the browser. A new address starts empty: a browser keeps saves by address. `store.ts`
  still opens saves from before anything could be thrown off (`fromOldBag`). At a new address that can go.

## The way home

The rule is four numbers at the top of `sim.ts`: `HAUL_EMPTY_S`, `HAUL_FULL_S`, `HEAVY_SLOWS`, `FIRST_HAULS`.

- One tile up takes its time, and on top of it lamp for the weight: 0.03 s, and with a full bag 0.25 s more. The weight
  counts by its square, so the last pieces are the dear ones. It is the share of the bag, not the number of pieces: a
  bigger bag makes each piece lighter.
- By hand and rope a full bag also climbs 30 % slower. The picture shows each tile as one heave.
- Winch and lift pay what the rope would for the same tiles (`upCost`), at 24 tiles a second against its 6 to 9, and
  pull through water and sand.
- The first trip pays nothing for weight, the second half.
- The mark (`mark.ts`) is that sum for the cheapest way from here, to the fraction of a second. A test climbs and
  compares. If you add anything that slows or burns on the way up, add it to `floodHome` too, or the mark lies.
- `Mark` floods again when a tile is not in its last flood. Without that, every tile just dug set off the alarm. Bots do
  not see this: only playing did.
- In the top five rows a lamp that fails does no harm (`DAYLIGHT_ROWS`). That is what forgives a late start.
- After a throw nothing jumps into the bag by itself (`shy`) until ore is dug again. Otherwise the piece beside you
  filled the gap at once.
- When the lamp goes out the bag stays where it fell, and one piece in four comes home and is sold. With half coming
  home, digging until dark without ever looking at the mark cost only 5 to 8 % of the time: the dark was a free lift.
  With nothing coming home, someone who is always too greedy needed three times as long.
- `hauls` counts trips that left the daylight. `trip` also counts a step in and out, so nothing kind hangs on it.
- Drop, Fly, Bomb and Home act on `pointerdown`: a second finger makes no `click` while the first holds the stick.

## The stick

`stick.ts` holds the rules, `stick-setting.ts` the page behind the button Stick, which shows only where there is a touch
screen. Sizes are in points of the screen: 12 (the first version), 16, 20 (now usual), 26 and 34. The leash is always 32
more. It stops at 0.6 of the edge and turns once the thumb leans 1.5 times as far across as along. The size is kept
under `lowlamp.stick`, apart from the game, so a new ground does not reset it. The game stands still while it is set.

## The bots

`node tools/lowlamp/src/bot.ts 12 "cheap, judge;cheap, careful;cheap, greedy;cheap, blind"` compares when to turn back;
`NERVES` in `bot.ts` says what each does. Without arguments it compares what to buy, 4 seeds each. Run both after
changing any number. The judge should end well before the careful, the greedy and the blind one.

Bots throw no bombs, so the numbers say nothing about whether bombs are worth it. They never idle, get lost or look
around, so their times are a lower bound for a person.
