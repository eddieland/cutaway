"""PyTorch's answers for the page's own math, written as fixtures that the unit tests hold it to.

    uv run referee.py

One file for each exhibit: what the network says, every gradient, and the weights after each of a few Adam updates
(E8.2); and the children evolution's update must produce (E8.1). In doubles, so that what differs is the page.
"""

import json
from pathlib import Path

import torch

from driver import INPUTS, OUTPUTS, WEIGHTS, mistake, think

EXHIBITS = Path(__file__).resolve().parents[2] / "exhibits"
EXAMPLES = 32
PACE = 0.01
UPDATES = (1, 2, 10, 50)
U32 = 0xFFFFFFFF


def imitation() -> dict:
    torch.manual_seed(8)
    # Kept short, as a file of plain numbers: rounded first, then used, so that both sides start from the same.
    weights = (torch.randn(WEIGHTS, dtype=torch.float64) * 0.6).round(decimals=4)
    senses = torch.rand(EXAMPLES, INPUTS, dtype=torch.float64).round(decimals=4)
    taught = (torch.rand(EXAMPLES, OUTPUTS, dtype=torch.float64) * 1.8 - 0.9).round(decimals=4)
    flat = weights.clone().requires_grad_()
    loss = mistake(flat, senses, taught)
    loss.backward()
    answers = think(flat, senses).detach()
    gradient = flat.grad.clone()

    flat = weights.clone().requires_grad_()
    adam = torch.optim.Adam([flat], lr=PACE)
    after = {}
    for update in range(1, max(UPDATES) + 1):
        adam.zero_grad()
        mistake(flat, senses, taught).backward()
        adam.step()
        if update in UPDATES:
            after[str(update)] = flat.detach().tolist()
    return {
        "torch": torch.__version__,
        "pace": PACE,
        "weights": weights.tolist(),
        "examples": torch.cat([senses, taught], dim=1).flatten().tolist(),
        "answers": answers.flatten().tolist(),
        "mistake": loss.item(),
        "gradient": gradient.tolist(),
        "after": after,
    }


def scramble(h: torch.Tensor) -> torch.Tensor:
    """core/hash.ts, in 64-bit integers cut back to 32 after every line."""
    h = h ^ (h >> 16)
    h = (h * 0x85EBCA6B) & U32
    h = h ^ (h >> 13)
    h = (h * 0xC2B2AE35) & U32
    return h ^ (h >> 16)


def hash_cell(seed: torch.Tensor, x: torch.Tensor, z: torch.Tensor) -> torch.Tensor:
    h = scramble(seed ^ 0x9E3779B9)
    h = scramble(h ^ x)
    return scramble(h ^ z)


def evolution() -> dict:
    """A crowd of 16 with made-up scores: who each child's parent is, and the child's weights."""
    seed, generation, drivers, contest, change = 5, 3, 16, 12, 0.2
    torch.manual_seed(1)
    parents = torch.randn(drivers, WEIGHTS, dtype=torch.float64).round(decimals=3)
    scores = torch.randint(0, 4000, (drivers,))
    child = torch.arange(drivers)
    toss = hash_cell(torch.tensor(seed), torch.tensor(generation), child)
    rivals = hash_cell(toss[:, None], torch.arange(contest)[None, :], torch.tensor(1)) % drivers
    # argmax gives the first of equals, as the strict `>` in technique.ts does.
    parent = rivals.gather(1, scores[rivals].argmax(dim=1, keepdim=True)).squeeze(1)
    parent[0] = scores.argmax()
    h = hash_cell(toss[:, None], torch.arange(WEIGHTS)[None, :], torch.tensor(0))
    dice = (h & 255) + ((h >> 8) & 255) + ((h >> 16) & 255) + (h >> 24)
    bell = (dice.double() / 255 - 2) * 3**0.5
    amount = torch.full((drivers, 1), change, dtype=torch.float64)
    amount[0] = 0
    children = parents[parent] + amount * bell
    return {
        "torch": torch.__version__,
        "seed": seed,
        "generation": generation,
        "change": change,
        "parents": parents.flatten().tolist(),
        "scores": scores.tolist(),
        "parentOf": parent.tolist(),
        # The champion, and three children: enough to catch a wrong weight without a file of thousands of numbers.
        "children": {str(i): children[i].tolist() for i in (0, 1, 7, 15)},
    }


for exhibit, fixture in (("do-as-i-do", imitation()), ("survival-of-the-furthest", evolution())):
    path = EXHIBITS / exhibit / "src" / "pytorch.json"
    path.write_text(json.dumps(fixture) + "\n")
    print(path.relative_to(EXHIBITS.parent), path.stat().st_size, "bytes")
