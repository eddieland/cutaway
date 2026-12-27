# 0005. The agent cannot see or feel the game

Status: accepted. Date: 2026-09-05.

## Context

Most of the development is done by an agent that has no way to play the game and no intuition for whether it feels good.

## Decision

Every judgment about balance must be reduced to a number in a committed JSON snapshot under `snapshots/`, produced deterministically by the harness, so a change shows up as a readable diff.

## Consequences

Snapshots are committed and never hand-edited. No tuning change lands without a regenerated snapshot. Feel is a human's job, recorded in `docs/design.md`.
