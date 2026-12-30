# The referee

PyTorch, beside the page and never in it (D91). It has two jobs: its numbers hold the Learning wing's own math to
account, and it trains a driver beforehand whose plain weights the page can seat.

Needs `uv`. PyTorch comes from PyPI: 5.5 GB on Linux, with the CUDA libraries it never uses, into `tools/referee/.venv`,
which is not committed.

```sh
cd tools/referee
uv run referee.py                                   # writes both exhibits' src/pytorch.json
node src/roads.ts write                             # 80,000 examples from 200 random roads, into .lab/referee/
uv run train.py                                     # drivers taught on 1, 3, 10 and 200 of those roads
node src/roads.ts exam                              # each of them on 60 roads it never saw
node src/roads.ts keep                              # the last into packages/sim/src/schooled-driver.ts
node src/roads.ts evolve 1                          # E8.1's crowd bred on an oval and on the opening road, examined
node src/roads.ts slips 1                           # E8.2 untouched: copies that last, before and after the slips
node src/roads.ts wall                              # E8.3's sixteen roads, into its src/roads.ts
node src/roads.ts champion 1                        # E8.3 untouched: exam roads passed, the oval and then many roads
node src/roads.ts fresh 1                           # the same on 60 roads that E8.3 was not tuned on
```

`pnpm test` reads the fixtures and needs no Python. Write them again when the network, its order of weights or the
update changes.

| File         | What it is                                                                  |
| ------------ | --------------------------------------------------------------------------- |
| `driver.py`  | The network, with the 90 weights in the page's order                        |
| `referee.py` | Answers, gradients, Adam updates and evolution's children, in doubles       |
| `train.py`   | Training beforehand, with PyTorch's own Adam and a learning rate that falls |
| `roads.ts`   | The world, for both: random roads, the steady hand's examples, and the exam |
