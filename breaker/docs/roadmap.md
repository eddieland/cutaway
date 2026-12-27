# Roadmap

What comes next. The feel goes ahead of everything: more wave is only worth making once this one is good to ride.

## 1. The feel first

Nobody has yet said how it feels. It was drawn in software and ridden by bots, and one agent played an early version
from still pictures. So before anything is added, people ride it on real computers and say:

- whether the first ten seconds explain themselves: click, fall, hold `D`, look
- whether the eyes steer the board the way a hand expects, and whether the mouse is too quick or too slow
- whether the speed is felt, and whether the wave is frightening
- whether every fall was their own fault, and whether they knew why
- how the sound is, and whether the picture runs smoothly

And on a real phone, by tilt: whether 19 degrees for a full lean fits a wrist, whether the horizon feels like a window
or makes seasick, whether it is too kind (the bots no longer fall), and whether the picture runs smoothly.

What they say goes ahead of everything below.

### What was said, and what came of it

**"The waves should be less consistent. It's a bunch of different nearly identical walls of water."** It was true, and
more meters would not have mended it: from the board the angle to the lip depends on the curve and on how high up it one
rides, never on the height, so with one curve a wall of 48 m and one of 78 m were the same picture. And nothing broke
that picture, since the crest ran dead straight and light and water never changed. What made stretches differ, in the
order of how much it did:

1. **Another curve**, and a slope that lies back so far that one sees over it (`SHAPES`, and `wide`).
2. **What stands ahead against the sky**: hills, teeth, the slab, the mouth of the last room. That is where size is
   seen.
3. **Bends** (`BENDS`): a wall that comes around in front of you, and that shows the next gap in time.
4. **Light and water of its own** for each stretch. It helps to remember a stretch, but alone it is the same wall in
   another color.

Then a fresh pair of eyes rode it from gray pictures without the numbers, and still took the storm for the bay: both
were a tall wall at the right with a white cap, and only the light told them apart. So the bay became low and lies back.
What still looks alike in outline are the insides of the two rooms, the square one and the round one, and the three red
teeth, which are meant to be a motif.

Round water and bends needed changes to the rider: the board holds on to water that falls away under it (`HOLD`), a
slope that lies back pushes as well as a wall, the guard at the lip turns the path along a round top instead of braking
it and knows which way the wall runs, and the break is measured along the wall and not along the course. Nobody has felt
them yet. To be asked next: whether the hills are fun or slow (they are the slowest stretch), whether the sudden slab
frightens or annoys, and whether seven lights in 75 seconds are a journey or a jumble.

## 2. What is thin today

- **There is no second minute.** The course is 75 seconds long, always the same, and a careful rider gets home clean the
  first time.
- **Riding well makes the wave go away.** The game promises a break at your neck, and the bots show the opposite: the
  three calm ones are about 255 to 345 m ahead of it half of the time, where the water gives only a quarter of its push,
  and the one that pumps about 250 m. The clumsy one is about 210 m ahead.
- **The calm line is the fastest.** The bot that keeps to the middle needs 77 s on average, the one that climbs before
  the gaps 79 s, and the one that pumps up and down 78 s. Nothing is gained by daring, so there is nothing to get better
  at.
- **Your best ride is a mark on a small map**, not somebody on the water beside you.

## 3. What the minutes need

- **The second minute** needs a reason to ride the same wave differently: a choice that is riskier and faster, and that
  a player can see before making it.
- **The tenth minute** needs a skill that keeps growing and something that shows it growing: a line that was impossible
  at first, and a rival who is as good as you were yesterday. New waves come after that, not in its place.

## 4. Three ideas

1. **Stay deep. This is the pick.** The closer to the break, the more the water gives, and clearly more than now, so
   that the fastest line is the frightening one. The roar, the light and the shadow of the lip say how deep you are,
   without a number on the screen. It repairs both thin places at once, needs no new content, and is a change to the
   feel itself. Tilting has a first piece of it: there the break runs harder after whoever gets away (`CHASE` in
   `src/core/lean.ts`), which keeps it at about 150 m. It has worked when a bot that dares beats the bot that keeps to
   the middle by several seconds, falls more often, and the clumsy one still gets home.
2. **Ride beside yourself.** Your best ride as a rider on the water, drawing a line of spray that you can follow or
   beat. The store holds only places along the crest today, so it has to keep the height too.
3. **A wave a day.** The course is already a short list of places. A seed could write a new one each day, the same for
   everyone, with the bots as judges: a wave that they cannot ride is not shown. This is the most work, and it is worth
   it only once one wave is worth ten minutes.

## Open

- **With a mouse one can fall through the sea.** Below the roof of the long rooms, far out past the foot of the wave,
  the rider finds no water, sinks for ever and may even get home down there. Hands that steer at random do it often, the
  bots never. By tilt it is mended (`floatOn` in `src/core/lean.ts`); the same belongs in `stepRider`.
- **Under the roof of a room the board can swing through the eyes.** A rider who goes up and over the ceiling has the
  board overhead, and coming off it the board fills the picture for a few frames
  (`npm run along -- <folder> --step 5 --from 1385 --to 1405`). Rarer than it was, since the square room turns less, but
  not gone.
- **A fall at the first leap costs up to 15 seconds.** The next try starts before the square room, at 930. Starting at
  the room's mouth instead (1520 to 1610 were tried) either comes down on top of the roof or so close to the edge that
  unsteady hands fall there again and again. It needs a longer wall between the room and the leap.
- **The board can skim without being wet.** Between 15 and 35 cm over the water the rider neither touches nor flies, so
  the water gives no push there: about one second in twenty, for over a second at a time. Calling it wet (`touch` in
  `src/core/rider.ts`) is one line, but the clumsy hands then fall more often, so it needs its own change and its own
  look at the tables.
- **WebGPU on iPhones** stays off until it has been seen drawing on a real one. It matters for the page that a phone
  gets and for riding by tilt.
- **A computer with a touch screen and no mouse** gets the phone's page, and so does a tablet. A computer without a
  sensor says so after a tap on the tilt button.
- **`noindex`** stays until the owner says otherwise.
