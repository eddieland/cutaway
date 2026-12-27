# The look

Why anything is in a picture at all: [the premise](premise.md).

## The launcher speaks like the ads

The ads have a voice, and the launcher answers in it: thick dark outlines (`#1b1530`), a chunky
rounded display face (Lilita One, served with the site), white capitals with a heavy outline and a
drop for every caption, loud flat colour, and a big green button. It is affectionate, not a copy:
no real ad's layout, logo, footage or line.

- The hero is the premise in one picture: Milo in a phone, and the Hand reaching in to him. The kit makes
  it: `pnpm capture kit poster` writes `.captures/poster.webp`; copy it to `src/launcher/`.
- The page is a deep violet (`#140f2b`). The colour is in the cards.
- A card is the ad in miniature: the picture with its caption on top, then the title, the pitch,
  and the button. Soon cards have a grey button that says Peek; playable ones a green Play that throbs.
- Card pictures are flat SVG built in code (`src/games/art.ts`): simple shapes, the 3-unit outline,
  big numbers in the display face. Each shows Milo's problem and the Hand about to make it worse
  (`milo`, `hand`, `duke`). No gradients, no photos, no emoji. (That is the cards; the games
  are the opposite, below.)
- What changed is the one ad that tells the truth: a yellow starburst by Source, and an end card captioned
  WE ACTUALLY UPDATED IT (`src/changelog/`).
- Motion is small: a card lifts on hover, the Play button throbs. Reduced motion turns it off.

## The header stays quiet

Over a game the game is the loud thing. The header is one dark bar: back, the title in the display
face, the readouts as pills (the level in yellow), then restart, sound and how to play as plain
icons. The help sheet is the one place the shell gets loud again, with the caption on top.

## Every game

- Portrait. On a phone the stage is the screen under the header; on a wider screen a 9:16 column
  with the game's own colours around it.
- Touch first. Big targets; drag and tap, never hover.
- In the family: the outline colour, the display face for numbers and captions.
- Two voices, never mixed: the ad shouts in outlined capitals, Milo mutters in his bubble. In a run he
  speaks only at the start: the lane needs the picture.
- **A game looks like the ad it answers**: glossy toy 3D, chunky characters who act, a story in two
  seconds. It draws with the art kit (`docs/art-kit.md`) unless flat truly looks better for it.

## The checklist

Score a game's phone captures 0 to 2 on each line. It passes at 85%, with no zero, when the answer to
"would this stop a thumb?" is yes.

Frame

1. Reads in half a second at 200 pixels wide: who, what they want, what threatens them.
2. Real depth: a tilted camera, a big hero in front, layers that overlap, no flat empty areas.
3. Saturated gradients in sky, ground and objects; warm light against cool shade; nothing grey.

Material and light

4. Glossy toy surfaces: rounded edges, crisp highlights, a coloured rim that lifts shapes off the back.
5. Soft contact shadows; everything sits on the ground.

Characters

6. Chunky: the head a third to half of the height, small body, fat hands and feet; a silhouette you
   could name.
7. Faces act: big eyes with moving pupils and brows, a real mouth. Panic, smugness, joy and heartbreak
   each read at phone size without a label.
8. Bodies act: squash and stretch, anticipation, wobble, hair and props that follow. Never a sliding
   statue.
9. A cast with personality; enemies are characters too.

Drama

10. A want and a threat, acted, before any input.
11. Hits have weight: splats, chunks, flying bodies, coins; crowds wobble as a mass.
12. Failure hurts to watch and is funny; success is over the top.
13. The camera acts: push-ins, slow motion and shake on the big moments.

Ad voice

14. Fat outlined numbers in the world that bounce when they change; a caption in the ad voice; the Hand
    in the opening shot, on Milo, and playing him badly until you touch the screen.
15. Looks like money: a dressed set, props with detail, one style, no bare primitive anywhere.

Hard rules: every character, name, prop and scene is our own. Nothing resembles a known game's, film's
or toy line's characters, or restages a known ad. If it reminds you of something specific, change it.
