# Architecture decision records

Short. One decision per file, numbered. An ADR is never edited after
acceptance. Supersede it instead, with a new ADR that names the one it
replaces. The format is Context, Decision, Consequences.

An accepted ADR keeps the wording it was accepted with. The documentation
style in `AGENTS.md` therefore does not apply retroactively here. Write a
new ADR in that style. Do not restyle an old one.

| # | Decision |
| --- | --- |
| [0001](0001-deterministic-headless-sim-core.md) | Deterministic headless sim core |
| [0002](0002-everything-is-an-action.md) | Everything is an action |
| [0003](0003-content-is-data.md) | Content is data, not code |
| [0004](0004-balance-harness-is-the-test-suite.md) | The balance harness is the real test suite |
| [0005](0005-agent-cannot-see-the-game.md) | The agent cannot see or feel the game |
| [0006](0006-single-package.md) | Single package, not a monorepo |
| [0007](0007-shrine-is-a-hash.md) | The shrine is a hash, not a model |
| [0008](0008-the-farm-outlives-the-creature.md) | The farm outlives the creature |
| [0009](0009-the-farm-remembers-an-arrival.md) | The farm remembers when its creature arrived (amends 0008) |
| [0010](0010-the-shrine-hash-is-frozen.md) | The shrine hash is frozen, and its constants are not balance |
| [0011](0011-the-sim-narrates-the-renderer-paces.md) | The sim narrates, the renderer paces |
| [0012](0012-a-sample-of-farms-spreads-across-the-year.md) | A sample of farms spreads across the year |
| [0013](0013-the-ladder-is-the-difficulty.md) | The ladder is the difficulty, and the climb is the measure (amends 0012) |
| [0014](0014-the-client-is-a-portal.md) | The client is a portal, not an owner |
| [0015](0015-the-canonical-keyword-is-frozen.md) | The canonical keyword is NFC and trim, and it is frozen |
| [0016](0016-a-ranch-client-on-a-generic-stage.md) | A ranch client on a generic stage |
| [0017](0017-the-creature-has-a-say.md) | The creature has a say |
| [0018](0018-the-calls-are-data-on-the-entry.md) | The calls are data on the entry |
| [0019](0019-the-deployed-site-serves-the-ranch.md) | The deployed site serves the ranch (amends 0016) |
| [0020](0020-a-link-is-the-log-and-a-check.md) | A link is the log and a check |
| [0021](0021-the-ranch-is-the-front-page.md) | The ranch is the front page (amends 0014, 0016, 0019) |
| [0022](0022-a-script-can-make-a-model-in-blender.md) | A script can make a model in Blender |

One prediction in ADR 0004 has not held. It expects harness runtime to become a
cost to manage with `worker_threads`. The harness is still single-threaded, and
it finishes in about seventy-five seconds at the defaults. `src/harness/README.md`
records why that stays the case. An ADR is a record of a decision and not a
status page, so ADR 0004 keeps its wording.
