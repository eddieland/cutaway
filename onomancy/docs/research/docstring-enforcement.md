# Docstring structure and length: what can enforce it

Research note, 2026-09-06. Not a decision. If the recommendation here is
taken, it lands as an ADR first, per `docs/decisions/README.md`.

Every measurement and every violation count below came from running the tool
against this repo at `eslint` 10.1.0, not from its documentation.

## What is actually in the tree

432 doc comment blocks across 78 TypeScript files. 1,595 of 10,837 lines are
doc comment, or 14.7%.

| Block length | Count |
| --- | --- |
| 1 to 3 lines | 258 |
| 4 to 6 lines | 98 |
| 7 to 10 lines | 44 |
| 11 to 20 lines | 27 |
| 21 to 40 lines | 5 |

Median block: 1 line. Longest: 29. So the body of the codebase is fine and
the tail is the whole problem: 32 blocks are over 10 lines.

The tail has two distinct shapes, and they want different fixes.

**File headers.** `src/sim/hash.ts` (29 lines), `src/harness/sweep.ts` (26),
`src/sim/systems/training.ts` (26), `src/policies/cadence.ts` (25),
`src/sim/systems/battle.ts` (20). These are module overviews sitting above
the imports. Every one of these directories already has a `README.md` that
covers the same ground in a table.

**Function docs carrying rationale.** `succeed` in `src/sim/reduce.ts:70`
(25 lines), `climbKey` in `src/harness/generations.ts:92` (17),
`newborn` in `src/sim/state.ts:138` (14).

The clearest case is `succeed`. Its last paragraph reads:

> The purse resets to `money.initial`. It used to carry over, which sounds
> generous and played as a poverty trap [...] Money is now per creature, and
> the ratchet is coaches and offspring alone (ADR 0009).

ADR 0009 already says this, at lines 27 to 28 (Context), 63 (Decision), and
76 to 78 (Consequences). The docstring is a paraphrase of a document it also
cites. That is the duplication worth removing: two copies of one argument,
and only one of them is in a file the team treats as immutable once accepted.

## Tools evaluated

| Tool | Enforces | Hits here | Verdict |
| --- | --- | --- | --- |
| `eslint-plugin-jsdoc` 64.3.6 | 77 rules; structure, tags, description regex | see below | Partly useful, no real length cap |
| `eslint-plugin-tsdoc` 0.5.2 | TSDoc syntax conformance, one rule | 2 | Cheap, but off-target |
| `eslint-plugin-comment-length` 2.3.1 | Comment line *width*, with wrapping autofix | 0 | Solves a problem we do not have |
| `max-len` / `@stylistic/max-len` | Line width, separate cap for comments | n/a | Same; width, not volume |
| `@microsoft/api-extractor` | Doc structure on a published API surface | n/a | Built for libraries; overkill |
| TypeDoc | Extraction, not enforcement | n/a | The `@document` tag is worth knowing about |
| Local ESLint rule | Anything, including line count | 20 | Recommended |

### eslint-plugin-jsdoc

Works on ESLint 10. Seventy-seven rules, and **none of them caps the length
of a doc block.** The closest thing is `jsdoc/match-description` with a
length-bounding regex:

```js
'jsdoc/match-description': ['error', { matchDescription: '^[\\s\\S]{0,600}$' }]
```

That fires 6 times here, so it does work. Two problems, though. It counts
characters, not the lines a reviewer sees. And it only inspects blocks
attached to its configured `contexts` (functions by default) plus `@file`,
`@description`, `@summary` and `@classdesc` tags. This repo's file headers
are floating blocks above the imports with no `@file` tag, so the four
largest comments in the codebase are invisible to it.

`jsdoc/require-param` and `jsdoc/require-returns` produce 517 errors and are
the wrong fit: the types are in the signature, and the house style is prose
over tag lists. The `flat/recommended-typescript` preset drops the type
requirements but still demands param descriptions, so it is out too.

What is worth having, all currently at zero violations, so adopting them
locks in existing practice rather than creating work:

- `jsdoc/informative-docs`, catches a doc that only restates the name.
- `jsdoc/no-blank-block-descriptions`.
- `jsdoc/multiline-blocks` with `noMultilineBlocks` and
  `minimumLengthForMultiline`, which forces short docs onto one line.
- `jsdoc/require-jsdoc` with `publicOnly: true`, which finds 12 undocumented
  exports.

Cost: one dependency with a sizeable transitive tree (`comment-parser`,
`@es-joy/jsdoccomment`, `esquery`).

### eslint-plugin-tsdoc

One rule, `tsdoc/syntax`. Two hits, both the `->` in
`reduce(state, action) -> state`, which TSDoc wants escaped as `\>`. It
validates syntax and says nothing about structure or length. Adopt it only
if TSDoc conformance is wanted for a future TypeDoc or API Extractor
pipeline. It does not address the concern.

### eslint-plugin-comment-length and max-len

Both cap how wide a comment line may be. Zero violations at 110 characters,
prettier's `printWidth`, because the repo already wraps comments at about 78.
Neither has any notion of how much prose a block may contain. Note also that
core `max-len` has been deprecated since ESLint 8.53.0 and is slated for
removal in v11; the maintained copy is `@stylistic/max-len`.

### API Extractor and TypeDoc

API Extractor enforces doc structure on a package's published entry point and
emits a reviewable API report. This is a private single-package app whose only
real surface is `src/sim/index.ts`, and it is not published, so the machinery
does not pay for itself.

TypeDoc is the extraction half rather than the enforcement half. Its
`@document` tag attaches an external markdown file to a symbol, which is
literally "captured out of code" and is worth remembering if rendered docs
are ever wanted. Moving prose into an ADR does not require it.

## Recommendation

A local ESLint rule, defined inline in `eslint.config.js`. Flat config
supports inline plugins, so this needs no new package, no new script, and no
CI change: `pnpm lint` already runs it, which keeps AGENTS.md's "a new gate
goes in both sets or neither" satisfied by not adding a gate at all.

Prototyped and run against this tree:

```js
const maxDocLines = {
  meta: {
    type: 'suggestion',
    docs: { description: 'Caps the number of lines in a doc comment.' },
    schema: [
      {
        type: 'object',
        properties: {
          max: { type: 'integer', minimum: 1 },
          maxFileOverview: { type: 'integer', minimum: 1 },
        },
        additionalProperties: false,
      },
    ],
    messages: {
      tooLong:
        'Doc comment is {{actual}} lines; the cap is {{max}}. Move the rationale to an ADR in docs/decisions/ and cite it.',
    },
  },
  create(context) {
    const { max = 10, maxFileOverview = 20 } = context.options[0] ?? {};
    return {
      Program() {
        for (const comment of context.sourceCode.getAllComments()) {
          if (comment.type !== 'Block' || !comment.value.startsWith('*')) continue;
          const actual = comment.loc.end.line - comment.loc.start.line + 1;
          const cap = comment.loc.start.line === 1 ? maxFileOverview : max;
          if (actual > cap) {
            context.report({ loc: comment.loc, messageId: 'tooLong', data: { actual, max: cap } });
          }
        }
      },
    };
  },
};
```

Wired as `plugins: { local: { rules: { 'max-doc-lines': maxDocLines } } }` and
`'local/max-doc-lines': ['error', { max: 10, maxFileOverview: 20 }]`.

Unlike `match-description` it sees every doc block, attached or not, and it
counts the unit a reviewer counts.

Threshold sweep, file-header cap held at 20:

| `max` | Violations |
| --- | --- |
| 6 | 47 |
| 8 | 29 |
| 10 | 20 |
| 12 | 11 |
| 15 | 6 |

10 and 20 look right. Twenty sites is one sitting, and ten lines is about
"a paragraph plus a note on the signature", which is where a function doc
stops being a contract and starts being an essay.

Optionally add the four zero-violation `eslint-plugin-jsdoc` rules listed
above. That is the only part that costs a dependency, and the length cap is
the part that answers the concern; the two are independent.

## Where the prose should go instead

The repo already has all three destinations, so this is a routing rule, not
new infrastructure.

- Rationale, history, and rejected alternatives go to an ADR in
  `docs/decisions/`.
- Module and directory overviews go to the `README.md` that already exists in
  every `src` subdirectory.
- The docstring keeps the contract: what the function computes and which
  invariant it upholds, with an `(ADR 00NN)` citation. 42 sites across 26
  files already do this, so the convention exists and only needs enforcing.

## Known gap

Nothing checks that an `ADR 00NN` citation resolves to a real file in
`docs/decisions/`. Once docstrings lean harder on those citations, a stale one
costs more. Ten more lines in the same local rule, or a grep in `pnpm check`,
would close it. Worth a follow-up, not worth blocking on.
