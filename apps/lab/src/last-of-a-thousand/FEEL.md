# Driving audit

## Before changes, 64ed0c2

In order of impact. Chromium with touch input at 390 × 844, 844 × 390 and 1440 × 900, plus mouse and keyboard at 1440
× 900. The browser runs WebGL in software. These results cannot predict a physical phone's frame rate or audio output.
Replayed seeds 1, 2, 3 and 8 with both drivers at 60 Hz, tracking cars from 6 m behind to 80 m ahead. The overlap below
is the smaller penetration along the two axes of the game's collision boxes, excluding spins.

1. **Can't start or return.** A touch in the middle of Race in portrait left the game on the grid. Again left it at the
   flag. Holding the mouse down over the same button moved its center down 123.03 CSS px. Resume shares that button. At
   desktop size I measured a 4 px drop. Sound moves a slot when the pause button appears.
2. **Stalls eat inputs.** With CPU throttled 4×, some gaps between pictures exceeded one second. The game applies the
   most recent input to up to 30 previous ticks, and entirely misses a press and release between frames. The clock loses
   the rest of any gap longer than half a second. Even the stationary title draws every frame. If the display runs at
   120 Hz the camera repeats a pose on every other frame. The motor loops on the audio thread, but its controls and the
   gear dip are held until the next picture.
3. **Contact and jumps.** The gap finder on seed 1 at 10.033 s lost 40.49 m/s in a tick. The opposite kick was +13.33
   m/s on seed 8. Largest player lateral step was 43.5 cm. Rival 34 on seed 1 at 2.950 s moved 71.6 cm across in a tick,
   56.6 cm beyond its lateral velocity. The worst rival longitudinal correction was 59.7 cm. Saw 33.5 cm of rival
   overlap on seed 8 at 24.533 s, 26.8 cm against the player on seed 1. A shove after separation can push another pair
   back together.
4. **Sticky controls.** The first tick of left moves 1.7 cm. After 100 ms of left, the car moved another 54.4 cm in 283
   ms after release, more than the 30.5 cm it moved while held. Rotate under a held steering thumb and it keeps turning.
   The blur handler clears the input map but leaves the yellow button. Pausing and restarting also leave input state
   alive. At the grass limit, holding right then releasing took over 0.18 s to start moving away.
5. **Chase and traffic.** Camera shake has a 9.5 cm amplitude at impact, with an instantaneous lens change from speed
   loss. In portrait the lens stays fixed at 100°. A rival's heading changed 32.54° in one tick on seed 1 at 23.800 s.
   Normal heading updates only every sixth tick. At 20 m the wing and stripe appear and the roof drops 9 cm. Side cars
   vanish 4 m behind the player while still ahead of the lens. During spins the car's pitch rotates with the car instead
   of following the hill.

At 844 × 390 the button rose 2 px. Other button boxes stayed put on press. A mouse could resume at 1440 × 900, the left
key turned and lifting it released the input. Sound toggled, pause froze time, and restarting reset the clock and place.
Rotation changed the picture's aspect correctly. The first full 4× CPU run (844 × 390, seed 8, gap finder) took 274.5 s
to show 180 s, with a median frame interval of 500 ms and a maximum of 2,267 ms. Other browser work shared the CPU. Use
the paired runs below for comparison.

## Repeat on the revised game

| Check                                                            | Before                                      | After                             |
| ---------------------------------------------------------------- | ------------------------------------------- | --------------------------------- |
| Press Race, Resume or Again, portrait / landscape / desktop      | +123 / −2 / +4 px                           | 0 / 0 / 0 px                      |
| Touch Race and Again in portrait                                 | Both missed                                 | Both enter a fresh race           |
| Press and release between two frames                             | Lost                                        | At least one steering tick        |
| Slide left thumb onto right arrow                                | Still left                                  | Changes direction                 |
| Turn the screen under a thumb                                    | Still steering                              | Released, clock continues         |
| Leave and return with a control held                             | Pauses, stale highlight possible            | Paused and released               |
| Click Restart then press Space                                   | Another restart on release                  | Brakes                            |
| First left tick, then total movement at 100 ms                   | 1.7 cm, 30.5 cm                             | 1.9 cm, 33.2 cm                   |
| Extra travel in the next 283 ms with no input                    | 54.4 cm                                     | 25.6 cm                           |
| First inward motion after releasing at the limit                 | Tick 12                                     | Tick 1                            |
| Largest single-tick loss / gain of player speed                  | 40.49 / 13.33 m/s                           | 4.63 / 1.74 m/s                   |
| Largest lateral step, player / nearby rival                      | 43.5 / 71.6 cm                              | 25.0 / 35.7 cm                    |
| Largest rival displacement beyond final velocity, across / along | 56.6 / 59.7 cm                              | 24.5 / 56.4 cm                    |
| Maximum player / rival pair overlap                              | 26.8 / 33.5 cm                              | 0 / 1.6 cm                        |
| Largest rival turn including spins                               | 32.54°                                      | 6.89°                             |
| Camera vertical step change, worst at 60 Hz                      | 23.6 cm                                     | 4.7 cm                            |
| Maximum field of view change in one tick                         | 4.03°                                       | 0.57°                             |
| Maximum camera heading change in one tick                        | 0.60°                                       | 0.34°                             |
| Repeated chase positions in 120 frames at 120 Hz                 | 60                                          | 0                                 |
| Winged cars crossing into near detail                            | Roof jumps 9 cm                             | Same roof height and wing         |
| Audio under a stall                                              | Gear dip and impact held until next picture | The mixer schedules their release |

The camera check used seed 8 with a half-second right, half-second left and three seconds coasting, repeated for 40
seconds. Vertical step change is the difference between consecutive vertical movements. The 120 Hz check counted
identical camera depths during the first second. The picture now projects motion through the fraction of a tick since
the last simulation update and damps the lens and steering offset. A hard impact can still feel abrupt. In the seed 8
bot run at 45.6 seconds, travel in one tick dropped from 1.36 m to 0.22 m while the speed indication settled over
several ticks.

The driving samples use the same grid and driver policies. The paths diverge after the first handling change. For the
displacement check, subtract the velocity at the end of the step divided by 60 from each change of position. This
includes the effects of acceleration and separation. A hard hit can still demand a substantial correction along the
road. Contacts against the player now account for both headings. Rival pairs still approximate rotation, so a mirror or
the corner of a spinning car can still clip.

An independent check on seed 8 used the four local axes of two 4.28 × 1.98 m rectangles. It found 196 samples with more
than 10 cm of penetration in 10,498 near-player comparisons after the first solver change. Projecting the cars' rotated
dimensions onto the road axes removed that penetration in all 13,272 nearby comparisons in the revised run. The
projection leaves a little extra space at an angle and makes some gaps harder to take. Checking half a tick later found
17 more potential clips over 10 cm between the simulation samples. The renderer now stops relative movement at the
projected point of contact. An independent replay of the same 13,272 half-tick comparisons found no such clips.

Nine real steering presses at 844 × 390 without CPU throttling gave a median 763.0 ms from the pointer event's timestamp
to submission of a frame with changed player position and yaw. This fell to 299.9 ms after the input and drawing
changes. From JavaScript receiving the event, the medians were 7.3 ms and 5.0 ms. The long queue before dispatch is
included in the first figures. These samples precede the last contact revision and stop before display scanout.

An independent browser pass monitored the audio graph through collisions and slow frames. Output RMS stayed between
0.070 and 0.156 over 34 playing frames and fell to zero on leaving the tab. Short glitches and the physical audio output
still need a device check.

### Frame pacing

Chromium, WebGL 2 in SwiftShader, 844 × 390, CPU throttled 4× via the browser debugging protocol. One whole seed 8 race
per build with the gap finder at every physics tick. The browser was pinned to the same two CPU cores in both runs.
Other work shared the machine. A probe in a local Vite build logged animation timestamps and timed the whole game
callback, including bot input. Samples stop on the first frame at the flag. The callback returns before the GPU
finishes. A normal laptop or phone with hardware graphics can have very different timings.

| Measurement               |                    Before |                     After |
| ------------------------- | ------------------------: | ------------------------: |
| Race time on the wall     |                  255.94 s |                  180.04 s |
| Frame intervals           |                       410 |                       836 |
| Median interval           |                  566.6 ms |                  183.2 ms |
| 95th percentile interval  |                 1233.2 ms |                  449.9 ms |
| 99th percentile interval  |                 1599.8 ms |                  766.6 ms |
| Three longest intervals   | 2899.9, 2533.3, 2216.6 ms | 1599.9, 1550.0, 1249.9 ms |
| Median / worst callback   |           13.8 / 163.4 ms |           10.8 / 331.6 ms |
| Median triangles          |                    37,029 |                    30,396 |
| Drawing buffer under load |                 630 × 291 |                 515 × 238 |

The clock now keeps all driving ticks during a stall. The worst callback grew, and the slowest frames still make it
difficult to drive on this renderer. The game cuts resolution sooner, skips multisampling, draws fewer particles and
distant details and stops drawing on a stationary grid. The trade is more visible stair steps on edges.
