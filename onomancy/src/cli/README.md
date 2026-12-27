# src/cli

The agent's entry point. Everything an agent needs to run, inspect, and replay
the game happens here. It is headless, with plain text or JSON output.

`pnpm sim --seed 42 --policy balanced --until-death`

| Flag | Meaning |
| --- | --- |
| `--seed <n>` | The run's seed. Same seed, same output, byte for byte. |
| `--policy <name>` | One of the scripted policies in `src/policies`. |
| `--keyword <s>` | The keyword the shrine reads the creature from. Any string, including the empty one. Defaults to the harness's reference keyword, so a run without it is the creature the committed snapshots were measured on. |
| `--until-death` | Run until lifespan reaches 0. Wins over `--years`. |
| `--years <n>` | Cap the run at that many years. |
| `--generations <n>` | Run `n` creatures on one farm instead of one creature. Ignores `--years` and `--until-death`. |
| `--disposition <name>` | What to do with a creature that dies. One of the dispositions in `src/policies`. Defaults to `coach-then-combine`. |
| `--json` | Print the whole run as one JSON document instead of a table. |
| `--play` | Read commands from stdin, and print the portal's render after each. See below. |
| `--load <path>` | With `--play`, start from the save at that path instead of from the seed and keyword. |

The exit code is 0 on success. It is non-zero on an unknown policy, an unknown
disposition, or a bad argument. There is no such thing as a bad keyword. The
sim hashes exactly the code points it is given, so every string names a
creature. Any rule about what a keyword may look like would be a client's
canonicalisation rather than the sim's.

Before the first month line, the run prints one `origin:` line. It names the
keyword, the shrine version that read it, and the breed. It then names the six
base stats and the six affinities. It closes with the starting lifespan and the
innate techniques. Every line after it follows from that one. The keyword is
JSON-quoted. A trailing space, an empty keyword, and a keyword of only
whitespace therefore all read as themselves. They are three different
creatures.

A month line reads `compete:<stance>` when the month was spent in the ring.
The class the creature fought in is therefore on the page beside the result.
The line ends with `learned <ids>`, which names whatever that month's training
taught. It reads `-` for a month that taught nothing. The `summary:` line ends
with the techniques the creature knew at death.

The text output prints **no battle log**. The CLI is not a renderer, and a
beat name never reaches it. `--json` carries a log, in a `battles` array on
each competing month's record. That array holds the narrated log of every
battle the meet fought, in bracket order. The sim derives it from the state
the meet was entered from, and stores it nowhere (ADR 0011). Each month record
also carries `learned`, and each summary carries a `techniques` array.

`pnpm sim --seed 42 --policy balanced --keyword "morning tide" --until-death`

`pnpm sim --seed 42 --policy balanced --disposition coach-then-combine
--generations 3`

With `--generations` the month lines stay on the farm's clock, which never
resets. A `succession:` line marks where one creature gave way to the next. It
names the legacy, and the successor's keyword and breed. It also names whether
the successor is an offspring, the stat total it starts from, and the roster
length. Each creature gets its own `summary:` line, with ages measured from its
own arrival. The run ends with one row per generation. A row holds the peak
rank, the age it was reached, and the final stat total. `--json` carries the
same data in a `generations` array. Each entry has its own `origin`, alongside
a top-level `origin` for the farm's first creature. The disposition names the
line's own keyword, so every generation of one farm is the same shrine
creature.

## Play mode

`pnpm sim --play --seed 42`

The same binary, reading commands from stdin instead of driving a policy. It
dispatches each command through the portal, and it prints the portal's text
render after every one. A play session is therefore a sequence of `renderText`
outputs and nothing else. It is deterministic under a scripted stdin. The same
script produces the same bytes, which is what makes
`test/fixtures/play-transcript.txt` a golden.

| Command | Does |
| --- | --- |
| `train <drill> [<intensity>]` | Spend the month in the gym. Intensity defaults to the middle of the three. |
| `rest` | Spend the month recovering. |
| `play <pastime>` | Spend the month on something else. |
| `praise` / `scold` | Answer what the creature just did. Once for each moment. |
| `feed <food>` | The month's one meal. Free, and it does not spend the regimen. |
| `enter <meet> [<stance>]` | Fight this month's bracket. Stance defaults to the first class in canonical order. |
| `next` | End the month. |
| `succeed <legacy> <keyword...>` | Seat the successor. `--replace <slot>` names a roster seat, and belongs only to the coach legacy. |
| `undo` | Take back the last action, by replaying a shorter log. |
| `lineage` | List the creatures this farm has buried. |
| `moves` | List what would apply right now, in the words that would produce it. |
| `save <path>` / `load <path>` | The action log, on disk. |
| `quit` | Stop. |

Ids match by prefix when the prefix is unambiguous, so `train stone` and
`enter paddock h` work. An exact id always wins over a prefix. An ambiguous
prefix says which ids it matched. A command whose action the sim would refuse
prints `refused <reason>`, which is the sim's own clause from `applicability`.
It changes nothing. A command that is not in the table prints the list above,
and it changes nothing.

**Flags are exact. Prompts are canonical.** `--keyword " x"` seats the
creature ` x` reads to, spaces and all. Headless mode is the sim's own door,
and the harness runs through it. A keyword typed at a `succeed` prompt is
canonicalised first: NFC and trim, and nothing else (ADR 0015). A player typed
it. `--load` reads the keyword the save holds, and it does not touch that one
either.

Play mode is a client of the portal, in the way the ranch is. It builds
an action from words and hands it to `dispatch`. Every number it prints came
out of `renderText`. Headless mode is the sim's own door. The two modes share
the flags, the content load, and the exit codes. They share nothing else.

The CLI may import anything below it, and the portal beside it. It never
imports `src/ranch`.
