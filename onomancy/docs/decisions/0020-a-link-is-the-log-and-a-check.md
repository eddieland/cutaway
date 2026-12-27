# 0020. A link is the log and a check

Status: proposed. Date: 2026-12-23.

## Context

The owner wants to send a creature to a friend as a link, with no server. The
link must then hold the creature. There are three things that it can hold:

- **The word.** It names a newborn. Everything the player did is missing.
- **The state.** It is a second save format. It can hold a creature that no game
  reaches, and it does not know how the family looks.
- **The log.** It is what a save holds (ADR 0002). It gives the state, the family,
  and the past, through code that already exists.

## Decision

1. **A link holds the log.** The portal writes each action as its position among
   the moves that the sim allows at that step.
2. **A link holds a check of the final state.** A reader replays the log and
   compares. It refuses the link when the check does not match.
3. **A link stands after the `#` of the address.** A browser does not send that
   part to a server.
4. **A link is for looking.** A client shows the creature. It does not store the
   farm, and it dispatches nothing to it.

## Consequences

- One life is about 330 characters. A farm of twelve lives is about 2700.
- A change of the rules, the tuning, or the content ends each older link whose
  farm it touches. A save has the same weakness and no check.
- A link holds each word that the player said on that farm. The client says so.
- A creature that moves to another farm needs a new action, a new ADR, and an
  answer to invariant 7.
