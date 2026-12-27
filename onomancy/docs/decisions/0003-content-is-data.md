# 0003. Content is data, not code

Status: accepted. Date: 2026-09-05.

## Context

Balance tuning and content authoring should be diffs to data, reviewable without reading TypeScript, and loadable without a rebuild.

## Decision

Breeds, techniques, and tournaments live in JSON under `src/content/data`, validated by zod schemas in `src/content/schema`. Every balance constant lives in one `tuning.json`. A numeric literal in `src/sim` is a bug.

## Consequences

ESLint enforces no-magic-numbers in `src/sim`. Types are inferred from schemas. A balance change is a JSON diff plus a snapshot diff and needs no spec.
