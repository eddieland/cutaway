# The creatures

Any word gives a creature. The breed gives it one of a few body plans. The word
decides everything else about it.

![Three creatures of each breed](images/creatures.jpg)

From the left:

| Breed | Its shadow | How it moves | What it wants |
| --- | --- | --- | --- |
| Loam Strider | a hill on four short legs, with a bench, a fence, or a signpost on it | plods | that nothing changes |
| Cinderstrut | tall, on two legs, in front of a fan of matches | struts | applause |
| Mirefox | a tail as large as the rest of it, with something in it that is not its own, under a mask and large ears | slinks | your sandwich |
| Rollick | a ball of blunt burrs | rolls, and rolls too far | to arrive first |
| Longsock | a long sock with a cuff and a loose toe | inches | to find its other half |
| Flummoth | a round body with four small, crumpled wings | flutters, not straight, and into things | the lamp |
| Thatchback | a snail whose shell is a cottage with a chimney | slides, and goes in and shuts the door | to be asked in |
| Mulchkin | a bulb on two thin roots, under tall leaves | walks, and digs itself in to sleep | five more minutes |
| Bedlurk | shoulders higher than its head, arms to the ground, and a sock on one horn | walks on its hands | a smaller bed to hide under |
| Stiltskein | a ball of wool on six long legs, with two needles in it | steps with three legs at a time | that the socks match |
| Trivet | a pot with a lid, a trunk for a spout, and a tail for a handle | trots on three feet, and the lid rattles | to sit down |
| Hushbell | a bell that floats, with a small face and ribbons under it | drifts, and rings by accident | not to be heard |

Each breed has one plan. A child tells the plans apart by their shadows.

## How a creature is made

`Looks` (`src/stage/looks/looks.ts`) is plain data. It names a plan, the parts
on it, a coat, a palette, a temper, and a voice. `src/ranch/animal.ts` makes it
from the breed and the word.

A word changes the outline of a creature too, and not only its colors. Each plan
has one part that comes in a few kinds: the home of a Thatchback, the wings of a
Flummoth, the pot, the lid, and the handle of a Trivet, the toe of a Longsock, the horns and
the shoulders of a Bedlurk, the fan of a Cinderstrut, the wool and the legs of a
Stiltskein, what a Loam Strider has on its back. Choose one with `kindOf` (`frame.ts`), which has dice of
its own for each part. A new kind is one more entry in a list.

Luck has dice of its own, so it changes nothing else about a creature:

- About one word in seven gives something odd: a flower, a key, a sock, or
  another small thing on its head. `odd.ts` draws the twelve of them.
- About one word in three hundred gives a coat of stars, which shine at night.
  `rare` in `Looks` says so.

A child has two parents: the creature before it, and the creature that its own
word gives (`src/stage/looks/heir.ts`). It has the body of the second. One of the
two gives the coat, and the other gives the marks on it. The child has the
eyes and the tune of its parent. It has the ears, the horns, the back, and the
tail of its parent too, where its body can have them. On its head, or on
its hump, is a sign of its parent's breed: a key from a Mirefox, a sock from a Bedlurk. One child in
four of a starry parent is starry.

A plan is one file in `src/stage/creature/plans/`. It holds:

| Field | What it says |
| --- | --- |
| `build` | where the bones are, and how the clay sits on them, up to the neck |
| `manner` | how it walks, sits, bows, and turns its head |
| `figure` | which side is its belly, how its hair lies, and the sizes of its face |
| `addParts` | the parts that only this plan has |
| `moves` | the moves that it makes in its own way |

All plans share the head, the parts, the coats, the moves, and the ways to walk
(`gaits.ts`). A shared move works on every plan, because a pose means the
same thing on each one (`pose.ts`).

`pnpm herd` shows the creatures of thirty words side by side, as the game makes
them. `pnpm herd --query 'angle=62&flat=1'` shows their shadows.
`pnpm herd --query 'angle=10&above=25&age=0'` shows them newborn, as the ranch does.
The ranch looks down at them, so a hat or a low head hides a face there.

## To add a plan

1. Write `src/stage/creature/plans/<id>.ts`, and put it in `PLAN`
   (`src/stage/creature/plans.ts`).
2. Name it in `src/stage/looks/looks.ts`: `PlanId`, `PLANS`, `PARTS`,
   `PLAN_NAMES`, and the comment at the top. `PARTS` says which ears, horns,
   tails, backs, and mouths suit it.
   `KEEPSAKES` says what its children have on the head. Draw that in `odd.ts`.
   When its skull is not on top, `perch` in the frame says where such a thing
   sits. When leaves grow on its crown, `beside` says how far from them.
3. Give it a breed in `src/content/data/breeds.json` and three techniques in
   `techniques.json`, one of each class. Give the breed its plan, coats,
   palettes, and three lines in `src/ranch/cast.json`.
4. Run `pnpm harness`. `snapshots/breeds/breeds.json` says what each breed leads.
   The breed must lead something. Give it one high stat, a drill that teaches
   its best move, or a long life. Do not make it good at everything.
5. A new breed changes what most words give. Add 1 to `SAVE_VERSION`
   (`src/portal/save.ts`), so that no farm turns into another one. Older farms and
   older links then do not open. Say so in the pull request. `test/README.md`
   names the fixtures that move.
6. Say how many feet it has in `test/stage-creature.test.ts`. When it can slide,
   add it to the walking test in `test/stage-alive.test.ts`.
7. Look at it: `pnpm shot 'lab.html?view=sheet&words=…'` for the body, and
   `view=alive&plan=<id>&act=nap,eat,play` or `&walk=1` for how it moves.

Most plans need no new machinery. These parts of a `manner` do the unusual work:

| Field | What it does |
| --- | --- |
| `gait` | `step` walks, `swim` floats, `roll` turns the body over, `inch` arches it, `flit` flies, `slide` goes on one foot |
| `mien` | its face and its stance when nothing has happened: sleepy, cross, or hopeful |
| `tuck` | hides the limbs and the head, for a ball, a shell, or a coil. `sink` puts it into the ground, and `draw` pulls its neck in |
| `rattle` | opens and shuts a lid with each step |
| `arch`, `bends` | say how much each joint of the back bends |
| `rears` | how far a plan without legs lifts its front to sit |

The rest is in what `build` returns:

| Field | What it does |
| --- | --- |
| `skirts` | chains that trail after the body. One that starts upward stands up: a leaf, a feeler, smoke |
| `wings` | cloth wings with a root and a tip. They go where hands go, and `flap` beats them |
| `hinges` | a part that one number of the pose turns or grows: a door, a lid, a trunk, steam, earth around a hole. It is built as it is at 0. One that grows is built at its full size. With `from` above `to` it shrinks to nothing |
| `tail` | the bones of a tail that the plan makes from its own clay, so that it has fur |

A limb of the kind `arm` with `front: false` is a foot that never comes down, for
a plan that floats.

Hard things (metal, wood, a sandwich) go into `kit.hard`. `kit.skin` has the hair
of the coat on it.

A limb with `drawn` has bones and no clay. Use it for a leg that is too thin for
clay, and draw it in `addParts`.

`growths.ts` draws leaves, feelers, and felt balls on such chains.

`src/stage/looks/words.ts` can tie a word to a plan, for the lab. In the game the
breed decides, because each breed has one plan.
