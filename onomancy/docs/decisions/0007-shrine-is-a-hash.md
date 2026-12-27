# 0007. The shrine is a hash, not a model

Status: accepted. Date: 2026-09-05.

## Context

Creatures originate by entering a keyword at a shrine. It is tempting to use a language model to turn keywords into creatures.

## Decision

The keyword deterministically hashes to a breed and starting characteristics. A pure hash, no network, no model.

## Consequences

Free, offline, replayable, and the same keyword yields the same creature forever. No LLM at runtime anywhere in the game.
