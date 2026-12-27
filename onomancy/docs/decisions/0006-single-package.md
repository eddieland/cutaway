# 0006. Single package, not a monorepo

Status: accepted. Date: 2026-09-05.

## Context

This is a solo project. Module boundaries between sim, content, policies, harness, cli, and web are real and must be enforced, but workspace packaging costs setup time and yields nothing for one author.

## Decision

One package, plain pnpm, no workspaces, no project references, no per-package tsconfigs. Boundaries are directories under `src/` enforced by dependency-cruiser. Path aliases (`@sim/*`, `@content/*`, `@policies/*`, `@harness/*`) name the boundaries.

## Consequences

If a wasm sim core or a standalone published sim is ever needed, the migration from folders to packages is mechanical. Until then, zero packaging overhead.
