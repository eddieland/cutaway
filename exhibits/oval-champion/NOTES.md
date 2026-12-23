# E8.3 The Oval Champion

Teaches: overfitting: full marks on the road it practiced on, and off the road on every new one. Needs: basic. **An
experiment** (D91, D92), the third of the Learning wing, `docs/LEARNING.md`.

## Beats

- Hook: a crowd learns an oval in about ten seconds and its champion laps it without a mistake. Beside it are twelve
  small roads it never saw, each with a wreck and a red cross.
- Reveal: tap a small road. The camera drops onto it, and the champion drives it at the speed of life, rays and all,
  again and again (`replay.ts`): it learned to keep turning one way, by about as much as an oval needs, and most often
  it is off the road within seconds. A cross marks the place.
- Break it: Many roads. Like E8.2 it opens on the failure, and the switch is the cure. On: the same drivers practice on
  four roads, and the wall turns green. Off: a new crowd that knows nothing but the oval.
- Play: draw the practice road yourself. Can one road teach everything? Bends both ways are what it takes. And how fast
  time runs.
- Captions (max five): first drafts in `src/lesson.ts`, yours to rewrite.

## Technique

`technique.ts` is the part this exhibit is about: marks for practice, the exam, and what a road has to teach. The
drivers and the breeding are E8.1's, moved to `packages/sim/src/breeding.ts` when this exhibit needed them too.
`school.ts` runs practice and exam side by side.

- **The exam teaches nothing.** Its results are shown and `breed` never hears of them; a test swaps the exam roads and
  gets the same crowd to the bit.
- **The roads were not picked.** `node tools/referee/src/roads.ts wall` writes the first four of one seed and the first
  twelve of another, every other one turned round. A steady hand can drive them all, which a test checks.
- **But the design was tuned on them.** The spike that chose the crowd's size, the marking and four roads was judged on
  24 roads of the exam's seed. So the claim is checked on 60 roads of a third seed (`roads.ts fresh 1`): seeds 1 to 8
  pass 0, 0, 1, 38, 0, 0, 1 and 1 of 60 after the oval, and 60, 60, 60, 51, 59, 58, 56 and 60 after many roads.
- **Which kind of overfitting.** The textbook's learner memorizes its examples and fails on more of the same kind. This
  one cannot memorize a road; its examples were all of one kind, and the exam asks for others. A teacher may call that
  practice that does not represent the exam. Either way practice cannot show it, and unseen roads can.
- **The replay is not the exam.** The exam runs as fast as the crowd learns, and a champion that wrecks at once is done
  in a fifth of a second. The first reviewer tapped a road and saw only a parked wreck.
- **No cross on a road that is going well.** It lights up once a new champion is 15% of the way round, so that the wall
  answers the switch before the first tick.
- **A driver drives all the practice roads, and its marks are added up**, a lap at most on each. Other ways, tried in a
  spike that was not kept, on 24 new roads: a new road every generation (10 to 23 after 30 generations, by seed); meters
  instead of laps with the oval among the four, where the champion went on changing and the exam jumped about (11 to
  24); two or three roads (10 to 23, too noisy for a slider that says "more is better").
- **Full marks end the search.** On a tie the champion stays, so once it gets round every practice road it is the same
  driver every generation, and the wall holds still.
- **Switching off starts over.** A champion of many roads that goes back to the oval keeps passing the exam: the oval
  cannot tell what it knows, so nothing would be seen to break.
- **A fixed amount of driving an update, not of time**: 1,536 car-steps. The crowd on four roads is 768 cars, so time
  runs at 1 with all of them on the road and speeds up as they crash, to 8 at most. It is a count, so the same seed
  gives the same history on a slow phone.
- All in script. 192 drivers are enough (48 were not: twelve generations after leaving the oval they passed 10 to 19 of
  24), and E8.1 has already shown the crowd on the GPU.

What three feature is switched off: none does this job. The sixteen lands are one instanced draw from one texture, the
crowd is another, the twelve champions a third.

## Targets

- Headline: new roads passed, of 12. It is 0 beside "practice, % driven: 100", and that pair is the lesson.
- Budgets at risk: script, 5 ms. 1,536 car-steps an update are a third more than E8.1's 1,152, and with four roads 768
  cars are handed to the renderer each frame. Laying seventeen roads before the first frame is about 18 ms each on the
  agents' machine, once.

What the exhibit does by itself, in script, seeds 1 to 8 (`node tools/referee/src/roads.ts champion 1`):

| Seed | Exam after six generations on the oval | Exam of each champion bred on four roads |
| ---- | -------------------------------------- | ---------------------------------------- |
| 1    | 0                                      | 11 12 12 12 12 12 12                     |
| 2    | 0                                      | 8 12 12 12 12 12 12                      |
| 3    | 1                                      | 11 12 12 12 12 12 12                     |
| 4    | 7                                      | 12 9 11 11 11 11 11                      |
| 5    | 0                                      | 6 9 11 12 12 12 12                       |
| 6    | 0                                      | 11 8 11 11 11 11 11                      |
| 7    | 0                                      | 5 6 9 12 12 12 12                        |
| 8    | 1                                      | 9 11 12 12 12 12 12                      |

Seed 4 is worth a look: its oval champion happens to pass seven. Practice gave it full marks either way, which is the
point: the practice score could not say.

On the exhibit's clock the oval takes 8 to 11 seconds and the first ticks come 9 to 11 seconds after the switch. One
road with bends both ways (E8.1's opening road, seeds 1 to 4) gives 0 to 11, and goes up and down.

## Spikes

None left. The one that shaped it is under Technique.

## Prediction (before building)

## Measurements

| Device | Headline number | CPU ms | GPU ms | Notes |
| ------ | --------------- | ------ | ------ | ----- |

## What surprised me

## Explanation, in my own words

_For the human._

## Device quirks found

None yet. It has not run on a phone.
