# Decisions between drafts

All six tips date from December 26, 2026. The table records where behavior overlapped. The later change to the rule
wins. A test comparing alternatives still needs its original controls.

| Draft          | Tip       | What came across                                                 |
| -------------- | --------- | ---------------------------------------------------------------- |
| island-dressed | `10bceb7` | World, riverbank, west road, menus, courier and ferry            |
| figures        | `fece20b` | Clothes, faces, poses, loads, distance bands, turntable          |
| combat         | `19964ba` | Final creature and defeat pass, road bills and tests             |
| sound          | `ed54251` | Score, worklet, game cues, listening room and tests              |
| shared         | `55e0e21` | Local race, timing, ownership, socket bench and tests            |
| worth          | `921d4ce` | [Worth](WORTH.md), town and stock simulation and town tests only |

## Fights and orders

- **Next strike.** Combat’s separate countdown and warning could disagree after a move. The later roll uses
  [one forecast](../src/combat/forecast.ts) for the island and yard, including the queued order, movement, recovery and
  first strike. Keep the short “Auto attack” and the original score layout chosen in the [second reading](SECOND.md).
  Turning creature captions off still hides the creature’s forecast, weapon and hint.
- **Contact and defeat.** Combat moved the age advance ahead of resolution so a new impact starts at zero. Keep that
  single advance, the later resize check, reduced motion and the roll’s stationary miss label above the fighter. Keep
  Combat’s two distinct pecks, light and heavy claw, Back count and last-blow explanation. Use Figures’ whole-rig fall.
  Keep the help key’s cloth cue and Combat’s caption checkbox together.
- **One order.** Local play previews the selected order. The island commits on press and shows the selected key and
  counts. The shared trial tests a different authority. For a given tick the first valid order received before cutoff
  wins. Only a known Answer can queue two ticks ahead. A late order spends nothing. See [Shared](SHARED.md).
- **Whose brass.** The yard needs 28 of 55 damage with the player alive. The island adds a voluntary 34 bid for the
  ranger. Apply that target to the result, display and sound. At 32 the ordinary bid wins and the wager loses. The
  shared trial races separate rams, with ties drawn by lot. It awards no cargo.

## Work, freight and passage

- **What survives a fight.** Use the [bag’s later road rules](BAG.md#for-skills-and-combat) over a fresh second kit.
  Carry health and remaining food and ammunition, ready at most two rolls, and refill bells per bout. A fall spills
  loose freight. Spend personal ammunition before found ammunition. The practice yard still lends a fresh kit. Combat’s
  six-shot knife fallback and the fresh-kit siege remain comparisons, not restocks on the road.
- **What fits.** Keep twelve places and one long load. A stack holds up to twelve shafts or chips. Brace freight for a
  fight to keep the bow available. The bag study supersedes unlimited self-haul at the workbench. One waxed pole takes
  3.6 seconds, an armed oven run 30 seconds. Longer quoted runs require staged supplies and collection. The island adds
  the miller’s 1.8-second offer for a roll, paid only at completion.
- **Prices and payment.** Keep the amount on Sell, with each page’s own price. The later [60-day study](WORTH.md)
  reserves supplies before a hunt and bills usage, including one repair per 60 wear. Its Orders case funds one return
  per successful arrival and pays only on delivery. Automatic repeat fares, paired loads and the 30-day study remain
  controls. No stall or live economy comes across.
- **Who boards.** Figures seated passengers on a sale. Use the courier’s later bookings for the miller and ranger,
  whether earned through the bench, the wager or Nell. The diver still needs a scale. Use the same rule for location and
  seated pose after the wheel is fixed and the boat returns. Keep the new shore positions, helmsman, matching arrivals
  and mailbag. The early sketch imagined carrying goods into town. The playable crossing opens town fresh.
- **Ownership.** The shared ledger refines the bag’s tied claim. One ticket per actor, recheck stock, capacity and price
  at settlement, then commit ownership and both purses together. Local drops still expire on walking away.

## Drawing and sound

- **Figures.** Use the later cut-cloth meshes, trade outfits, distance bands, fitted sleeve bells and shoulder grip. The
  island adds the sealed post bag independently of borrowed sleeves. Keep the roll’s labels and night studies alongside
  Figures’ separate shadow program. Shared uses the current menu icons in place of the retired yard badges.
- **Audio.** The newer mixer replaces the separate oscillators and per-blow sounds. Menu cloth and brass, footsteps,
  work, ambience and fight cues share one output and mute switch per game. Keep the menu draft’s common `src/knock.ts`
  location. A press seats an order. Only resolution spends a bell. Combat supplies one exchange per tick and the scene
  continues its own animation. The west road waits for the walk home after a fall.
- **Eight builds.** The new measurements follow each resident through the distance bands and each fighter through
  their portraits and sleeves. Keep the booked seating plan, post bag, island arrivals and yard spectators. Draw a
  build from its own random stream so a change to someone's height preserves their route and clothes.
- **North road.** Keep the town clock, controls, map, menu pictures and mixer. The yard owns reach, damage, dice,
  food, bells, charge and order resolution. Each site supplies its own moves and local consequences, including the salt
  cart and toll. The arch and towers still cast shadows when the gate camera cuts through them. Fit the reach of both
  arms and a falling visitor above the controls. [Measurements and playthroughs](BEASTS.md).
