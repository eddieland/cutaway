# 0004. The balance harness is the real test suite

Status: accepted. Date: 2026-09-05.

## Context

Unit tests prove mechanics work. They cannot prove the economy is not broken, that the prestige ratchet actually ratchets, or that a greedy player is punished rather than rewarded.

## Decision

A Monte Carlo harness runs thousands of full lifecycles across scripted player policies and asserts on distributions, not point values. It runs in CI before there is a playable game.

## Consequences

Balance targets in AGENTS.md become harness assertions. Unit tests stay small and guard invariants. Harness runtime is a cost to manage with worker_threads.
