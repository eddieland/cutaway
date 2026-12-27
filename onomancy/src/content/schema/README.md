# src/content/schema

Zod schemas for everything in `../data`. There is one file per data file.
`stats.ts` holds the six stat ids and the two per-stat block shapes they all
share. `temper.ts` holds the four temper axes and their block. `index.ts`
composes the data files into `Content`.

Schemas are the contract between content authors and the sim. The sim infers
its types from these schemas. Nobody writes those types by hand.

Every object is a `strictObject`. An unknown key therefore fails validation,
rather than being dropped silently. Cross-file checks that zod cannot express
live in `../validate.ts`.
