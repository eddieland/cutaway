# The ranch client

The web client of the game, on the portal. `index.html` is its page, and the
front page of the site. `/ranch.html` forwards to it, for older links (ADR 0021).

```sh
pnpm dev                                        # then open the address that it prints
pnpm build:ranch                                # one self-contained file: dist-ranch/ranch.html
pnpm play:ranch --word pickle --months 3        # plays the page and writes pictures and a log to .shots/
```

| File                 | What it does                                                                         |
| -------------------- | ------------------------------------------------------------------------------------ |
| `story.ts`           | The order of a life. It asks for one portal move, dispatches it, and shows the state |
| `bout.ts`            | A meet, shown beat by beat, with the calls from the corner                           |
| `place.ts`           | The picture and the sound: who stands where, the camera, and the hour                |
| `hands.ts`           | A poke and a pat, and what each creature thinks of them                              |
| `habits.ts`          | What a creature does with its own time. The temperament chooses                      |
| `errand.ts`          | One such thing, step by step. It ends when the story needs the creature              |
| `things.ts`          | The spoon, the sock, the leaf, and the treat: where each is, and who has it          |
| `treat.ts`           | One treat each month. The farm does not know about it                                |
| `company.ts`         | What the files above need to know about the place                                    |
| `snapshot.ts`        | A small print of the picture, to keep or to send                                     |
| `panel.ts`           | The page: one question at a time                                                     |
| `animal.ts`          | A keyword and an origin to a body for the stage                                      |
| `farm.ts`            | How the family looks. It walks the log, because the sim keeps no past life           |
| `cast.json`          | Every content id, as a place, a movement, and words. No id is in the code            |
| `lead.json`          | The rancher: her looks, her faces, and every line she says                           |
| `lead.ts`            | The types of `lead.json`, and the blanks in a line                                   |
| `guide.ts`           | Which lesson is due in which panel, and the list of those that were given            |
| `book.ts`            | The page that holds what she explained                                               |
| `album.ts`           | The pictures in the book                                                             |
| `diary.ts`           | Page one: the first day in a few lines, made from the actions                        |
| `words.ts`           | Numbers and effects as words                                                         |
| `storage.ts`         | The save, in the browser. It also reads a farm of the older plain page               |
| `news.ts`            | The notice board on the fence: what changed for a player. `tools/changelog.ts` has the words |
| `link.ts`            | A farm in the address of the page, to send and to open (ADR 0020)                    |

The About page has the button "Send NAME to a friend". The link opens the
creature for somebody else, to look at. A visit writes nothing to the reader's
save.

Etta Thrupp runs the ranch and explains it (`docs/brief/lead.md`). A lesson is a
line in a panel that already asks something, and it comes once. The list of
lessons is in the browser under `onomancy.ranch.known`, beside the save and not
in it. To see the opening again, remove that key and the save, and also
`onomancy.save` if a farm of the older plain page is there.

The first day with the first creature has its own order: a hand, an outing, a
supper, and page one. It shows no number and no work, and it ends with a place to
stop. A player whom Etta teaches meets it on a first farm, and a player with older
lessons does not. After it, the rank, the coins, and the row of months each come
with the lesson or the page that first needs them. `lead.json` holds the words of
the day under `day`. The key `onomancy.ranch.known` remembers the farm whose page
is written. A player who left there finds the page open again.

The notice board opens from the first question ("Say a word to the jar.") and from the About page. A dot marks news
since the last look, on that button and on About. `localStorage` holds the time of the last look, under
`onomancy.ranch.news`.

A pat, a treat, and a picture dispatch no action. The pictures are in the browser
under `onomancy.ranch.album`. The book keeps the last twelve.

Three rules keep it a client:

- It holds no game rule. Each button is a move from the portal, and each number is from a view.
- It never says what the player has not learned. A taste is unknown until the creature has eaten the food. A tell in
  the ring describes how the rival stands, and never names the class.
- Nothing depends on the time that a picture takes. `?still` stops the clock, and a tool then steps it through
  `globalThis.lab`.

`docs/brief/ranch.md` describes the look, and where it departs from the accepted brief.
