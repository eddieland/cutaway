# Notes: state of the work

Read this first when picking the work up. The design is in `DESIGN.md`.

PROTOTYPE, DO NOT MERGE. A separate project that borrows the cutaway repository to keep its code safe. One branch
(`claude/bold-gauss-yk4erb`), one draft pull request, never merged. Nothing outside this folder changes.

## Status

- [ ] Phase 1: one monster you love to look at
- [ ] Phase 2: the raising loop
- [ ] Phase 3: bouts
- [ ] Phase 4: generations and progression
- [ ] Critic rounds (three at least)
- [ ] Single-file build, morning summary

## Decisions

- Working title "Saylings": creatures that climb out of a jar you said a word into. A word's sound shapes the body (soft
  sounds round, sharp sounds pointed); a word's meaning, when we know it, picks colors and parts.
- WebGL 2 through `WebGLRenderer`, not WebGPU: the build has to open anywhere, in any phone's browser.
- Its own `.oxlintrc.json`, lighter than cutaway's: this is another project. The repository's own CI still runs over the
  folder (format, lint, Markdown) and must stay green.

## Log
