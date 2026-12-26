# Driving audit

## Before changes, 64ed0c2

In order of impact. Chromium with touch input at 390 × 844, 844 × 390 and 1440 × 900, plus mouse and keyboard at
1440 × 900. The browser runs WebGL in software. These results cannot predict a physical phone's frame rate or audio
output. Replayed seeds 1, 2, 3 and 8 with both drivers at 60 Hz, tracking cars from 6 m behind to 80 m ahead. The
overlap below is the smaller penetration along the two axes of the game's collision boxes, excluding spins.

1. **Can't start or return.** A touch in the middle of Race in portrait left the game on the grid. Again left it at the
   flag. Holding the mouse down over the same button moved its center down 123.03 CSS px. Resume shares that button.
   At desktop size I measured a 4 px drop. Sound moves a slot when the pause button appears.
2. **Stalls eat inputs.** With CPU throttled 4×, some gaps between pictures exceeded one second. The game applies
   the most recent input to up to 30 previous ticks, and entirely misses a press and release between frames. The
   clock loses the rest of any gap longer than half a second. Even the stationary title draws every frame. If the
   display runs at 120 Hz the camera repeats a pose on every other frame. The motor loops on the audio thread, but
   its controls and the gear dip are held until the next picture.
3. **Contact and jumps.** The gap finder on seed 1 at 10.033 s lost 40.49 m/s in a tick. The opposite kick was
   +13.33 m/s on seed 8. Largest player lateral step was 43.5 cm. Rival 34 on seed 1 at 2.950 s moved 71.6 cm across
   in a tick, 56.6 cm beyond its lateral velocity. The worst rival longitudinal correction was 59.7 cm. Saw 33.5 cm
   of rival overlap on seed 8 at 24.533 s, 26.8 cm against the player on seed 1. A shove after separation can push
   another pair back together.
4. **Sticky controls.** The first tick of left moves 1.7 cm. After 100 ms of left, the car moved another 54.4 cm
   in 283 ms after release, more than the 30.5 cm it moved while held. Rotate under a held steering thumb and it
   keeps turning. The blur handler clears the input map but leaves the yellow button. Pausing and restarting also
   leave input state alive. At the grass limit, holding right then releasing took over 0.18 s to start moving away.
5. **Chase and traffic.** Camera shake has a 9.5 cm amplitude at impact, with an instantaneous lens change from
   speed loss. In portrait the lens stays fixed at 100°. A rival's heading changed 32.54° in one tick on seed 1
   at 23.800 s. Normal heading updates only every sixth tick. At 20 m the wing and stripe appear and the roof
   drops 9 cm. Side cars vanish 4 m behind the player while still ahead of the lens. During spins the car's pitch
   rotates with the car instead of following the hill.

At 844 × 390 the button rose 2 px. Other button boxes stayed put on press. A mouse could resume at 1440 × 900,
the left key turned and lifting it released the input. Sound toggled, pause froze time, and restarting reset the
clock and place. Rotation changed the picture's aspect correctly. The first full 4× CPU run (844 × 390, seed 8,
gap finder) took 280 s to show 180 s, with a median frame interval of 350 ms and a maximum of 2,267 ms. Other
browser work shared the CPU. Use the paired runs below for comparison.
