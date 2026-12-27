## ADDED Requirements

### Requirement: Interactive play mode
`pnpm sim --play [--seed <n>] [--keyword <s>] [--load <path>]` SHALL start a
session through the portal (from the save at `--load` when given, otherwise
from the seed and keyword, with `--keyword` taken exactly as the flag gives
it) and then read one command per line from stdin, printing the portal's
text render after every command. The commands SHALL be: `train <drill> [<intensity>]`,
`rest`, `feed <food>`, `enter <tournament> [<stance>]`, `next`,
`succeed <legacy> <keyword...>` with `--replace <n>` for a roster slot,
`undo`, `moves`, `save <path>`, `load <path>`, and `quit`. A keyword typed
at the prompt SHALL be canonicalised; one given by flag or read from a save
SHALL NOT be. A command whose action is inapplicable SHALL print the sim's
reason and change nothing; an unknown command SHALL print the command list
and change nothing. The play mode SHALL contain no game logic: every state
it prints came out of the portal.

#### Scenario: A scripted game is a golden
- **WHEN** a fixed script of commands is piped to `pnpm sim --play --seed 42` twice
- **THEN** stdout is byte-identical both times and equals the committed golden, and the final state printed equals the portal's replay of the script's applicable actions

#### Scenario: A refused move prints its reason
- **WHEN** `enter` names a meet in the wrong month
- **THEN** the output contains `wrong_month`, the next render is unchanged, and the log is one action shorter than if it had applied

#### Scenario: Flags are exact, prompts are canonical
- **WHEN** play mode starts with `--keyword " x"` and later a `succeed` at the prompt names ` y `
- **THEN** the first creature is the shrine's reading of ` x` and the successor is the reading of `y`

#### Scenario: Save and load are the log
- **WHEN** a script plays five moves, saves, and a second run loads that file
- **THEN** the second run's first render equals the first run's render after the fifth move
