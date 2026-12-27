# Bellwick, twelve in a line

Open `/workshop/figures`. Body changes the measurements independently of the clothes. Hands selects an idle gesture. A
weapon, carrier or basket takes precedence. Scrub Tick to check a contact pose or drag the figure to see the other side.
In town the player wears the red and gold device. The crossing uses the travelling coat.

## Silhouette

The first 1,200 people in town seed 812 average 7.53 anatomical heads from sole to crown, measured upright without hat
or hair. The previous brief measured 6.7. The head is 0.2695–0.2785 tiles tall. Mean shoulder spacing is 83.5% of the
old pattern, upper arm girth 78.8%, and hip height 0.986 tiles, up from 0.85. Stature averages 1.75 m on the reference
board's scale. The two extremes are resident 1045 at 1.48 m and resident 168 at 1.99 m.

`bodies.ts` shuffles a deck of eight cuts and draws the measurements with a separate random stream for each resident.
This keeps changes to faces and bodies from changing anyone's route or dyes. Frame affects shoulders, chest and hips,
mass affects chest, waist, cheeks and jaw, and stature influences reach. Smiths, dairy workers and ferry workers get a
24% chance to favor the broad, wide-hipped or rangy cut. The first 1,200 have 196 average, 205 rangy, 193 broad, 98
stout, 98 slight, 95 bent, 217 wide-hipped and 98 young frames.

The shoulder, waist and pelvis have separate transforms. A neck joins the independently turning head to the collar. The
knees, loose heel and belt shift the resting weight onto one side. Leg length and mass set the cadence and sweep. A
small grid samples passers five times a second. Head turns ease between samples. At distance the angle slots carry
packed gait, height and width through the last two meters of the rig blend. The close pose palette costs 1,872 bytes per
posed resident, up from 1,536. All three detail levels still instance one mesh per outfit per pass.

## What caused the snow

The material generator stamped high-contrast dashes and isolated dots onto the cloth swatch. The shader interpreted the
green wear mask as pale thread and mixed cream into the brightest samples. A second highlight brightened hems. Both
paths are gone. The swatch test checks every wool and linen texel, including the mask. The unused random draws keep
stone and tile patterns stable. On Low the weave is omitted, with the planes, leather sheen, pale linen and brass still
carrying the material differences. On higher settings broad pressure folds shade the waist and sleeves.

## Three independent reads

Both rows used `crowd(build()).slice(0, 12)` in creation order. The front and profile pictures showed A above B with
position numbers. A second shuffle using `dice(812)` chose five columns for a three-quarter view. The three readers saw
only the pictures and the same questions, one reader at a time. No one had seen the plan. All three chose B, matched 02,
04, 01, 08 and 10 in order, called 07 the elder and identified 06 and 11 as strong.

- The first saw a stocky blue guard, small white-capped worker, ginger-bearded burgundy wizard, slight purple wizard and
  tall aproned worker. The side view exposed jutting skirts and floating cans. We eased the resting knee and hung the
  cans from a wire bail held in the hand.
- The second saw both milk carriers and the same five identities. We shortened the relaxed fingers and visible neck and
  folded the coif around the locks in place of its sharp side flaps.
- The third still saw rigid hands, capes standing away from the back and two very similar milk carriers. We varied the
  resting wrist, brought the idle cape closer and varied the apron edging and resting mood. The three five-for-five
  scores precede these last refinements.

## Checks and limits

`bodies.test.ts` repeats the sword contact, tool grip through a fall and seat-height checks on the shortest and tallest.
`cloth.test.ts` slices the animated skirt and projects through the cape during walks, turns, stops, six tools, three
loads, sitting and the wheel pole. The standard build gets 48 samples per action and the two extremes get 16 each. A
separate 12-sample sweep covered the smallest and largest waist in every cut. The fall rotates the palette, then limits
loose cloth at the floor. These checks bound sampled intersections. They cannot rule out every collision between
triangles, garments, props, the ground or adjacent people. The fingers are two hinged groups and a thumb. The seated hem
still forms a shelf, and a falling body moves as a unit. A two-handed task hides the dairy can.

## Frame budget

Compare `fece20b` with this branch. Use the same game clock, display sizes and Low sampling method as
[the first figure study](FIGURES.md#timing-and-reproduction). Chromium 156.0.8078.79, SwiftShader, WebGL 2, DPR 1.
Counts include the camera and shadow passes. Each cell gives submitted triangles and draw calls for the first frame.

| Scene        | View       |       Figures |        Bodies |
| ------------ | ---------- | ------------: | ------------: |
| Town Low     | 390 × 844  | 282,048 / 100 | 281,932 / 100 |
| Town High    | 390 × 844  | 334,679 / 116 | 334,469 / 116 |
| First Island | 390 × 844  |  142,380 / 40 |  142,334 / 40 |
| Town Low     | 1440 × 900 | 338,142 / 109 | 337,918 / 109 |
| Town High    | 1440 × 900 | 397,615 / 129 | 397,205 / 129 |
| First Island | 1440 × 900 |  143,105 / 39 |  143,029 / 39 |
| North gate   | 1456 × 828 | 386,826 / 120 | 386,576 / 120 |

The gate view uses High, starting position, a wheel delta of −1200 and game time 17.43 seconds (14:19 on the dial). Both
street frames use the same fixed 12 Hz simulation steps and final fractional step. The changed gait puts feet in
different places. On the first Low frame at 390 × 844 the people account for 29,342 triangles, down from 29,458. A close
robe goes from 1,513 to 1,525 triangles. Omitting buried trim caps on the middle mesh brings that robe from 320 to 310.
The same silhouette takes 47 triangles at distance. The sky now goes into the last ground batch. An A/B capture at 390 ×
844 after that reorder had zero differing pixels.

### Low timing in milliseconds

Skip the first six frames, then take the median and nearest-rank 95th percentile of 24 real frame intervals. The
callback includes the simulation and submission work. The game advances at 60 Hz on the test clock. The phone-sized runs
use the same software renderer as the wide runs. No device data is available.

| View and run            |  Figures interval |   Bodies interval | Figures callback | Bodies callback |
| ----------------------- | ----------------: | ----------------: | ---------------: | --------------: |
| 390 × 844 isolated pair |     749.9 / 899.9 |     616.7 / 716.5 |        3.1 / 5.3 |       2.5 / 5.2 |
| 390 × 844 first pass    |     683.3 / 733.4 |     666.7 / 800.0 |        2.3 / 4.9 |       2.9 / 9.1 |
| 390 × 844 busy repeat   |   850.0 / 1,083.3 |   933.3 / 1,166.6 |        3.7 / 6.1 |       5.0 / 9.6 |
| 1440 × 900 first pass   | 2,866.6 / 3,283.3 | 2,799.8 / 3,149.9 |        3.0 / 5.1 |       3.2 / 5.6 |
| 1440 × 900 busy repeat  |                 — | 3,133.2 / 3,783.2 |                — |      3.6 / 15.0 |

Use the isolated pair for the phone comparison. The background gallery capture was paused for both halves of this pair,
then resumed. The other timings share the renderer with that workload, which changes from exhibit to exhibit. The first
pass preceded the final pack, glances and sky draw order. The busy repeat preceded the fall floor clamp. The busy repeat
was slower. The results cannot establish a speedup on real phones. To check hardware, use the same two builds on the
same handset with Low, 1,200 residents, a fixed camera and the same clock.
