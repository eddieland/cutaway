# Under the bells

[What to listen for](../SOUND.md) ranks the signals. Open `/sound.html` over HTTPS or localhost. The walk is 300 beats.
A place played on its own keeps going. The Mix controls save separate music, effects and caption settings on this origin
for the next visit to any of the prototypes. The phone filter is local to the listening page. Zero both sliders to play
with captions and no audio context. A game's mute also turns on captions.

## One clock

The game already owns time. Use the resolution call for the downbeat in a fight. Preserve the current phrase and any
ringing voices, thin the next ones to quiet work strokes, and advance them with the resolver. The belt sounds on
resolution, never on the press. The next warning starts 113 ms into the new beat. A light catch 306 ms in offers an
Answer within reach. The opponent can still move. The sound never samples future rolls. The suspended tower is A3, with
fifths, fourths and minor thirds. At dusk a small bell carries its fifth across the river.

The room's strip plays beats 1–5 of Bow Pure against the Malt rook, seed 4. On two, ten damage and a wing lift. Answer
on three, deal eleven and take three. The second peck misses. On five the rook has two health. All five pictures sit
over the same five 600 ms buffers that the score describes. Rehearse on the same seed with **Fight by ear**. A, B, E and
F queue Answer, Back, Eat and Flare. The next bout advances the seed.

The town uses the HUD hour, the listener's position, nearby movement and the closest tool. The harness stands in for
traffic on the road. There is no new pack animal. Elsewhere the isolated places are studies. The island uses the
shoulder or the twelfth occupied place for the heavier step. The old town only has item counts, so uses twelve items.
The sound design never changes what the player carries or what they can do.

## Synthesis and mix

- `forge.ts` renders mono at 24 kHz. The bell ratios are approximate physical modes relative to the prime. These are
  design values, no recordings or measurements of a particular bell. Split doublets beat against one another. The hand
  adds exponential loss after 370 ms. Air loss, level and two reflections carry distance. Friction is seeded noise
  through a damped resonator. Boot heels, toes and a late buckle share the same surface.
- Each sound has a waveform, peak-hold spectrum (2,048 samples, Hann window, half overlap, logarithmic frequency) and an
  unweighted 10 ms RMS trace. RMS shows energy over time. Perceived loudness still needs a listener.
- A single mono AudioWorklet mixes into both ears. Every sound is made locally and copied into the worklet on first use.
  A beat travels as one message. Twelve slots include delayed attacks. At most three neighboring swings play. A higher
  rank steals the weakest slot, with a short fade on the cut. Warnings outrank readiness and Answer, then contacts,
  ground, crowd and music. Alerts reduce ground, crowd and music to 18%, with an 11 ms attack and 220 ms release. The
  output bends smoothly below full scale. The speaker check uses first-order cuts at 380 Hz and 4.2 kHz.
- The scheduler varies rests, material, pitch and replies without restarting a recorded phrase. For each of seven places
  the test compares all 1,001 minute-long windows starting in the first ten minutes. No two have the same sequence of
  cue names and gaps. A familiar noise or an irritating rhythm could still stand out.

## What the numbers heard

Run `node --test apps/lab/src/old-world/sound/*.test.ts` from the repository root. The application tests sit outside the
repository's default test glob. The bot is a matched filter. It knows the isolated waveforms and the public beat. Its
only argument is the first 9,600 mono samples of a mixed beat, including the previous tails, yard and twelve competing
swings. It can send one order. Only the scorer sees the opponent, the ledger, the dice or the expected tell. The control
shoots automatically without orders. Both use Bow Pure, seeds 1 through 64, fresh supplies.

| Encounter  | Due tells | Full band wins | Phone filter wins | No orders |
| ---------- | --------: | -------------: | ----------------: | --------: |
| Malt rook  |       149 |             64 |                64 |        64 |
| Kiln ram   |       223 |             63 |                63 |         4 |
| Fen latch  |       381 |             35 |                35 |         0 |
| Prize bout |       140 |             59 |                59 |        20 |

Zero wrong or spurious due tells in either run. The two-beat scrape is not due. This is a synchronized digital test. A
first pass confused the second peck with the first because their wing noise overlaps. Raising the required projection
onto the first peck fixed that error. This says nothing about microphone pickup or a human's reaction time.

Two fresh readers received only anonymous side-by-side renders of three pairs with fixed scales, 1.8 seconds each. The
second saw the opposite order in every pair. Both picked the same three signals.

| Question       | First sheet A / B      | Votes on first / reversed | What they used                                                   |
| -------------- | ---------------------- | ------------------------- | ---------------------------------------------------------------- |
| Nearer         | Small far / small near | B / A                     | Louder onset and stronger treble, high confidence                |
| More dangerous | Crush / nip            | A / B                     | Three rough bursts and stronger bass, moderately high confidence |
| Good outcome   | Empty / Answer         | B / A                     | Tonal peaks and a long smooth decay, moderate confidence         |

They did not hear the sounds. Six choices on three pairs cannot tell us if a player feels rewarded, knows to dodge,
likes the dusk balance or gets tired of the place. The listening room ends with ten questions for that player.

## Cost

After `npm run verify`, run `node --expose-gc tools/capture/src/sound.ts`. The script checks for no context on arrival,
nonzero output after a tap and a muted Answer with no context. It saves a narrow screen under `.lab/sound/`. The bottom
of the page offers the same mixer workload for a phone.

The busy beat offers 23 voices, including twelve bystanders, a tell and two sides making contact. Three music voices
lose their slots and nine neighboring swings give way. The peak is twelve. A complete bank takes 5,911,600 bytes of PCM
per copy. Budget up to 11.3 MiB for the main thread and worklet together, plus browser overhead. A game only creates the
sounds it uses.

- Chromium on this cloud desktop rendered 10.2 seconds at 48 kHz in 128-frame blocks. Five warm ratios of wall time to
  rendered time were 0.17, 0.14, 0.22, 0.17 and 0.15 percent. At 6× CPU throttling they were 1.21, 1.33, 1.11, 0.81 and
  1.57 percent. Median **0.17%** and **1.21%** of one core. Throttling is a proxy. No physical phone was available.
- In Node 24.22.3, a warmed three minutes of the mixer used 0.19% of a core, with 54,520 bytes of net heap growth and
  zero observed collections. An earlier run had 223 collections. Guarding both interpolation reads stopped an
  out-of-bounds read at the tail that made V8 box samples. Net heap growth is not total allocation.
- These figures exclude cold synthesis, message copies, scheduling, captions, graphics, hardware and driver latency. The
  worklet reuses voices. The producer allocates event lists and messages per active beat. First-use synthesis, Bluetooth
  delay, device power use and audible clipping or masking need separate phone checks.
