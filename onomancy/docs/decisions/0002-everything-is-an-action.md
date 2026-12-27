# 0002. Everything is an action

Status: accepted. Date: 2026-09-05.

## Context

The UI, scripted policies, and replay all need to drive the same game without three code paths.

## Decision

The whole game is `reduce(state, action) -> state`. UI dispatches actions, policies emit actions, the passage of time is an action. A replay is `(seed, Action[]) -> State` and must produce identical state.

## Consequences

One entry point to test. Action logs are the save format and the bug report. Every new mechanic is a new action type plus reducer branch, never a side channel.
