# Raising: the rules of a week

Numbers here are starting points. `tools/bots.ts` decides the real ones; keep them all in `src/sim/tuning.ts`.

## State

- Five stats from about 20 to 999. Each gains `drill x aptitude x stage x spirit x facility`.
- Stage by age as a share of its life: hatchling (to 0.1), young (to 0.35, learns fastest), prime (to 0.75), old.
- `energy`, `fullness`, `mood`, `trust`, `spirit`: 0 to 100. `girth`: -1 to 1. `strain`: hidden, and it shortens life.
- Eight habits, 0 to 5.

## The week

1. Diet. Six foods, bought by the week. Each nudges stats, girth and mood; one is loved and one is hated, and you find
   out which by watching its face. The last choice is kept.
2. One activity: a drill (one stat), a hard drill (two stats, much more tiring), play (mood and trust), rest (energy,
   strain), an outing (finds; opens later), or the fair.
3. Result: slack, fair, good or great, by energy, mood, spirit and habits, shown by how the animal does it.
4. Perhaps a moment, with praise, scold, or let it be. About two weeks in three, never two alike in a row, and drawn
   from the habits it has, the temperament it was born with, and what it was doing.
5. Condition, weather, age, bills, news.

Work with low energy and it strains itself: a limp for a week, and a slice of its life gone. The player is always told
in the world first (it yawns, it limps, the coat goes dull) and in words second.

## Habits

| Habit   | On the ranch                                          | In the ring                                     |
| ------- | ----------------------------------------------------- | ----------------------------------------------- |
| Digger  | Finds pips and curios; ruins the garden, gets muddy   | Tricks land harder; loses crowd for mess        |
| Napper  | Rest restores much more; sometimes sleeps through     | Regains more breath; slow to start              |
| Showoff | Happier, better prizes; sulks when nobody looks       | Wins the crowd; sometimes struts unbidden       |
| Bruiser | Brawn grows faster; breaks fences, which cost pips    | Rushes shove harder; its guard is worse         |
| Glutton | Puts on Hide and girth; eats for two                  | More health; less nimble                        |
| Rambler | Outings and Nimble better; some weeks it is just gone | Sidesteps better; harder to hold in the middle  |
| Clinger | Trust grows fast; pines when drilled hard             | Nearly always does as called; panics when hurt  |
| Watcher | Spark and Nerve grow faster; storms frighten it       | Reads the rival far better; hesitates to strike |

Every habit must be worth building a life around for some goal, and none for all of them.

## Praise and scolding

- Praise: habit up, mood up, trust up. A sayling praised for everything grows spoiled: praise loses its weight when it
  is handed out three weeks running.
- Scold: habit down, spirit up a little, mood down, trust down by how timid it is. Scolding a frightened animal, or for
  something it did not mean, does harm.
- Let it be: habit fades slowly, nothing else.
- A great effort can be praised too: spirit up.

Its temperament answers for it: a warm one leans in, a prickly one pretends not to care, a bold one gets worse out of
spite, a shy one hides behind the barn. The words and the animation both come from temperament.
