## Context

The page has no server, so the link must hold everything. A chat limits the
length of a message, and some chats cut a long link. ADR 0014 says that a session
is its log. ADR 0020 records the choice of the log over a picture of the state.

## Decisions

- **D1. The log, as choices.** At each step the text holds the position of the
  move among the moves that the sim allows. The reader replays the log, so it has
  the same list. A month costs about ten bits. No content id is in the text.
- **D2. One large number.** Each value is a digit whose base is the number of
  possible values. The text is that number in base 36. Letters and digits survive
  every chat, and capitals do not matter.
- **D3. Position 0 is the end.** A reader that has used the whole number reads 0.
  Every text therefore ends, and the length of the log is not stored.
- **D4. A check of the final state.** The text holds 32 bits of the digest of the
  final state. The reader refuses a farm with another digest. That covers a cut
  link, a mistyped link, and a link from before a change of rules or tuning.
- **D5. The text stands after the `#`.** A browser does not send that part of an
  address to a server. The host of the page never sees a farm.
- **D6. A visit writes nothing.** The guest is a session that the client shows and
  never dispatches to or stores. The page removes the text from the address when
  the visit ends.
- **D7. No new action and no state slice.** The logic is in `src/portal/link.ts`.
  No module of `src/sim/systems` changes.

## Risks / Trade-offs

- [A tuning change ends every older link] → The page says so and asks for a new
  link. A creature with other numbers is worse.
- [The link holds every word that the player said to the jar] → The page says so
  before the player copies the link.
- [A link grows with the farm] → One life is about 330 characters. Five are about
  1200, and twelve are about 2700. Some chats stop at 2000.
- [Anybody can write a link by hand] → It can only hold a farm that the rules
  allow, and it never reaches the save of the reader.
