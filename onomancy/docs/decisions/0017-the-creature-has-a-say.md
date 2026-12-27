# 0017. The creature has a say

Status: accepted. Date: 2026-12-23.

## Context

The player made every choice in a month, and the creature had none. A keyword
decided a creature's numbers and nothing about its behavior. The owner wants a
creature with a character that the player shapes.

Three rules limit the design. The shrine hash is frozen (ADR 0010). Each action
has a fixed number of RNG draws. The harness must be able to say whether one
way to play is right for everybody (ADR 0004).

## Decision

1. **The shrine reads a temper and two tastes from new lanes after the old
   ones.** No old lane changes its meaning. Every keyword keeps its breed,
   stats, and lifespan.
2. **The creature acts, and the player answers.** A regimen action may open a
   moment that names a habit. The player praises it, scolds it, or says nothing.
   Praise strengthens the habit, and a scolding weakens it.
3. **Every habit has a good side and a bad side.** Content does not load without
   both, and the harness measures both.
4. **Praise loses its worth when it is constant.** A scolding costs bond, and
   the temper decides how much.
5. **Every regimen action draws exactly twice for its moment.** The count does
   not depend on what happens.
6. **An old save is refused.** The new draws make it replay to another life.
7. **The access experiment runs on five times the keyword seeds.** Its threshold
   does not change.

## Consequences

- No answer is right for every creature. Between any two of silence, praise,
  and scolding, the median difference is under 0.07. Each one beats each other
  one for 7% to 21% of keywords. Praise and scolding toward a plan beat random
  answers for 34% of keywords and lose for none.
- Two rows are thin. The 7% above has a target of 5%. The weakest side of any
  habit reads 0.338 against 0.33. The next tuning pass can break either one.
- The access row read 0.786 before this change and 0.307 after it, at 40 seeds.
  That looked like a break, and it was a small sample. The new rules read 0.31
  to 0.65 at 40 seeds, on the harness seed alone. At 1500 seeds they read 0.48,
  and the old rules read 0.49. At 200 seeds the row now reads 0.407.
- `balanced` reaches rank A in 10% of lives, down from 24%. The target
  is 5% to 40%. `balanced` never answers a moment. This change did not separate
  the causes of the drop.
- Bond does nothing yet. It is here so that the change that adds calls to the
  ring has a meter that the player has already earned.
- Tastes follow the order and number of foods in content. A new food changes
  the tastes of existing keywords. It changes nothing else about them.
- The harness takes about 75 seconds, up from 20. The limit for this change was
  two minutes.
