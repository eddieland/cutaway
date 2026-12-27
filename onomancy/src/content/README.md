# src/content

Content is data, not code (ADR 0003).

- `data/` holds the JSON. It holds `breeds.json`, `training.json` (the
  drills), `foods.json`, `tournaments.json` (the ranked calendar and its
  opponents, each with a technique list and a stance), `techniques.json` (what
  a creature learns and fights with), `pastimes.json` (what a month can be
  spent on besides work and rest, and the farm generation each one opens at),
  `habits.json` (what a creature does without being told, and what that is
  worth), and every balance constant in `tuning.json`.
- `schema/` holds the zod schemas that describe that JSON.
- `validate.ts` parses `data/` against `schema/` and fails loudly.

This directory depends on nothing else in `src/`. The sim receives validated
content as an argument. It never loads files.

Every number on a technique is a content field, like a drill's gains. None of
them is a `tuning.json` key, because a technique's numbers belong to that
technique and not to the game. The three technique classes go the other way.
They are fixed in `schema/technique.ts` rather than being content ids. The
`stance` payload, the stance policies, and the class-liveness assertion all
need a closed set the type checker can see. A fourth class is therefore a
design decision, not a content edit.

Two rules on `techniques.json` are enforced rather than conventional, and both
belong to the class triangle. An attack's `bypass` is the share of a held ward
it drives through, and a ward's `bypass` must be 0. Every breed must hold a
technique in every class. Selection falls through, so a breed with nothing in
a class fights two of its three stances identically (ADR 0013).

Three rules on `habits.json` and `pastimes.json` are enforced too. Every habit
has at least one effect that helps and one that harms. The effects of all
habits at full strength never bring a multiplier to zero. No habit's coins can
break the bound on money (`AGENTS.md` invariant 4). An effect is one of a
closed set of kinds in `schema/habit.ts`, because the sim has one reader for
each kind. The four temper axes are closed for the same reason. A new habit or
pastime is a content edit. A new kind of effect is a code change.

A balance change is a diff to `data/tuning.json` plus a harness snapshot diff.
It gets no spec and no code change. A change to a technique field or to an
opponent's style is the same kind of change. It follows the same rule, with one
addition. It may move `test/fixtures/battle-log-golden.json`, and the
commit has to say so.
