# What arrives, and when

_Draft. Written by an agent from the exhibits' notes and decisions, for the human to edit._

A world bigger than a phone's memory arrives in pieces. This wing is about what to ask for, in what order, how much to
hold, and how to take delivery without dropping a frame.

## The first frame

[E10 First Frame](?x=10-first-frame) starts where every visit starts. The site's own files arrive in priority order,
each unlocking a better picture. The break-it switch sends the same bytes as one bundle, and the screen stays blank
until it lands. On simulated 3G, in Node, the staged first frame comes at 1.87 s and the bundle's at 5.18 s. Staging is
not free: one request at a time, the last file lands two seconds after the bundle would have. It is a replay of the real
files' sizes (D31); no real network has timed it.

The brief's target was staged at about a third of the bundle's time. In Node the ratio is 36% on simulated 3G, 42% on 4G
(0.43 s against 1.02 s) and 35% on slow 3G (7.15 s against 20.42 s). The iPhone 18 Pro Max's device pass read the same
1,867 ms, because the phone replays the recording. The first frame on a real phone over a real network has not been
measured.

## What to fetch next

[E11 Sharpen on Approach](?x=11-sharpen-on-approach) does it for textures. Eight photographs held whole would take 171
MB. Each surface fetches only the mip level at which a texel is about a pixel, smallest first, under a budget. On the
iPhone 18 Pro Max's device pass the hook held 35.35 MB of its 40. Those bytes are uncompressed, four times what a
compressed format would hold, because no encoder was to hand without a new dependency (D40).

[E12 The Conveyor](?x=12-the-conveyor) does it for a city. A chunk's distance, leaned towards the way you travel,
decides what to load and in what order; a plain circle decides what may stay. In simulated journeys in Node, shuttling
across a boundary on 4G, one radius made 463 reloads and two radii none. Without heading priority, 3G at 16 m/s went
from 0 hole-ticks to 2,851.

The third switch did not do what the catalogue said. Chunks are so small (D20) that every real preset waits on round
trips, not bytes, so the cap of six requests is the bottleneck: on slow 3G, removing it takes 2,743 hole-ticks to 0.
Only on a made-up 6 kB/s link does removing it hurt (D21).

The reason is arithmetic. On slow 3G each request waits 2,000 ms for its first byte and a chunk's few kilobytes then
take a fraction of a second, so six at a time deliver at most six chunks every two seconds. On the 6 kB/s link the bytes
are the wait, and each extra request slows the rest: 2,172 hole-ticks with the cap, 23,822 without. Both are simulated
journeys in Node on nominal presets.

> **For you: D21's choice.** Reword E12's third switch to "on a thin link, everything arrives late", or raise the
> default cap (twelve would roughly halve the wait on 3G)?

## The single slow frame

[E13 Hitch Hunter](?x=13-hitch-hunter) is about delivery. A chunk is decoded, uploaded and, the first time its material
is drawn, compiled. A hitch is a frame whose streaming work passed 4 ms. Three habits remove them: decode in a worker,
upload a slice at a time, warm pipelines up ahead. In headless Chromium a typical chunk takes 6.4 ms to decode, partly
because the worker also bakes ambient occlusion, without which decode would be too cheap to show (D23). On the iPhone's
device pass the calm shot, standing still, recorded 0 hitches.

With a protection off, only headless Chromium on a software renderer has counted flags, on a pretend upload and compile
clock so the counts repeat: 6 with worker decode off, 12 with sliced upload off, 3 with warm-up off. The device pass
switched none off.

> **For you: did you see it.** On the phone at 16 m/s, switch each protection off in turn: is the hitch visible to the
> eye, or only on the strip? Warm-up off matters most, since WebGPU compiles differently from the WebGL 2 tested.

## Further than you can load

[E14 Horizon](?x=14-horizon) stops loading the far city. A tree of tiles stands in for it, each with an error in metres,
split only once its four children have arrived. On the iPhone's device pass the view to three kilometres took 984,456
triangles, against 444,860,477 in full chunks. The costs (D37, D38): the world repeats every 768 m, a tile swaps for its
children in one frame, and the allowed error is four pixels, not E06's one, to fit the memory budget.

[E15 Infinite](?x=15-infinite) swaps the network for a generator and leaves the scheduler alone. In Node, three workers
at 20 ms a chunk made 2,388 chunks over 12 km at 40 m/s with no holes; one worker at 200 ms a chunk could not keep up.
Infinite has an honest size: about 50 km in one sitting, where the picture would start to shimmer (D29).

The streamer asks its transport for a chunk by name and gets bytes back some time later; it never asks where they came
from. E15 puts a generator where the network stood (D29): the name is the chunk's coordinates, the concurrency cap is
the number of workers, cancelling means a chunk left the keep circle before its turn, and the memory budget charges
every chunk an estimate of 96 kB because nobody knows its size before it is made. The priority order, the two radii and
sliced upload are E12's, untouched.

So the limits are the same kind of limit. A journey fails when chunks are needed faster than the source can make them,
or when memory holds fewer than the load region wants. In Node at 40 m/s, about nine chunks a second, one worker at 80
ms a chunk kept up and one at 200 ms made 28,067 hole-ticks; with memory for 21 chunks, where the load region wants
about 28, holes opened and the budget was never exceeded. A network or a worker only changes the numbers.

## What is still open

Each phone number here is one device pass on one phone. Whether an upload slice fits in 4 ms while travelling, and how
long decode takes on a slower phone, wait for the second reference phone.
