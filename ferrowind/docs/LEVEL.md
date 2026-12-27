# FERROWIND level brief: the Anvil Spire

The build document for `sim/level.ts` (`buildLevel`) and `game/render/level.ts`. One level serves the time trial, the
endless arena and the bot arena. Numbers were checked against `docs/FEEL.md` and `docs/ART.md` as they stood when this
was written; a bot run may move any of them, and whoever moves one changes it here in the same commit.

## 1. Decision

Three proposals were judged on silhouette, trial flow, arena quality, readability at speed and buildability.

- **Winner: "silhouette first"** (the anvil on a nail, with the Chimes). It has the only skyline you could draw from
  memory, its landmark is also its showpiece route (the Chimes hang from the horn), each quadrant has one landmark, and
  its lap is a ring of plain boxes around a void: cheap to build, easy to read at speed.
- **Grafted from "flow first"**: laps chain (the finish line is the start line), the arena is symmetric under a half
  turn for bot duels, and a failed move drops you a tier instead of ending the run.
- **Grafted from "arena first"**: undercrofts under the side galleries (mortar shelter that Stokers hunt), a glowing
  furnace interior (the Throat), a light column on the next gate, and a `mirror180()` helper so half the arena is
  written once.
- **Changed while checking coordinates**: outside bank walls are gone, because the inside line of a 20 m corner is 20 m
  shorter and a runner beats the wall-runner. Corners are cut by **Shears**: hanging slabs that carry the fast line
  across the inside of the corner, over the void. The gallery ring grew to 8 m. The Stacks' kick walls sit in the inner
  lane, where the Shear lands you. There are three Chimes, not four (a kick carries 9 m). The "Bellows Walk" became the
  Tuyere Walk (Bellows is an enemy). Nothing is climbed by a bare double jump: `FEEL.md` puts 4 m out of its reach.

## 2. Conventions and movement numbers

Meters, Y up, north is -Z, east is +X, origin at the arena center, y0 is the arena floor. `x[a,b] z[c,d]` are bounds;
"y" is the height of the walkable top. Slabs are 1 m thick unless bounds say otherwise.

| Move        | From `FEEL.md`                                                                         |
| ----------- | -------------------------------------------------------------------------------------- |
| Speeds      | run 8.5 m/s, slide entry 11.5, wall-run 11 to 13, 20 degree slide ramp 16, sling 18-21 |
| Single jump | apex 1.19 m, 0.69 s: 5.9 m flat at run speed, 10 m at 14.5 m/s                         |
| Double jump | apex 2.21 m, 1.14 s: 9.7 m flat at run speed, 12 m at 10.6 m/s                         |
| Mantle      | from a jump clears 2.4 m, from a double jump 3.4 m; never a 4 m tier                   |
| Wall-run    | 1.75 s; no new wall for 0.25 s after one ends (3 m at speed)                           |
| Wall-jump   | 6.5 m/s away, 6.9 up: leaves 31 degrees off the wall, 7.6 to 9 m forward a kick        |
| Kick reach  | faces 5.3 m apart level, 6.1 m with a 1 m drop                                         |
| Grapple     | 25 m; a held sling exits at 18 m/s and up to 10 m/s upward; 1.25 s cooldown            |

Dimension rules that follow. Tiers are 4 m apart and need a ramp, a 2 m step, a wall-kick, a pad or the grapple. Steps
and catch decks are 2.0 to 2.2 m (inside the single-jump mantle, so they earn a chalk strip). Low cover and parapets are
1.0 m; slide slots are 1.1 m clear. Kick faces are 4.9 m apart level and 5.5 m where each is 1 m lower than the last.
Safe gaps are 4 m. Nothing is built 1.05 to 1.2 m or 2.4 to 2.6 m high.

## 3. Silhouette

One thin deck line balanced on a tapering keel. From its north edge a 16 m square mast rises to y84 and carries the
anvil head (y84 to y100): a horn tapering 62 m west, a blunt stepped heel 16 m east. Three slabs and one weight hang
from the horn on 70 m cables. The mast is 2.5 times taller than anything else. One landmark per quadrant: the Spire
north, three Stacks stepping up toward it east, the upright Windwheel south, the slanted Gaff crane west. The horn
points west from anywhere, into the wind. The tall masses (Stacks) stand on the side away from the sun, so the sunward
west side stays low and open and long shadows fall off the station, not over it.

Elevation from the south, schematic (2 m per column, 8 m per row):

```text
        W                                                                  E
y 96   ###############################################      Head y84..100: horn west, heel east
y 88        ##########################################
y 80                  ################################
  ..              :     :    :   :    ########              cables of the Chimes and the Clapper
y 40              :     :    :   :    ########                     #####      Stacks 24 / 32 / 40
y 32   |\         :     :    o   :   .########.                    #####
y 24   | \        :     :        :  ( ######## )                 #######      ( ) Windwheel, y5..33
y 16   |  \      [c]   [c]      [c] ( ######## )                 #######
y  8   |=======                =====.########.=====       T  T   #######      terraces y12, towers y8
y  0   |=======-----------#################################---##########      decks y0, Stacks 0 / 4 / 8
y -8   |                  ##############################       ##########
y-16                         ########################                         keel tapers to y-84
```

Head brushes: core `x[-8,8] z[-72,-44] y[84,100]`; heel `x[8,18] z[-70,-46] y[84,100]` and
`x[18,24] z[-68,-48] y[90,100]`; horn prism with footprint (-8,-70) (-8,-44) (-70,-48) (-70,-56), `y[92,100]`, and an
under-horn prism (-8,-68) (-8,-46) (-40,-48) (-40,-60), `y[86,92]`. The head overhangs the Stem's south face by 12 m.

## 4. Plan

2 m per column, 4 m per row; each row is labeled with its north edge.

```text
z\x   -72       -52       -32       -12    0   +8        +28       +48    +60
 -80                             tttttttttttttttttt                         north balcony y12
 -76                             tttttttttttttttttt
 -72     LLLLLLL                 tttttMMMMMMMMttttt////888888888888SSSSS    Stem M, terraces t; Stack 3 S
 -68     LLLLLLLggg ggg  ggg  gggtttttMMMMMMMMttttt////888888888888SSSSS    g Gantry (safe)
 -64   GGLLLLLLL                 tttttMMMMMMMMttttt8888888888888888SSSSS    G Gaff mast; Tuyere Walk; / ramps
 -60     LLLLLLL                 tttttMMMMMMMMttttt888888888888888888888
 -56     LLLLLLL cccccc   ccccccctttttppppppppttttt//////888888888888888    c Chimes C3, C1; p Tap ledge
 -52     LLLLLLLbbbbbbbbbbbb4bbbbttttt        ttttt   xx\\xxxx8888888888    b Underboom; 4 Clapper; NE Shear, shelf x
 -48     vvvvv       ccccccc                            xx\\xx8888888888    c Chime C2; v Chute
 -44     vvvvv                                            3x\\8888888888    3 davit
 -40     vvv5v                          |||                 xx8888888888    5 Gaff jib; | N pier
 -36     vvvvv                          |||                   8888888888
 -32     vvvvv             ..............................     8888888888
 -28     vvvvv             ..............................     8888888888
 -24     sssssd            uuuuooooooooooooooooorrooouuuu     f444444///    s catch deck, d plank; / ramp R2
 -20     sssssd            uuuuooooooooooooooooorrooouuuu     f444444///    f flue F2
 -16     sssssd            uuuuoooqqqoohhhhhooooooooouuuu     f444444444    q pot / tank, h plates
 -12     000000000         uuuuoooooooooooooooooooooouuuu     f44SSSS444    S Stack 2; r arena ramps
  -8     000000000         uuuuoooooooooooooooooooooouuuu     444SSSS444
  -4     000000000---------TTTT=====AAAAAAAAA========TTTT-----4444444444    T towers, = Tongs, A Anvil, - bridges
   0     000000000         TTTToooooAAAAAAAAAooooooooTTTT     4444444444
   4     nnnnnn000         uuuuoooooooooooooooooooooouuuu     f000000///    n pipe rack; f flue F1; / ramp R1
   8     000000000         uuuuooooooooooooooooqqqooouuuu     f000000///
  12     000000000         uuuuooorroooooooooooqqqooouuuu     f02SSSS000    2 collar; S Stack 1
  16     000000000         uuuuooorrooooooooooooooooouuuu     000SSSS000
  20     000000000         ..............................     0000000000    u gallery on undercroft
  24     000000000         ..............................     0000000000
  28     000000000\\                    |||                 \\0000000000    SW and SE Shears, shelves x
  32     000000000xx\\  6               |||               \\\x0000000000    6 Buoy; | S bridge
  36     000000000xxxx\\                |||      wwwwww \\\xxx0000000000    w wall W1
  40     000000000dddddddddddddssssssDDDDDDDDD1DDssssssssddddd0000000000    1 Wheel lug; s sumps; D Dock
  44     000000000dddddddddddddssssssDDDDDDDDDDDDssssssssddddd0000000000
  48     000000000dddddddddddddddssddDDDDDDDDDDDDssddddssddddd0000000000    d safe strips
  52                                 DDDDDDDDDDDD                           paddock
```

Digits 0, 4, 8 are deck heights; `o` is the arena floor; 1 to 6 are grapple anchors A1 to A6. The lap runs
counter-clockwise: east along the south quays, north up the Stacks, west past the Stem and the Chimes, south down the
Chute, east home.

## 5. Section

Through x=0, south on the left, looking west; not to scale above y30.

```text
y 100                                                      ##############   Head, z[-72,-44]
y  84                                                      ##############
   ..                                                            ########   Stem, solid y30..84
y  30           O                                                ########
y  24           O  Windwheel                                     #      <   port y20..25 (west wall)
y  18              (ring y5..33)                                 #Throat#
y  12                                                        ====#__P4__#===   terraces, balcony y12
y   8                              ===  Tongs                 ===########      Tap ledge y8
y   4           O     ====    |         |    ====       P3 ..'   ########      galleries y4, tunnels under
y   0  ==========-----#   #___|___AAA___|___#   #-----.'         ########      Dock, bridges, floor y0
y  -2                 ##########################                 ########
y -10                    ####################       Draft        ########      keel steps down to y-84
y -30  - - - - - - - - - - - - -############- - - - - - - - - - - ########- -   killY; cloud far below
       z=+58     +40  +30   +13    0   -13   -30    -40      -50 -56    -72 -78
```

## 6. Zones

Arena block (the Crucible). Everything here except the Little Anvil's horn and heel is symmetric under a half turn about
the origin: write one half and `mirror180()` it.

| Zone          | Bounds                                            | y      | Notes                                   |
| ------------- | ------------------------------------------------- | ------ | --------------------------------------- |
| Base slab     | x[-30,30] z[-30,30]                               | 0      | y[-2,0]; open floor x[-22,22] z[-22,22] |
| N, S gallery  | x[-30,30], z[-30,-22] and z[22,30]                | 4      | solid; tunnel x[-3,3], 3.6 m high       |
| E, W gallery  | x[22,30] and x[-30,-22], z[-22,22]                | 4      | slab y[3.6,4]; outer wall at abs(x)=30  |
| Undercrofts   | under the E and W gallery slabs                   | 0      | ceiling 3.6; open to the floor          |
| Colonnade     | pillars x[21,22] and mirror, 1.2 m long           | -      | y[0,3.6]; centers z -18, -9, 9, 18      |
| Tower decks   | x[22,30] and x[-30,-22], z[-4,4]                  | 8      | slab y[7.6,8] on four 0.6 m posts       |
| Tower steps   | x[26,30] z[4,6]; mirror                           | 6      | gallery to tower deck in two mantles    |
| Tongs catwalk | x[-22,22] z[-1.5,1.5]                             | 8      | slab y[7.6,8]; exposed to everything    |
| Tongs pillars | x[14.2,15.8] and mirror, z[-1.5,1.5]              | -      | y[0,7.6]; cut the east-west floor lane  |
| Little Anvil  | x[-4,4] z[-3,3]                                   | 4      | center cover; 3.6 m under the Tongs     |
| Anvil horn    | wedge x[-12,-4] z[-2,2]                           | 0 to 4 | rises east, 27 degrees                  |
| Anvil heel    | x[4,7] z[-3,3]                                    | 2      | two 2 m mantles to the top              |
| Hammer plates | x[-5,5], z[12.7,13.3] and z[-13.3,-12.7]          | -      | y[1.1,6.1] on end posts                 |
| NE ramp       | wedge x[12,16] z[-22,-14]                         | 0 to 4 | rises north to the N gallery            |
| SW ramp       | wedge x[-16,-12] z[14,22]                         | 0 to 4 | rises south to the S gallery            |
| Quench tank   | x[10,16] z[10,16]; shoulder x[10,16] z[8,10]      | 4, 2   | full cover; 6 m from the galleries      |
| Slag pot      | x[-16,-10] z[-16,-10]; shoulder z[-10,-8]         | 4, 2   | mirror of the tank                      |
| Billet steps  | x[6,10] z[20,22]; x[19.5,22] z[12,15]; mirrors    | 2      | floor to gallery in two mantles         |
| Ingots        | x[6,10] z[-10,-8.8]; x[17.4,18.6] z[4,8]; mirrors | 1.0    | low cover, four in all                  |
| Parapets      | 1.0 m, on both edges of every gallery             | -      | 3 m gaps every 9 m                      |

Bridges and the ring, in lap order from the Dock.

| Zone         | Bounds                                         | y        | Notes                                   |
| ------------ | ---------------------------------------------- | -------- | --------------------------------------- |
| S bridge     | x[-3,3] z[30,40]                               | 0        | gatehouse z[36,40]                      |
| N pier       | x[-3,3] z[-40,-30]                             | 0        | gatehouse z[-36,-32]; pad P3 at the tip |
| E bridge     | x[30,40] z[-2,2]                               | 4        | gatehouse x[36,40]; meets Stacks mid    |
| W bridge     | wedge x[-40,-30], flat x[-48,-40]; z[-2,2]     | 4 to 0   | 22 degrees; gatehouse x[-48,-44]        |
| Dock         | x[-10,14] z[40,58]                             | 0        | lap lane z[40,52]; paddock z[52,58]     |
| Windwheel    | octagon, plane z=41, center (0,19,41)          | -        | radius 14, 1.5 m section, z[40.2,41.8]  |
| Wheel pylons | x[12.2,13.6] and mirror, z[40.2,41.8]          | -        | y[-2.2,13.6]                            |
| Bay          | sump x[14,30] z[40,52]                         | -2.2     | safe strip x[18,26] z[47,52] at y0      |
| Wall W1      | x[15.5,25.5] z[39.4,40]                        | -        | y[0.5,5.5]; run its south face          |
| SE quay      | x[30,40] z[40,52]                              | 0        |                                         |
| SE Shear     | face (29.5,39.5) to (38.5,30.5), y[-0.5,5.5]   | -        | shelf (26,40) (40,26) (40,40), y-2.2    |
| Stacks low   | x[40,60] z[4,52]                               | 0        | Stack 1 x[45.5,54] z[14,22], top y24    |
| Stacks mid   | x[40,60] z[-24,4]                              | 4        | Stack 2 x[45.5,54] z[-12,-4], top y32   |
| Stacks high  | x[40,60] z[-70,-24]                            | 8        | Stack 3 x[50,60] z[-70,-60], top y40    |
| Ramps R1, R2 | wedges x[54,60], z[4,12] and z[-24,-16]        | +4 each  | east lane, rise north, 27 degrees       |
| Flue F1      | x[40,40.6] z[4,14], y[0.5,8.5]                 | -        | 4.9 m from Stack 1's west face          |
| Flue F2      | x[40,40.6] z[-22,-12], y[4.5,12.5]             | -        | 4.9 m from Stack 2's west face          |
| NE Shear     | face (38.5,-41.5) to (29.5,-50.5), y[7.5,13.5] | -        | shelf (40,-34) (22,-52) (40,-52), y5.8  |
| Tuyere Walk  | x[18,40] z[-70,-52]                            | 8        |                                         |
| Walk ramps   | x[18,26] z[-70,-64]; x[18,30] z[-56,-52]       | 8 to 12  | wedges, rise west: N safe, S fast       |
| Terraces     | x[8,18] and x[-18,-8], z[-72,-46]              | 12       | south lips reach 10 m past the Stem     |
| N balcony    | x[-18,18] z[-78,-72]                           | 12       | baffles x[2,3], x[-3,-2], y[12,13.6]    |
| Stem         | x[-8,8] z[-72,-56], y[-48,84]                  | -        | south face z=-56 is the wall-run        |
| Throat       | interior x[-6,6] z[-70,-57]                    | 12       | ceiling y30; south wall 1 m, others 2 m |
| Throat slot  | east wall, z[-61,-57], y[12,13.1]              | -        | slide in; 2 m long                      |
| Throat port  | west wall, z[-62,-57], y[20,25]                | -        | pad P4 fires you out                    |
| Tap ledge    | x[-8,8] z[-56,-50]                             | 8        | steps x[6,8], x[-8,-6], z[-56,-52], y10 |
| Chime C1     | x[-31,-19] z[-53.35,-52.75], y[10.5,16.5]      | -        | run its south face (wall on the right)  |
| Chime C2     | x[-40.5,-28.5] z[-47.25,-46.65], y[9.5,15.5]   | -        | run its north face (left)               |
| Chime C3     | x[-50,-38] z[-53.35,-52.75], y[8.5,14.5]       | -        | south face (right)                      |
| Gantry       | z[-66,-63]; x[-24,-18], x[-33.5,-27.5]         | 12, 10.7 | safe; three 3.5 m gaps                  |
| Gantry       | z[-66,-63]; x[-43,-37], x[-52,-46.5]           | 9.3, 8   |                                         |
| Underboom    | x[-52,-18] z[-54,-46]                          | 0        | catch under the Chimes; pad P5          |
| Landing      | x[-66,-52] z[-70,-46]                          | 8        |                                         |
| Gaff wall    | x[-66.6,-66] z[-58,-40], y[3,14]               | -        | backstop you can ride into the Chute    |
| Gaff crane   | mast x[-69.6,-66.6] z[-62,-59], y[-12,34]      | -        | jib (-68,34,-60.5) to (-58,17,-37.5)    |
| Chute        | wedge x[-66,-56] z[-46,-24]                    | 8 to 0   | 20 degrees; flat lip z[-24,-22] at y0   |
| Chute gap    | catch x[-66,-56] z[-22,-12]                    | -2.2     | 10 m; plank x[-56,-54] z[-24,-12] at y0 |
| West Quay    | x[-66,-48] z[-12,52]                           | 0        | rack x[-66,-54] z[5.25,6.75] y[1.1,2.2] |
| SW Shear     | face (-46.5,29.5) to (-37.5,38.5), y[-0.5,5.5] | -        | shelf (-48,26) (-34,40) (-48,40), y-2.2 |
| SW quay      | x[-48,-22] z[40,52]                            | 0        |                                         |
| Last Gap     | sump x[-22,-10] z[40,52]                       | -2.2     | strip z[49,52]: x[-22,-18], x[-14,-10]  |
| Keel         | squares, half-width 24, 15, 8, 3               | -        | from y-2; bottoms y-10, -24, -48, -84   |

A Shear is one `obbBrush`, 0.6 m thick, yawed 45 degrees, its body on the corner side of the face line given; the runner
is on the side that faces the arena. Each hangs from a davit mast at its corner. A shelf is one `prismBrush`. Run faces
on big masses (the Stem's south face to y18, the Stacks' west faces to 7 m above their deck) get a 0.1 m panel brush
laid on the face, so the panel material and the collision face are one thing.

## 7. Connections

- **Arena to ring**, four ways on three heights: S tunnel and bridge (y0) to the Dock; E bridge (y4) to Stacks mid; W
  bridge (y4 down to y0) to the West Quay; N tunnel, pier and pad P3 (y0 to y8) to the Tap ledge, then its steps to
  either terrace. The SE shelf is a one-way drop from the SE gallery corner (4 m out, 6 m down).
- **Arena tiers**: NE and SW ramps and the Anvil horn (y0 to y4); four billet steps and the two shoulders (y0, y2, y4);
  pads P1, P2 (floor to tower decks); tower steps (y4, y6, y8). Tower decks and Tongs form one y8 line.
- **Ring tiers**: every 4 m rise has a ramp (safe), a wall-kick (fast) and an anchor (expert). Every catch deck is 2.2 m
  below a mantle lip, except the Underboom (pad P5).
- **Loops**: the ring is one loop of about 400 m; each bridge splits it, so any two zones are joined by at least two
  routes on different heights and nothing is a dead end.

## 8. Time trial

One lap, counter-clockwise, eight gates. Spawn at (-6,0,46) facing east (yaw -pi/2); the clock starts on crossing G0 and
a finished lap starts the next, so laps chain at speed. Gates are trigger boxes that every tier passes through, to be
crossed in order; the next gate carries a light column. A fall below killY returns you to the last gate.

| Gate | Plane | Box                 | Where                           |
| ---- | ----- | ------------------- | ------------------------------- |
| G0   | x=0   | z[40,52] y[0,12]    | Dock: start and finish          |
| G1   | z=28  | x[37,61] y[0,14]    | Stacks low, after the SE corner |
| G2   | z=-30 | x[39,61] y[8,24]    | Stacks high, after the climb    |
| G3   | x=8   | z[-78,-46] y[11,24] | the Stem's east face            |
| G4   | x=-30 | z[-68,-44] y[-1,30] | mid-Chimes                      |
| G5   | z=-42 | x[-68,-52] y[2,26]  | top of the Chute                |
| G6   | z=0   | x[-66,-48] y[0,12]  | West Quay                       |
| G7   | x=-44 | z[20,54] y[-1,20]   | after the SW corner             |

Sectors, with the measured length of the fast line. Waypoints are (x,z).

1. **Quay**, G0 to G1, 53 m. Safe: hop the two 4 m gaps of the strip at z 49.5 (x 14 to 18, 26 to 30), round the corner
   on deck, take the east lane. Fast: jump off the Dock at (14,42), wall-run W1 on your left from x 16 to 25.5, run off
   its end, air-jump, and catch the SE Shear on your right at (30,38.4); run off it at (38.2,30.2) onto the deck.
   Expert: from (-2,46) grapple the Wheel lug A1 and sling over the whole Bay into the Shear at 18 m/s.
2. **Stacks**, G1 to G2, 63 m. Safe: east-lane ramps R1 and R2. Fast: the climb, four walls and one floor touch: Stack
   1's west face on your right (x 45.5, z 22 to 14), kick to flue F1 (x 40.6, z 12 to 5), kick and mantle onto y4 near
   (45,-3); Stack 2's west face (z -4 to -12), flue F2 (z -14 to -21), kick and mantle onto y8 near (44,-28). Expert:
   from (40,28) sling on collar A2 over the whole mid tier, touch F2 on the way down and kick onto y8.
3. **Shear**, G2 to G3, 48 m. Safe: walk the y8 deck round the corner, along the Walk, up the north ramp to the balcony.
   Fast: leave the deck at (40,-39) and wall-run the NE Shear straight at the sun, over the arena; land on the south
   ramp at (24,-54) and run up it. Expert: from (42,-31) grapple the davit A3, swing the whole bend, land on the ramp at
   18 m/s and slide off its top through the 1.1 m Throat slot at (8,-59).
4. **Stem**, G3 to G4, 40 m. Safe: N balcony over two 1.6 m baffles, west terrace, first Gantry span. Fast: jump at
   (11,-55), wall-run the Stem's south face 16 m, the Tap ledge 4 m under you and the arena beyond, kick off at x -6,
   land at (-14,-51), then Chime C1. Expert: pad P4 lifts you 10 m up the glowing Throat and out of the port; in the air
   grapple the Clapper A4.
5. **Chimes**, G4 to G5, 37 m. Safe: the Gantry's last two 3.5 m gaps, across the Landing. Fast: kick C1 to C2 to C3,
   each 1 m lower and 9.5 m further on, and off C3 south-west onto the Landing at (-57,-48), at the head of the Chute.
   Expert: hold the Clapper sling, release rising, fly the lane above the Chimes; 1.25 s later grapple the Gaff jib A5
   and let it turn you south.
6. **Chute**, G5 to G6, 42 m. Safe: walk the Chute, cross the plank at x -55. Fast: slide the Chute (20 degrees, 22 m,
   about 17 m/s at the lip) and jump the 10 m gap, which a single jump clears from 14.5 m/s. Expert: carry the A5 sling
   over the gap without touching the lip, landing past z -10 at 18 m/s beside the pour.
7. **West Quay**, G6 to G7, 48 m. Safe: pass the pipe rack on its east side, walk the corner. Fast: slide under the rack
   at (-58,6), leave the quay at (-48,27.5), wall-run the SW Shear, land at (-35,41). Expert: from (-49,24) grapple the
   Buoy A6 and swing 37 m of open cloud; there is nothing under the outer half of that arc.
8. **Home**, G7 to G0, 37 m. Safe: the south strip and its 4 m gap. Fast: the Last Gap, 12 m, which a double jump clears
   only from 10.6 m/s: arrive sliding or off the Shear. Expert: land the Buoy swing mid-quay and clear the gap at 18
   m/s.

| Anchor | Position       | On                    | Take-off and distance     |
| ------ | -------------- | --------------------- | ------------------------- |
| A1     | (9,9.5,41)     | Windwheel, lower east | (-2,0,46): 14 m           |
| A2     | (45,15,14)     | Stack 1 NW collar     | (40,0,28): 20 m           |
| A3     | (32,19,-44)    | NE davit head         | (42,8,-31): 19 m          |
| A4     | (-28,25,-50)   | Clapper, on a cable   | port, 0.3 s out: 20 m     |
| A5     | (-58.5,17,-38) | Gaff jib tip          | flight (-50,19,-50): 15 m |
| A6     | (-35,12,34)    | Buoy, tethered        | (-49,0,24): 20 m          |

Each anchor is a 1 m iron block with the art bible's ring on it. A5 is also 18 m from the Landing at (-58,8,-54), and A4
16 m from the west terrace, for a runner who walked that far.

Totals, from the waypoints: safe 442 m, fast 368 m, expert 362 m. Estimated laps 56 s, 33 s and 25 s; the expert line is
barely shorter, it is faster. Medal times come from bot runs, never from this table. Floor and wall lines never kill:
sumps, shelves, the Tap ledge, the Underboom and the Chute catch cost 2 to 4 s. Only grapple lines over the Draft can
drop you through the kill plane. If one lap proves too short an event, a three-lap heat needs no new geometry.

## 9. Arena

Footprint 60 x 60 m, three tiers (0, 4, 8), open sky. A perimeter loop on the galleries (208 m), a cross on the Tongs,
and the floor with undercrofts on two sides.

- **Sight lines.** Floor diagonals (62 m) are cut by the Little Anvil, the tank and the pot. North to south along x=0 is
  cut by both hammer plates and the Anvil; east to west along z=0 by the Tongs pillars and the Anvil. The floor lanes at
  x=18 and x=-18 run 44 m and are cut by the ingots and billet steps. The one deliberate long lane is gallery to
  gallery, 52 m, for the Lance; the plates block it for abs(x) under 5.
- **Cover rhythm.** No floor point is more than about 10 m from cover: Anvil, two 4 m blocks with 2 m shoulders, two
  ramps (2 m tall at their high ends), two plates, two pillars, four ingots, four billet steps, eight colonnade pillars.
- **Shelter.** Open sky lets the Bellows shell the floor, the galleries and the Tongs. Only the undercrofts and the two
  tunnels are roofed, and those are where Stokers path first.
- **Height.** The Tongs and tower decks see everything and are seen by everything. Galleries have parapet cover with
  gaps, so Thumper knockback rings enemies out. The west tower holds the Lance; the east is the counter-position.
- **Movement.** Hammer plates and both faces of the Tongs pillars are run panels; the plates are also 1.1 m slide slots.
  The colonnade is a slalom. Every tier change has a way that keeps speed (ramp or pad) and a way that costs it.
- **Duels.** Bot duel spawn pairs, each the half turn of the other: (18,0,-18) and (-18,0,18); (26,4,10) and
  (-26,4,-10); (0,0,26) and (0,0,-26); (26,0,-14) and (-26,0,14).
- **Arena mode.** Four shutter brushes close the gatehouses' outer doors (S at z=40, N at z=-36, E at x=40, W at x=-48).
  Outside the block and the bridges is out of bounds: the SE shelf drop kills in this mode.
- **Bot arena and free roam.** No shutters; the whole station is in play and the ring is the flank loop. Ring spawns:
  (0,0,55), (50,0,40), (57,4,-6), (50,8,-40), (30,8,-62), (-13,12,-64), (-59,8,-60), (-57,0,14), (-40,0,46).

## 10. Enemy spawns

Every spawn telegraphs for 0.9 s; the director picks points at least 20 m from the player and out of sight.

| Kind              | Points                                              | Note                         |
| ----------------- | --------------------------------------------------- | ---------------------------- |
| Stoker, Warden    | gatehouses (0,0,38), (0,0,-34), (38,4,0), (-46,0,0) | walk in over the bridges     |
| Warden            | lift hatches (26,4,-26), (-26,4,26)                 | gallery corners              |
| Bellows           | nests (-26,4,-26), (26,4,26)                        | you must climb to it         |
| Mote              | (34,-4,-34), (-34,-4,34), (-34,-4,-34), (32,-4,32)  | rise out of the Draft to y10 |
| Target (practice) | (-6,1.5,55), (2,1.5,56), (10,1.5,55)                | Dock paddock                 |

A gatehouse is two side walls and a roof over 4 m of its bridge (3.6 m clear inside), open at both ends.

## 11. Pickups, pads, kill plane

Majors sit on three tiers, mutually hidden, 32, 33 and 41 m apart.

| Pickup      | Position                                      | Note                                       |
| ----------- | --------------------------------------------- | ------------------------------------------ |
| Mega health | (0,0,-17)                                     | behind the north plate: take it sliding    |
| Lance       | (-26,8,0)                                     | west tower deck                            |
| Overshield  | (13,4,13)                                     | tank top; overheal if the sim has no armor |
| Kickshot    | (-18,0,0)                                     | between a Tongs pillar and the colonnade   |
| Thumper     | (18,0,0)                                      | mirror                                     |
| Health      | (0,0,26), (0,0,-26), (26,0,14), (-26,0,-14)   | tunnels and undercrofts                    |
| Health      | (33,4,0), (-42,0,0)                           | E and W bridges                            |
| Ammo        | (14,4,-25), (-14,4,25), (0,8,0), (-13,4,-13)  | ramp tops, Tongs center, pot top           |
| Ammo        | (26,4,26), (-26,4,-26)                        | under the Bellows nests                    |
| Ring health | (50,0,36), (50,8,-30), (-59,0,20), (0,12,-75) | free roam and bot arena only               |
| Ring ammo   | (57,4,0), (30,8,-61), (-59,8,-64), (-30,0,46) | free roam and bot arena only               |

Pads are given by where they land; the builder solves the launch velocity from gravity and the flight time.

| Pad | At          | Lands              | Flight | Note                                     |
| --- | ----------- | ------------------ | ------ | ---------------------------------------- |
| P1  | (16,0,-8)   | (26,8,0)           | 1.1 s  | floor to east tower deck                 |
| P2  | (-16,0,8)   | (-26,8,0)          | 1.1 s  | mirror                                   |
| P3  | (0,0,-38.5) | (0,8,-53)          | 1.4 s  | N pier to Tap ledge, over 10 m of void   |
| P4  | (0,12,-59)  | apex (-9,23,-59.5) | 0.75 s | Throat: through the port center at 6 m/s |
| P5  | (-49,0,-50) | (-57,8,-50)        | 1.0 s  | Underboom back to the Landing            |

`killY = -30`: 1.7 s of fall from y0, time for one grapple at a deck edge. The art bible's cloud is far lower (shells at
y-60 and y-75), so the last 10 m of a fall fades to cloud color. Level bounds: x[-90,80] z[-95,75] y[-90,110].

## 12. Landmarks and wayfinding

- **Heading.** Spire north, Stacks east (taller is further north), Windwheel south, Gaff west. The horn points west, and
  so does the Little Anvil's horn. Wind, embers and pennants stream east (+X). The pour falls from the horn's tip at
  (-70,-52), 4 m off the Landing's west edge: the Chimes end beside it.
- **Light.** The art bible's sun is 40 degrees west of north and 18 degrees up. The NE Shear run points straight at it:
  that is the hero gap and the first screenshot. The default spawn (menu, free roam) is the paddock at (0,0,55) facing
  north, with the backlit Spire framed in the Windwheel; the trial spawn faces the lap.
- **Materials** follow the art bible's `mat` numbers: 0 ceramic for walls and masses, 1 deck for walkable tops, 2 iron
  for frames, posts, pillars, parapets, undersides and the Head, 3 run panel, 4 pad. Iron is always `SURF_NOWALLRUN`.
- **Verbs.** Verdigris run panels: W1, the Shears, Chimes, flues, Stack west faces, the Stem's south face, hammer
  plates, Tongs pillars, the Gaff wall. Magenta: six anchors and five pads. Chalk strips: every 2.0 to 2.2 m lip (steps,
  shoulders, heel, sumps, shelves, catch decks) and the 1.6 m baffles.
- **Gates.** Each gate is an iron frame with its number stenciled 4 m tall in chalk on the deck before it; the next gate
  carries a chalk light column to y60. Chevrons on the deck point down the fast line where it leaves the floor.
- **Look-ahead.** Every Shear, flue and Chime is visible for at least 24 m of approach; anchors from 45 m.

Three points to settle with `ART.md`, which was written in parallel:

1. It puts the horn toward +X. This level needs it toward -X: the Chimes hang from it over the west leg, and the Stacks
   must stay east, away from the sun. One line changes there; the pour then falls beside the Landing.
2. With its sun vector the Stem's shadow clips only the arena's NE corner (x 28 at z -30) and lies along the Stacks. A
   sun 20 degrees west of north would lay it across the arena's east half; the hero run would still face the light.
3. Its cloud is 30 m below this kill plane. Either the fade above hides the cut, or the upper shell rises to y-40.

## 13. Decoration and backdrop (no collision)

- Cables: one from the horn to each Chime and to the Clapper (the cables sway a little, the slabs do not); the Buoy's
  tether down into the cloud; davit lines to each Shear.
- The Windwheel's vanes: eight thin blades turning inside the ring, and their slow shadow across the Dock.
- The Throat: a gold grate glow on its floor and up its walls, embers drifting out of the port; molten gold surfaces in
  the tank and the pot; heat shimmer above the three Stacks (no smoke: the art bible forbids soft particles).
- Under-deck iron girders, struts from every ring deck down to the keel, keel running lights, chains under bridges.
- Deck dressing: plate seams, rail kerbs, pipe runs along outer edges, stenciled bay names, pennants on tower posts,
  chalk beacons on the Head, the Gaff and Stack 3.
- Wind streaks in the Draft and along the Chute that brighten with player speed.
- The art bible's backdrop (wind masts, cloud sea, station shadow, light blades under the Spire) sits outside this.

## 14. Brush budget and build notes

| Zone                               | Brushes | Largest items                                        |
| ---------------------------------- | ------- | ---------------------------------------------------- |
| Crucible                           | 91      | parapets 28, galleries 18, towers 12, steps 6        |
| Bridges, gatehouses, shutters      | 22      | gatehouses 13                                        |
| Dock and Windwheel                 | 14      | ring 8                                               |
| Bay, SE quay, SE Shear             | 9       |                                                      |
| Stacks                             | 25      | decks 3, stacks and panels 8, parapets 6             |
| NE Shear and Tuyere Walk           | 11      |                                                      |
| Stem, Throat, terraces, Head       | 29      | Throat shell 7, Head 5                               |
| Chimes, Gantry, Underboom          | 10      |                                                      |
| Landing, Gaff, Chute               | 11      |                                                      |
| West Quay, SW Shear, SW quay, Buoy | 17      |                                                      |
| Keel and trim allowance            | 32      |                                                      |
| **Total**                          | **271** | cap 300; all boxes but 3 Shears, 1 jib, 8 ring boxes |

- **Flags.** `SURF_NOWALLRUN` on every iron brush, so only ceramic masses and run panels hold a runner. `SURF_NOGRAPPLE`
  on nothing. Shutters and out-of-bounds walls are `SURF_NODRAW` where invisible.
- **Level data to add** (the level module owns these fields): `pads`, `pickups`, `anchors`, `gates`, `enemySpawns`,
  `duelSpawns`, `shutters` (brush indices enabled per mode), and a `zone` name per brush for the renderer and the bots.
- **Build order.** Arena half and `mirror180()`; bridges; ring decks as bare slabs; then one sector at a time as an
  action block, each with a scripted bot that must clear its fast line at the stated speed. Keep those as tests.
- **What a bot must prove, and the dial if it fails:**
    1. W1 to the SE Shear: 4 m of air is enough for the 0.25 s wall cooldown. Dial: W1's east end; or delete W1.
    2. The Stacks climb: each kick crosses 4.9 m and the second mantles a 4 m lip. Dial: flue x, then flue height.
    3. The Stem's south face: 16 m fits the grip time and the kick lands on the west terrace. Dial: terrace lip.
    4. The Chimes: three kicks of 5.5 m, each dropping 1 m, land on the Chute top. Dial: slab z, then the 9.5 m pitch.
    5. Last Gap: cleared at 10.6 m/s with a double jump, not at run speed. Dial: the gap's west edge.
    6. Throat: the slide passes the 1.1 m slot; P4's apex sits in the port; a missed Clapper lands near (-14,-59.5).
    7. Clapper to Gaff: the jib is inside 25 m when the cooldown ends. Dial: A5 along the jib, A4 height.
    8. Every Shear run-off lands on deck with no kick, and every shelf catches a fall from its Shear.
