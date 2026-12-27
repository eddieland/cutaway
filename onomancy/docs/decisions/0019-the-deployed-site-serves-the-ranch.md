# 0019. The deployed site serves the ranch

Status: accepted. Date: 2026-12-23. Amends ADR 0016.

## Context

ADR 0016 kept the ranch out of the deployed build. A person had to run the
repository to see it. The owner asked for a page that anyone with the site can
open.

## Decision

1. The deployed build has two pages: `index.html` and `ranch.html`.
2. The front page links to `/ranch.html`. The front page is otherwise the same,
   and it does not load three.
3. `pnpm build:ranch` still writes one self-contained file. It has its own Vite
   config.
4. Each page keeps its own save. A farm on one page does not appear on the
   other.

## Consequences

- A change to `src/ranch` or `src/stage` reaches players when it lands on
  `main`.
- A save that the ranch cannot read is now somebody's farm. The ranch keeps a
  copy of it and says so. A save migration is still missing.
- `lab.html` stays a development page and is not deployed.
