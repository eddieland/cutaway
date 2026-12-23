"""Train drivers beforehand on many roads, and hand over their plain weights.

    node src/roads.ts write && uv run train.py && node src/roads.ts exam && node src/roads.ts keep

The same network and the same mistake as the page's; only the examples differ. One driver for each number of roads,
the same number of lessons for all, so that the exam shows what more roads are worth.
"""

import json
from pathlib import Path

import torch

from driver import INPUTS, OUTPUTS, WEIGHTS, mistake

FOLDER = Path(__file__).resolve().parents[2] / ".lab" / "referee"
EXAMPLES_A_ROAD = 400
SCHOOLS = (1, 3, 10, 200)
LESSONS = 6000
LESSON = 1024

torch.set_num_threads(2)
# `bytearray`: PyTorch wants memory it could write to.
data = torch.frombuffer(bytearray((FOLDER / "examples.f32").read_bytes()), dtype=torch.float32)
examples = data.view(-1, INPUTS + OUTPUTS)

for roads in SCHOOLS:
    torch.manual_seed(1)
    known = examples[: roads * EXAMPLES_A_ROAD]
    flat = (torch.randn(WEIGHTS) * 0.4).requires_grad_()
    adam = torch.optim.Adam([flat], lr=0.01)
    calm = torch.optim.lr_scheduler.CosineAnnealingLR(adam, LESSONS, eta_min=0.0005)
    for _ in range(LESSONS):
        batch = known[torch.randint(len(known), (LESSON,))]
        adam.zero_grad()
        mistake(flat, batch[:, :INPUTS], batch[:, INPUTS:]).backward()
        adam.step()
        calm.step()
    with torch.no_grad():
        left = mistake(flat, known[:, :INPUTS], known[:, INPUTS:]).item()
    (FOLDER / f"{roads}.weights.json").write_text(json.dumps(flat.tolist()))
    print(f"{roads} roads: mistake {left:.4f}")
