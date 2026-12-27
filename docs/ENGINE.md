# A six-file kit for independent games

Use **B for the next small game**. Three browser fixes still need to travel, and D used B's kit unchanged. It saved 209
game lines for 413 bytes. Count the kit and a lone game grows by 137 lines. Skip the family engine. Babylon added 152 kB
without saving a block edit.

| Breaker slab        | Unique / game lines | gzip kB | First s | Frame ms | Heap MB | Edit +/− |
| ------------------- | ------------------: | ------: | ------: | -------: | ------: | -------: |
| A · Breaker         |         190 / 2,853 |   237.7 |   10.38 |    1,599 |    7.68 |      4/4 |
| B · Three + kit     |          45 / 2,644 |   238.1 |   10.72 |    1,836 |    7.69 |      4/4 |
| C · Babylon         |         512 / 2,326 |   389.4 |    8.09 |      647 |    8.88 |      4/4 |
| D · Ferrowind + kit |          98 / 2,697 |   238.3 |   10.06 |    1,889 |    7.72 |      6/6 |

Adapter and port / game excluding kit. Each edit shares another +22/−1. Medians at 390 × 844, CPU slowed 4×, **software
WebGL 2**. Completed draws, JS heap after ten restarts. A fell to 933 ms with C's sample count. C omits spray.

**Copy** `clock`, `loop` (pause and teardown), `input`, `audio` (unlock and suspend), `score` and `quality`. Keep
rendering, camera, collision, animation, seeds, menus, loading, sounds and save formats local. Replay belongs in tests.

**Delivery** · Copy by revision. Patch each copy. If fixes diverge by game three, use a pinned package and pay for
releases and upgrades. One repo buys atomic fixes for seven moves and shared CI. After the next game, patch Breaker's
controls, then Airstrafe's audio. Never migrate Ferrowind, Tidewall, Realgameplay, Onomancy, Brasswake or Cutaway
wholesale.

**Case against** · Babylon needed the fewest game lines. It finished frames faster in every round. A fresh project
avoids the shader port. The kit saved no block edits. Copies can leave the same bug unfixed in six games.

**Revisit in a year** if Babylon wins two new rooms on real phones at equal quality, starts no slower and costs fewer
edits.

[Audit](../study/engine/audit.md) · [Candidates](../study/engine/candidates.md) ·
[Runs and costs](../study/engine/README.md) · [Four pictures](../study/engine/four.jpg)
