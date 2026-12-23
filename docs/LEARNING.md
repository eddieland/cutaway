# A Learning wing: what an exploration found

Written 2026-12-23. It is an experiment and a proposal. The two exhibits were merged the same day so that the demo could
be shared, and the human then asked for the third. Three exhibits are playable, **E8.1 Survival of the Furthest**,
**E8.2 Do As I Do** and **E8.3 The Oval Champion**, on one small world: cars seen from above that learn to drive. This
page answers the three questions asked, puts the lessons in order with their cost, and says what to cut.

## In short

- **PyTorch can now run in a page, but it is the wrong thing to put in this one.** Its official browser runtime is
  experimental, about 1.4 MB, and gives a page's script no way to train. PyTorch trains beforehand and referees; the
  page trains live with the gallery's own code.
- **The page needs no new dependency.** A driver is 90 numbers, and one car's step is at most about 3,500 operations.
- **A phone's number is not known yet.** The device pass now measures it: open `/?pass=probes` and read the line
  "Drivers".
- **Build three lessons and stop to look:** evolution, imitation, overfitting. They are built. Then reward. Leave pixels
  and dreaming.

## 1. What PyTorch can do for a page today

How each line was checked: **R** read at the source, **M** measured from the published package, **S** seen only in a
search summary because the site could not be opened from the build machine. Nothing downloaded was run.

There are real ways to run PyTorch in a tab, and all of them call themselves experimental.

- **ExecuTorch, PyTorch's own runtime for devices, has a WebGPU backend.** Version 1.6.0 is on PyPI since 2026-11-04 and
  1.7.0 was tagged on 2026-12-21. Its documentation says "The WebGPU backend is experimental and under active
  development" ([overview][et-gpu], R). It runs a model that was exported beforehand. Its JavaScript interface has
  modules and tensors and no training ([readme][et-wasm], R). Training on the device is coming, though: the backend's
  own page lists "on-device training" among the workflows it has shown, and has a shader for one of PyTorch's optimizers
  ([backend readme][et-back], R). That is a graph prepared beforehand, not a network you change in the page. The project
  states about 1.4 MB gzipped for the shared runtime ([pull request 23944][et-size], R; not measured here).
- **PyTorch itself, compiled to WebAssembly by volunteers, trains on the CPU.** [pyodide-pytorch][pyo-torch] (torch
  2.13.0, 2026-08-10, R) has gradients and optimizers, "does not support WebGPU autograd, optimizers", and is a download
  of "tens of MiB". A second build, from emscripten-forge, reaches WebGPU through a compiler; its phone support and size
  could not be checked (S).
- **Pyodide does not ship it.** Its [open issue][pyo-issue] dates from 2021 (R), and bare Pyodide 314.0.8 is already 6.2
  MiB gzipped (M).

So the split is the likely one: PyTorch beforehand and beside the page, plain weights handed over.

### What could run or train the network on the visitor's GPU

Sizes are kB gzipped of what a page must fetch, measured from the npm packages on 2026-12-23 unless marked. An exhibit's
own budget is 60 kB.

| Option                     | Version, date      | Download          | Phones                                 | Trains?               | Can the lesson be seen?            |
| -------------------------- | ------------------ | ----------------- | -------------------------------------- | --------------------- | ---------------------------------- |
| Our own shaders and script | here               | the exhibit's own | wherever WebGPU is, and script without | yes, as we write it   | all of it: every number is ours    |
| [jax-js][jax]              | 0.1.30, 2026-12-08 | 100               | iOS 26 and Chrome on Android, it says  | yes                   | outputs; its shaders are generated |
| [TensorFlow.js][tfjs]      | 4.22.0, 2024-10-21 | 150               | WebGPU on iOS not checked              | yes                   | tensors; its shaders are hidden    |
| [webgpu-torch][wgt]        | 0.3.5, 2023-05-11  | 26                | not stated                             | gradients only        | small and readable                 |
| ExecuTorch                 | 1.7.0, 2026-12-21  | 1,400, stated     | its demo asks for Safari 26            | not from JavaScript   | only what the model returns        |
| [LiteRT.js][litert]        | 2.6.0, 2026-10-22  | 3,200             | "desktops and mobile browsers"         | no                    | only what the model returns        |
| [ONNX Runtime Web][ort]    | 1.31.1, 2026-10-26 | 7,200             | its own table says no for iOS WebGPU   | [no, since 1.20][o20] | only what the model returns        |

**What a dependency would buy.** Only jax-js is worth a question. It would work out gradients for any network, so a
bigger or a stranger one (a camera's convolutions, a memory) would not need its backward pass written by hand. It costs
100 kB, more than an exhibit's whole budget, and the thing being taught would happen inside it. Not for these lessons.
Ask again if "driving from pixels" is ever built.

## 2. How many cars

**Operations.** One car, one step of 1/60 s, from `gfx/driver-step.tsl.ts`:

| Part                                                       | Arithmetic, about | Reads from memory       |
| ---------------------------------------------------------- | ----------------- | ----------------------- |
| Sense: 7 rays, at most 14 looks each, 4 grid points a look | 2,700 to 3,200    | at most 392 grid points |
| Think: 80 multiply-and-adds, 10 biases, 10 squashes        | 180               | 90 weights              |
| Drive: speed, heading, place, progress, crash              | 50                | 5 grid points           |

Sensing is most of it. The network, the thing people expect to be heavy, is a twentieth. The count of a look (27 to 33,
by how a blend is counted) was taken by the reviewer from the shader that three generates. Most rays stop well short of
14 looks, so the total is a ceiling.

**A frame.** The exhibit's opening state is 4,096 cars at 6 times real time: 24,576 car-steps a frame, at most 86
million operations and 12 million reads, 2.4 million looks in all. The gallery has one measurement to hold beside it.
Spike SR2 walked about 185,000 rays a millisecond on the iPhone at about 90 box tests each: 17 million box tests a
millisecond. If a look costs what a box test costs, the crowd's sensing is a fraction of a millisecond there, and 16,384
cars at 30 times speed (48 million looks) about 3 ms. That is an estimate from another shader, not a measurement.

**Memory.** 360 bytes of weights a car, held twice while breeding, and 32 bytes of state. 4,096 cars are 3.1 MB; 16,384,
the slider's end, 12.5 MB. WebGPU promises every page 128 MiB in one buffer and 8 storage buffers a shader stage
([specification][webgpu], R). The kernels use six at most. Neither is close.

**What is measured, and by whom.** The device pass has a new probe, "Drivers". It drives 4,096 cars with the exhibits'
own kernel and PyTorch's weights, checks 512 of them against script after 60 steps, then doubles the work until one
dispatch takes 40 ms and reports car-steps a millisecond. It also measures E8.1's GPU state as a row of its own. **To
answer for a phone:** open `/?pass=probes` on it and read that line; the whole pass gives the frame times.

The build machine has no GPU. Its software one agrees with script on all 512 cars. Its speed says nothing about a phone
or a desktop, so none is given here.

**Drawing may cost more than thinking.** A car is 80 triangles, so 4,096 are 328,000. If the phone's frame is long, the
fix is a simpler car, and the pass's per-pass times will say which it is.

## 3. How advanced it can get

Two limits, and the first comes sooner.

**Clear.** The network on screen is 18 dots and 80 lines. Every line can be followed, and a ray on the road has the same
color as its dot. At 16 hidden neurons it is 160 lines and still a picture; at 64 it is a haze. A second hidden layer
costs a way to say what it is for.

**Quick.** What a visitor will wait for is about 30 seconds.

| Step up                        | Weights                            | What it takes                                                                                                                              | Verdict            |
| ------------------------------ | ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ | ------------------ |
| Rays and one small layer       | 90                                 | seconds, live                                                                                                                              | built              |
| Learning from reward, same net | about 200                          | a minute or more, live, by estimate; needs a spike                                                                                         | next, with care    |
| Cars that see each other       | about 200                          | a neighbor search each step, as E4.4 has                                                                                                   | clear; not yet     |
| Driving from pixels            | thousands to millions              | published runs on a similar game take [4 million steps][zoo], and some still fail                                                          | trained beforehand |
| A car that dreams its track    | 4.8 million, in [World Models][wm] | 10,000 drives to learn the dream, then about 1.8 million more to train a driver on what the dream model sees (our product of its settings) | cut                |

A 4.8-million-weight model is 19 MB as plain floats. A phone could hold and run it. Nobody could see why it works, and
the gallery's promise is that you can.

**Same seed, same result?**

- **In script: yes, to the bit, on one browser.** Two tests hold it. `Math.sin`, `Math.cos`, `Math.tanh` and
  `Math.atan2` may differ in their last digit between browser engines, and training magnifies a last digit.
- **On a GPU: the dice yes, the driving not promised.** Every random number comes from a hash in whole numbers, which
  WGSL defines exactly, so every device draws the same. Floats are another matter: WGSL lets a device round either way,
  reorder a sum, fuse a multiply and an add, and gives `tanh`, `sin` and `cos` an allowed error ([WGSL, section
  15.7][wgsl], R). One car can clip a curb on one phone and miss it on another, become another champion, and from there
  the histories part. The lesson is the same; the generation numbers are not.
- **Your own driving is never the same twice**, so E8.2 repeats only for the demonstrator.

## The lessons, in order

Sizes are the roadmap's: S is a session or two, M several, L a week of them. The order is by what each needs before it.

### 1. Survival of the Furthest: evolution. Built, as E8.1

- **Do.** Watch; turn "Best have children" off; draw a road with a finger; change how different children are.
- **See.** Confetti becomes one color: the crowd's families die out until a few are left. Yellow flags climb round the
  track with each record. One car's rays and network are lit as it drives.
- **Break.** Pick parents blindly. Everything still changes and nobody learns: after nine generations the typical car
  still gives out at 2% of a lap, against 42% with the choosing on (the two capture shots, same seed). Turned off in the
  middle, a trained crowd forgets: over twelve generations from the tenth, the typical car fell from 45, 45 and 60% to
  7, 8 and 29% (three seeds, in script).
- **On the GPU.** All of it: sensing, thinking, driving, judging, breeding. Without WebGPU, 192 cars in script.
- **Learns in.** 20 seconds. On the exhibit's own clock the typical car goes from 2% of a lap to about 45% in 11 to 27
  seconds (192 cars, three seeds), and the first full laps come at 35 to 50 seconds.
- **Needs before it.** Nothing. It has no calculus and no examples, so it opens the wing.
- **Left to do.** S. A phone's numbers, and what the review and the human change.

### 2. Do As I Do: imitation. Built, as E8.2

- **Do.** Drive a lap. Let go. Turn "Show it slips" on.
- **See.** A hundred copies of you leave your line and most crash. With slips they stay on.
- **Break.** Slips off, which is how it starts: the failure is the lesson. Over thirty seeds of the exhibit as it runs
  untouched, at most 55 of 100 copies last the first round and at most 36 the fourth, mostly none. Four rounds after the
  switch 98 to 100 last, although the network now misses the teacher's moves by _more_: about 8% instead of 6
  (`node tools/referee/src/roads.ts slips 1`, and so on).
- **On the GPU.** Drawing only. Backpropagation for 90 weights and 64 examples is too small a job to be worth sending.
- **Learns in.** During the lap you drive; slips take hold within a round, about six seconds. If you drive yourself,
  nothing visibly learns until your lap is done, which is over half a minute: E8.1 is the one that wins people in the
  first 30 seconds.
- **Needs before it.** To have seen the network once, so it comes second.
- **Precedent.** [DAgger][dagger] (2011) found it on a kart game: more laps "are all very similar and do not help the
  learner to learn how to recover from mistakes". [PilotNet][pilot] (2016) found it on real roads: "The network must
  learn how to recover from mistakes. Otherwise the car will slowly drift off the road." (Both R.)
- **Left to do.** S. Whether real thumbs fail as reliably as the simulated ones.

**Two things the build taught**, both worth telling a visitor. The slip's answer must include _slowing down_: steering
back at full speed, at most 30 of 100 survive the fourth round over the same thirty seeds, mostly none. And a teacher
who wobbles teaches recovery by accident. A first version eased off in bends for the visitor, and that hidden help alone
made most copies of a simulated thumb survive without slips (a throwaway simulation, not kept), so it was taken out. A
sloppy driver's copy can beat a perfect driver's.

### 3. The Oval Champion: overfitting. Built, as E8.3

Asked for by the human on the evening of 2026-12-23, after the first two were live.

- **Do.** Let the crowd master an oval. Tap one of twelve small roads and watch the champion try it. Turn "Many roads"
  on. Then draw a practice road of your own.
- **See.** A wall of twelve small roads, each with a tick or a cross, beside a practice score of 100%.
- **Break.** "Many roads" off. It opens off, like E8.2: the failure is the lesson and the switch is the cure.
- **On the GPU.** Nothing but the drawing. 192 drivers are enough, and script steps them on every device.
- **Learns in.** 8 to 11 seconds for the oval, and 9 to 11 more after the switch for the first new roads.
- **Needs before it.** Lesson 1.
- **What was found.** This lesson nearly did not exist. A champion bred for 26 generations on E8.1's opening road lasted
  20 seconds on 58 to 60 of 60 new roads: seven distances leave nothing to learn by heart, and that road has every kind
  of bend. E8.3's exam is stricter, a whole lap, and one such road alone gives 0 to 11 of 12 there, up and down. Bred on
  an **oval**, champions passed 0 of 12 on five seeds of eight, 1 on two, and 7 on one: they had learned "turn one way".
  Bred from there on four roads, all eight passed 11 or 12. On 60 roads that nothing was tuned on it is the same: 0 or 1
  on seven seeds and 38 on one, then 51 to 60. So the lesson is about _what the examples leave out_, not about too many
  weights. The table is in `exhibits/oval-champion/NOTES.md`.
- **Left to do.** S. A phone's numbers, and what the human changes.

### 4. Careful What You Wish For: reward. Size M, after a spike

- **Do.** Write the reward with three sliders: speed, progress, staying alive.
- **See.** One car improving by trial, and the reward adding up over its head as it drives.
- **Break.** Pay for speed and not for progress: it should find that circling on a wide bend pays. That is a guess until
  a spike shows it.
- **On the GPU.** 1,024 cars collecting tries, and the update, which is worth sending at that size.
- **Learns in.** Not known. By estimate one to two minutes, the slowest of the four. The spike is to find out.
- **Needs before it.** Lessons 1 and 2. A cheaper half exists: give E8.1 the sliders and let _evolution_ find the
  loophole. It teaches the same warning in S, and I would build that first.

### 5. What the network sees. Not an exhibit: part of all of them

The rays, neurons and gauges are drawn in all three exhibits already (`gfx/brain-view.ts`). By itself it would be a
diagram, with nothing to break.

### 6. Set the weights by hand. Cut as an exhibit

Ninety sliders is not a game, and four sliders is another network than the one that follows. The feeling that it is hard
is worth 20 seconds: a tap on a line in E8.1's network that flips its sign, and the crowd's next bend. S, as an
addition, if the wing is accepted.

### 7. Driving from pixels, and a car that dreams its track. Cut

Neither fits 30 seconds or 60 kB, and neither can be seen through. If one is ever wanted, it is pixels: trained
beforehand by PyTorch, showing which pixels it looks at. L, and the one place where jax-js should be asked about again.

## What it cost, and what I would do

| Piece                                                             | Size | State |
| ----------------------------------------------------------------- | ---- | ----- |
| The world: network, car, road, drawing, camera, pencil            | M    | done  |
| Evolution, in script and on the GPU                               | M    | done  |
| Imitation, checked against PyTorch                                | M    | done  |
| The referee, the driver trained beforehand, the device-pass probe | S    | done  |
| Loose ends of all after a phone and a reader                      | S    | open  |
| Overfitting on the oval                                           | S    | done  |
| Reward sliders on evolution                                       | S    | open  |
| Reward by trial: a spike, then an exhibit                         | M    | open  |

**Recommendation: yes to a small wing of three, then look.** The three are built. Play them on a phone, then let the
reward sliders decide whether reward by trial is worth its M. Cut hand-set weights, pixels and dreaming.

## The referee

`tools/referee` is a small uv project of its own: PyTorch 2.16.0 and nothing the page can see.

- `referee.py` writes PyTorch's answers for the page's own math: what the network says, all 90 gradients, the weights
  after 1, 2, 10 and 50 Adam updates, and evolution's parents and children. The unit tests hold `technique.ts` to them,
  to 1e-6 (1e-5 after updates).
- `train.py` trains drivers on 1, 3, 10 and 200 roads beforehand and writes plain weights. The last is
  `packages/sim/src/schooled-driver.ts`: 90 numbers, no format and no runtime. E8.2 can seat it ("The crowd is"), and
  the probe drives with it. It is the same small network as the page's: a bigger one was not needed, because this one
  already drives all 60 roads of the exam.

CI does not run Python for this: the fixtures are committed, and the README there says how to write them again.

## For the human to decide

1. Yes, no, or smaller. The gallery's subject is real-time graphics; this wing is about learning. E8.1 leans on it (a
   crowd stepped, judged and bred on the GPU). E8.2 does not.
2. Whether E8.2 may start with its switch off. Every other exhibit starts healthy. Here the failure is the point.
3. Whether the captions carry it. They are drafts; yours are the last step.

[et-gpu]: https://github.com/pytorch/executorch/blob/v1.7.0/docs/source/backends/webgpu/webgpu-overview.md
[et-wasm]: https://github.com/pytorch/executorch/blob/v1.6.0/extension/wasm/README.md
[et-back]: https://github.com/pytorch/executorch/blob/v1.7.0/backends/webgpu/README.md
[et-size]: https://github.com/pytorch/executorch/pull/23944
[pyo-torch]: https://github.com/mmtftr/pyodide-pytorch
[pyo-issue]: https://github.com/pyodide/pyodide/issues/1625
[jax]: https://github.com/ekzhang/jax-js
[tfjs]: https://github.com/tensorflow/tfjs
[wgt]: https://github.com/praeclarum/webgpu-torch
[litert]: https://www.npmjs.com/package/@litertjs/core
[ort]: https://github.com/microsoft/onnxruntime/blob/main/js/web/README.md
[o20]: https://github.com/microsoft/onnxruntime/releases/tag/v1.20.0
[webgpu]: https://www.w3.org/TR/webgpu/
[wgsl]: https://www.w3.org/TR/WGSL/
[zoo]: https://github.com/DLR-RM/rl-baselines3-zoo/blob/master/benchmark.md
[wm]: https://arxiv.org/abs/1803.10122
[dagger]: https://arxiv.org/abs/1011.0686
[pilot]: https://arxiv.org/abs/1604.07316
