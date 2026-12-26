# First island · Six crossings

[The missed ferry and the first wrong guesses](../../../../docs/brasswake/REASON.md) ·
[Picture sheet](../../../../docs/brasswake/reason.webp)

The courier misses the ferry with Bellwick’s mail. Replace the missing flagpole to call it back. Fix wheel offers both
routes. Nell can help other people get home too. Neither short route needs an extra walk.

- At the bench, keep the bread and work for 3.6 seconds, or give the miller one roll to help. The work takes 1.8 seconds
  and the miller gets a seat. Both spend one length and ten drops. Stop early and keep the ingredients and the roll.
- In the yard, deal 28 of the ram’s 55 damage for pole money, or risk 34 to take the ranger too. Fall short and win
  nothing. A Half Bow dealing 32 on the same rolls wins the first bid and misses the second. Retry at 28 after a miss.
- Each promise closes that passenger’s order at Nell’s. A seat earned through trade also closes the corresponding offer.
  Each passenger travels once. The diver still needs a scale.

## Play

Open `/island.html`. Tap ground to walk, drag to look, tap the thing itself or its name to visit. Map also accepts
destinations. Reload starts over. Try `/island.html?stage=map` for the whole coast. Other values for `stage` are
`wheel`, `boat`, `stem`, `rook`, `cart`, `bench`, `nell`, `cap`, `field`, `oven`, `ram`, `prize` and `latch`. Each opens
the local action with supplies to try it. Also try `full`, `kit`, `pole`, `cooking`, `fight`, `loss`, `brass` and
`crossing`. At the quay Enter Bellwick opens the existing town fresh. There is no save or transfer.

## The dyer’s roll

[See the earlier four crossings](../../../../docs/brasswake/island.webp) and
[the two picture tests](../../../../docs/brasswake/SECOND.md).

The shore stays beside the panel on a wide screen and above it on a phone. Hold, focus or hover over a thing for its
name and use. Tap a place to choose one item. Drop here leaves it in reach until you walk away. The shoulder stays
separate. Nell shows the price on the action, including eight coins for four lengths. Her prices are unchanged.

The yard and island use the same forecast. Choosing Answer, Back or Bread updates it before the beat resolves. The fight
has its own space between the lives and orders. The map spreads thirteen choices around the coast on a phone.

## What the browser did

| Route       | Input | Words first / peak | Clicks before choice | First action | Clicks or taps | Cast off | Arrival checked |
| ----------- | ----- | ------------------ | -------------------- | ------------ | -------------- | -------- | --------------- |
| Impatient   | Touch | 24 / 64            | 0                    | 0.8 s        | 18             | 1:18     | 1:27            |
| Skips words | Touch | 24 / 63            | 0                    | 2.3 s        | 30             | 1:42     | 1:51            |
| New         | Mouse | 24 / 63            | 0                    | 5.0 s        | 103            | 9:55     | 10:05           |
| Veteran     | Mouse | 24 / 64            | 0                    | 1.4 s        | 9              | 0:33     | 0:42            |
| Ranger      | Touch | 24 / 64            | 0                    | 19.4 s       | 9              | 0:57     | 1:06            |
| Miller      | Touch | 24 / 61            | 0                    | 0.1 s        | 12             | 1:30     | 1:40            |

These are six scripted runs with chosen pauses in Chromium. Touch at 390 × 844 and mouse at 1440 × 900. The clock starts
on the first live frame. The first input is a scripted hesitation. The rook, stem and wheel are available immediately.
The word count uses visible HTML text split on spaces, including controls, numbers and standalone symbols. It excludes
labels drawn on canvas. Arrival is the first check for Enter Bellwick after the nine-second crossing. Times rounded to
the nearest second. Every run checked Mail delivered, activated Enter Bellwick and checked that the town satchel
appeared. Input counts include that last step.

Run `npm run build`, then `node tools/capture/src/island.ts`. Append a name from
`impatient silent new veteran ranger miller` to try just one. The script taps visible targets and saves stills and timed
screen text to `.lab/island/`. It advances animation time and skips drawing between samples on software GL. It knows the
controls and winning timing. These times describe game events. They cannot measure discovery or phone speed.

- **Ranger.** Watch the departure. Fix wheel, go to the yard, risk 34 and Answer on five. Pay for the pole at the wheel.
  Check that the ranger made it home.
- **Miller.** Take sap at once, visit the bench and cart, share a roll and fit the pole. Check the miller at the quay.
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

## Earlier island · What two fresh readers tried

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

## Earlier island · What changed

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
beat two minutes, and even the full route spends long stretches working quietly. The first bell’s cost and the point of
Nell’s seats deserve a test on a real phone.

Nell's prices and the latch paying a scale are local experiments. The rival uses the bout resolver. There is no
networked claimant for a pile, and walking away gives it up. Tools, supplies, coins and trade marks last through
landing. Borrowed combat practice ends with each bout. The latch is a reason to replay, with no return trip from town.
