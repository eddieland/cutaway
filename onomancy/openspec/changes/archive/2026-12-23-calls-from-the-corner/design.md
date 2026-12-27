## Context

ADR 0002 says that everything is an action. ADR 0011 says that a log is a pure
function of the state and the action. A battle that stops for the player must
keep both.

## Decisions

- **D1. The calls are data on the entry.** No state holds a battle in progress.
  A client narrates the entry with the calls so far, shows the beats up to the
  next open corner, asks, and narrates again. It dispatches the entry once.
- **D2. One more call never changes what was already seen.** The draws are in
  order, and a call only draws at its own corner. A test holds this.
- **D3. The tell is in the log and not in the text.** A client that prints it
  gives the answer away. A client that poses it asks the player to read it.
- **D4. The classes are the three that techniques have.** A creature that knows
  no feint can still be told to feint. It gets the edge and swings its own blow.
- **D5. A creature that does not listen leads with its entry stance.** That can
  still be the right lead. The edge is worked out from what it did.

## Risks / Trade-offs

- [The harness never calls] → It says nothing about called play. A player who
  reads every tell wins about three times as many rounds, in an equal match, as
  a player who repeats what the opponent leads with. A calling policy is the
  next step.
- [A client can look ahead] → The log is a pure function, so a program can try
  each call. This game has no opponent to cheat.
