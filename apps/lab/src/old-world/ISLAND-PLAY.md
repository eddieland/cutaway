# First island · Four crossings

The missing spoke frames Bellwick from the first step. Wax wood and shoulder it, or outscore mudPie against the same ram
and spend the brass on a ready pole. A borrowed Pure can hear the cap and risk going first on a hoof beat without ever
marking a seal. A load of five logs fills the bag, and Nell wants four. Turn the wheel and sail alone or bring three
neighbors to the people waiting for them across the water.

## Play

Open `/island.html`. Tap ground to walk, drag to look, tap the thing itself or its name to visit. Map also accepts
destinations. Reload starts over. Try `/island.html?stage=map` for the whole coast. Other values for `stage` are
`wheel`, `boat`, `stem`, `rook`, `cart`, `bench`, `nell`, `cap`, `field`, `oven`, `ram`, `prize` and `latch`. Each opens
the local action with supplies to try it. Also try `full`, `kit`, `pole`, `cooking`, `fight`, `loss`, `brass` and
`crossing`. At the quay Enter Bellwick opens the existing town fresh. There is no save or transfer.

## The dyer’s roll

[See the four crossings](../../../../docs/brasswake/island.webp) and
[the two picture tests](../../../../docs/brasswake/SECOND.md).

The shore stays beside the panel on a wide screen and above it on a phone. Hold, focus or hover over a thing for its
name and use. Tap a place to choose one item. Drop here leaves it in reach until you walk away. The shoulder stays
separate. Nell shows the price on the action, including eight coins for four lengths. Her island prices and the passage
rules are unchanged.

The yard and island use the same forecast. Choosing Answer, Back or Bread updates it before the beat resolves. The fight
has its own space between the lives and orders. The map spreads thirteen choices around the coast on a phone.

## What the browser did

| Route       | Input | Words first / peak | Clicks before choice | First action | Clicks or taps | Cast off | Arrival checked |
| ----------- | ----- | ------------------ | -------------------- | ------------ | -------------- | -------- | --------------- |
| Impatient   | Touch | 17 / 42            | 0                    | 0.8 s        | 18             | 1:18     | 1:27            |
| Skips words | Touch | 17 / 45            | 0                    | 2.3 s        | 30             | 1:42     | 1:51            |
| New         | Mouse | 17 / 45            | 0                    | 5.0 s        | 103            | 9:55     | 10:05           |
| Veteran     | Mouse | 17 / 47            | 0                    | 1.4 s        | 9              | 0:33     | 0:42            |

These are four scripted runs with chosen pauses in Chromium. Touch at 390 × 844 and mouse at 1440 × 900. Start the clock
on the first live frame. The first input is a scripted hesitation. Both the rook and stem are available then. Count
rendered words across the whole screen including controls, numbers and standalone symbols at each sample. The paper
count covered just the four opening words over the path. The busiest sample was the prize fight. Arrival is the first
check for Enter Bellwick after the nine-second crossing. Times rounded to the nearest second. Every run then activated
Enter Bellwick and checked that the town satchel appeared. Input counts include that last step.

Run `npm run build`, then `node tools/capture/src/island.ts`. Append a route name from `impatient silent new veteran` to
try just one. The script taps visible targets, checks outcomes and saves stills and timed screen text to `.lab/island/`.
The new walk's chart is the map. The script advances animation time and skips drawing between samples on software GL. It
knows the controls and the winning timing. This measures neither human discovery nor phone speed.

- **Impatient.** Take the bird without touching a bell. Stumble into the ram with 13 health and fall. Lose the brass
  25–30. Retry at one health, fall, come back with a full bar and Answer on five. Win 34–21.
- **Skips words.** Start at the tap, mute there and follow the cap's gold ring. Six double catches, two drops stolen.
  Find the wood missing at the knife. Sell four logs, wax the last, fit the pole and take the empty boat.
- **New.** Walk, map, fill the bag. Sell wood and shafts. Reap four sheaves and fail to fit the bread. Drop three, bind
  the last wood, bake and sell. Borrow Half Bow, Answer a peck, eat. Fall to the ram. Borrow Pure Blade, step back,
  swing short, arm Flare and win. Twice lose to the latch. In the first script I tried to sell its scale anyway. Buy
  bread instead, wedge the claw with Answer, eat and win with three health. Sell the scale. Draw quiet sap, make the
  pole and check the bag before sailing with all three.
- **Veteran.** Read the wheel, go straight to the prize, ring on five. A single different order on the same rolls
  changes who owns the brass. Even the short way still turns the wheel.

## What two fresh readers tried

Two independent agents each saw only the same numbered stills from the earlier build. Each guessed a next move. The last
three pictures tested the sleeves and reach separately. Neither saw the route names, code or design.

| Still       | First reader                        | Second reader                                   |
| ----------- | ----------------------------------- | ----------------------------------------------- |
| Beach       | Tap wheel for flag                  | Tap wheel                                       |
| Wheel       | Make pole                           | Make pole                                       |
| Stem        | Draw sap and wait                   | Draw sap                                        |
| Cap         | High for gold                       | High, guess the echo                            |
| Bead        | Catch ×2 now                        | Catch ×2 now                                    |
| Recipe      | Take missing wood                   | Take wood                                       |
| Cart        | Load five                           | Load five                                       |
| Full bag    | Close and use logs somewhere        | Lost, try blue figure                           |
| Nell        | Sell four lengths for eight         | Sell six shafts for twelve, unsure if logs help |
| Shoulder    | Fit pole to go there                | Fit pole                                        |
| Gap         | Install                             | Install                                         |
| Flag        | Board                               | Board                                           |
| Rook        | Fight, watch lift                   | Fight, expect lift after two pecks              |
| Peck        | Answer before impact                | Answer, unsure what two counts                  |
| Fall        | Leave, unsure what retries cost     | Leave, same doubt                               |
| Prize       | Fight for 28                        | Fight, who is mudPie?                           |
| Hooves      | Answer                              | Back, both lit                                  |
| Brass lost  | Same dice, change order             | Retry, afraid of one health                     |
| Boat        | Outfit crew                         | Sail empty                                      |
| Quay        | Enter Bellwick                      | Enter Bellwick                                  |
| Sleeves     | Wear Pure Blade, what are diamonds? | Compare Half, unsure what changes               |
| Ram rising  | Back, unsure about Answer           | Back                                            |
| Short swing | Close for reach                     | Close                                           |

## What changed

- The first strips caught the wheel clipped on wide screens, grain in water and markers sharing phone space. Pull the
  camera back, use leaders on the small map and keep the wheel gap in view. Put the passenger in a particular seat.
- Settle a combat order on press, before the release can straddle a beat. Move feet between the resolver's tiles. Show
  the fall, let the survivor stand up and keep the archer in the fight. Show the winner and both shares.
- After the stills, put Nell in reach of a full bag, replace diamonds with bells and show retry health and food.
  Identify the archer by coat and cadence. On the stomp light Back alone and show both risks. Answer can still win it.
  Give the empty seats more prominence and meet each arrival in a matching coat.
- Test the mixed packet. Spend personal ammunition first, lose fresh freight on a fall and refuse a sale if a new purse
  cannot fit. Use the already lined stem from the skills wharf and fixed tools at the field, oven and bench.

## Still weak

Only the deliberate three-passenger route reaches ten minutes, including the crossing. The cap and prize shortcuts both
beat two minutes, and even the full route spends long stretches working quietly. The stills left the first bell's cost
and the reason to provision a boat uncertain. Try the revised cues with a new player on a real phone.

Nell's prices and the latch paying a scale are local experiments. The rival uses the bout resolver. There is no
networked claimant for a pile, and walking away gives it up. Tools, supplies, coins and trade marks last through
landing. Borrowed combat practice ends with each bout. The latch is a reason to replay, with no return trip from town.
