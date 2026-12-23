"""The driver's brain in PyTorch: the same 90 numbers, in the same order, as packages/sim/src/brain.ts."""

import torch

INPUTS = 8
HIDDEN = 8
OUTPUTS = 2
OUTPUT_AT = HIDDEN * (INPUTS + 1)
WEIGHTS = OUTPUT_AT + OUTPUTS * (HIDDEN + 1)


def split(flat: torch.Tensor) -> tuple[torch.Tensor, torch.Tensor]:
    """Two layers' rows, each row a neuron's weights and then its bias. Views, so that gradients reach `flat`."""
    return flat[:OUTPUT_AT].view(HIDDEN, INPUTS + 1), flat[OUTPUT_AT:].view(OUTPUTS, HIDDEN + 1)


def think(flat: torch.Tensor, senses: torch.Tensor) -> torch.Tensor:
    first, second = split(flat)
    hidden = torch.tanh(torch.nn.functional.linear(senses, first[:, :-1], first[:, -1]))
    return torch.tanh(torch.nn.functional.linear(hidden, second[:, :-1], second[:, -1]))


def mistake(flat: torch.Tensor, senses: torch.Tensor, taught: torch.Tensor) -> torch.Tensor:
    """Squared error, added up over the two outputs, averaged over the examples: technique.ts's."""
    return ((think(flat, senses) - taught) ** 2).sum(dim=1).mean()
