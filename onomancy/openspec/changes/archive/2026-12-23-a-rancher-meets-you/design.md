## Context

The ranch asks one question at a time in a panel over the picture. The story loop
in `src/ranch/story.ts` reads the portal's views and picks the next question.

## Decisions

**A lesson is a line in a panel that already asks something.** It needs no extra
tap, so a player who ignores it loses no time. The alternative was a scene for
each lesson. A scene stops the game to talk about the game. Only the meeting at
the gate and the goodbye are scenes.

**A lesson has a test and a text, and nothing else.** `src/ranch/lead.json` holds
the text. `src/ranch/guide.ts` holds the order and the test for each lesson. A
test reads the portal's views, for example "a meet of its rank is open today".

**At most one lesson in a panel, and at most two sentences in a lesson.** A test
holds both limits. The first lesson in the order wins, and the others wait.

**A lesson counts as given when the player answers the panel that shows it.** A
page that was closed in the middle shows it again.

**The page keeps the list under its own key.** The farm's save format does not
change, and a link to a farm does not say what its owner knows. A player who has a
farm and no list has played before. That player knows everything already. The gate
writes the list, still empty, before it opens the jar. A new player who loads the
page again therefore keeps the lessons.

**She is a creature of the stage with a new body plan.** `folk` uses the same
clay, rig, face, and springs as the animals, so she looks and moves like them. The
plan is not in the list that a word can draw from, so no existing creature
changes.

**On a phone her face stands beside her words.** The stage draws the portrait
from the same model. A person 150 pixels tall cannot act with an eyebrow.

**What she remembers comes from the log.** She reads the same facts that the
goodbye reads. The page stores no second history.

## Risks

- She can take the light from the creature. She therefore stands at the edge of the
  picture and speaks once about each thing. After the first meet she is silent in
  the ring.
- She can repeat her joke. A line that is only a joke appears once in a life.
