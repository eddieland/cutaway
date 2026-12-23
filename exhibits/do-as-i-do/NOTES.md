# E8.2 Do As I Do

Teaches: imitation: a network copies how you drive, and fails where you never showed it what to do. Needs: basic. **An
experiment** (D91): built to help decide on a Learning wing, `docs/LEARNING.md`.

## Beats

- Hook: you drive a lap with a thumb or the arrow keys. Then you let go, and a hundred copies of you take over. Until
  you push, a demonstrator drives.
- Reveal: your line stays on the road in yellow. The copies start on it, each knocked a little to the side, and most
  leave the road, although "misses you by" has been falling all along.
- Break it: Show it slips, off when the page opens, because the failure is the lesson. On, half of every lesson is made
  up of slips: green dots beside your line, each with the way back. The copies stop crashing, and miss your moves by
  more.
- Play: drive again, well or badly; how far the copies are knocked; draw a road neither of you has seen; seat the driver
  that PyTorch trained beforehand.
- Captions (max five): first drafts in `src/lesson.ts`, yours to rewrite.

## Technique

`technique.ts` is backpropagation and Adam for one small network, written out and explained. `classroom.ts` is what
happens around it: writing examples down, making slips, letting the copies loose. Neither draws.

- An example is written every third step: what the car senses, and what you did. The last second before a crash is
  forgotten.
- A slip is an example nobody drove: the car up to 4 m beside your line and turned up to 46 degrees, and the answer
  "ease off and steer back to your line".
- Four lessons of 64 examples a step, in script. It is too small a job to be worth sending to a GPU.
- Time waits while you do not push, so letting go never teaches the network to do nothing.

What three feature is switched off: none does this job.

Headless tests: the network's answers, all 90 gradients and the weights after 1, 2, 10 and 50 updates are PyTorch's
(`src/pytorch.json`, written by `tools/referee`); copies of a clean lap crash and copies that saw slips do not, though
they miss by more; the same seed teaches the same driver.

## What the build found

- **A slip's answer has to include slowing down.** With steering alone at most 30 of 100 copies last the fourth round,
  mostly none; with the pedal eased as well, 98 to 100 (seeds 1 to 30, `node tools/referee/src/roads.ts slips 1`).
- **Hidden help hides the lesson.** The first controls eased off in bends for the visitor. Copies of simulated thumbs
  then mostly survived without slips, because the visitor's own driving already showed them how to recover. Without the
  help about half or fewer last, and nearly all with slips. The simulated thumbs were a throwaway script: only real ones
  settle it.
- **A wobbling teacher is a better one.** For the same reason. The last caption sends the visitor to try it.

## Targets

- Headline: copies on the road, of 100.
- Budget at risk: script, 5 ms. Two steps of 100 copies and four lessons a frame.

## Spikes

None. Whether real thumbs fail as reliably as simulated ones is for people to say.

## Prediction (before building)

## Measurements

| Device | Headline number | CPU ms | GPU ms | Notes |
| ------ | --------------- | ------ | ------ | ----- |

## What surprised me

## Explanation, in my own words

_For the human._

## Device quirks found

None yet. It has not run on a phone.
