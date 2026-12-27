# A client the agent cannot see: how to build the web client well

Research note, 2026-09-08. Not a decision. Anything here that is taken lands
as an ADR first, per `docs/decisions/README.md`, and the client itself lands
through OpenSpec.

## The question

ADR 0005 says the agent cannot see or feel the game, and answers it for
balance: every judgment becomes a number in a committed snapshot. The web
client is the first piece of work where that answer does not apply. A screen
is not a distribution. Nothing in the repo today can say whether a layout is
legible, whether a battle reads well at the pace it is drawn, or whether the
page looks like every other page an agent has produced.

Two constraints frame the answer. The client must be good rather than ugly,
because it is how a human will meet the game and how `docs/design.md` gets
written. And the sim and engine must stay maximally flexible: the client is a
portal into the system, not a second owner of it.

This note is about three things. What senses an agent can have for a UI, and
which of them can be gates. How taste enters a process where the builder has
none. And which architectural lines keep the client from backing the sim into
a corner.

## What an agent can sense about a UI

There are three, in decreasing order of reliability, and the tooling for all
three is mature in 2026.

### The accessibility tree

Playwright's aria snapshots render a page's accessibility tree as YAML: roles,
accessible names, headings, lists, buttons, values, in document order.
`expect(page).toMatchAriaSnapshot()` compares a page against a committed
template, supports partial matching and regular expressions, and updates
through the same `--update-snapshots` flow as any other snapshot. It has been
a first-class assertion since 2024 and has become the default way to assert on
page structure ([Playwright docs](https://playwright.dev/docs/aria-snapshots),
[guide](https://qaskills.sh/blog/playwright-aria-snapshots-accessibility-tree-guide)).

This is the sense that matters most here, for a reason particular to this
repo. The tree is text, it is deterministic, it diffs, and it is what an agent
reads when it drives a browser: Microsoft's own agent tooling runs on the
accessibility tree rather than on screenshots, and its CLI for coding agents
presents a page as a lightweight snapshot with element references precisely
because a full tree is too expensive to keep in context
([Playwright CLI](https://github.com/microsoft/playwright-cli),
[ecosystem overview](https://testdino.com/blog/playwright-ai-ecosystem)).
Google's Chrome DevTools MCP exposes the same snapshot beside screenshots,
console, network, and performance traces
([chrome-devtools-mcp](https://github.com/ChromeDevTools/chrome-devtools-mcp)).

So an accessibility tree that is *complete*, one from which the whole game
state and every available move can be read, is three things at once: the
screen-reader contract, the agent's eyes, and a snapshot the way
`snapshots/raising-loop.json` is a snapshot. A committed aria golden per
scene is the UI's equivalent of ADR 0005.

### Pixels

An agent that reads images can read a screenshot, and a screenshot diff is
the fastest way to tell it "this looks wrong". Playwright's
`toHaveScreenshot()` with animations disabled, the caret hidden, CSS-scaled
capture, and a small pixel-ratio tolerance is the standard recipe; the four
sources of flakiness are fonts, animations, dynamic content, and cursors or
scrollbars ([visual regression as a feedback loop](https://github.com/stevekinney/stevekinney.net/blob/main/courses/self-testing-ai-agents/visual-regression-as-a-feedback-loop.md)).
The same note recommends a single route that renders every component in every
state and snapshotting that one page, and recommends against cloud diff
services until the built-in screenshots stop being enough.

Two of those four flakiness sources are already solved here and the third is
cheap. The sim is deterministic, so a scene is `(seed, keyword, actions)` and
reproduces bit for bit; most teams have to mock their way to a stable screen,
and this repo gets one from the game itself. Fonts are stable inside one
pinned Chromium, and the remote environment already carries one
(`/opt/pw-browsers/chromium-1194`). Animations are a config line.

A screenshot golden is a regression gate, not a taste gate. It says the page
changed, never whether the change is good. The human reviews the diff image;
the agent reviews the fact of the diff.

### Rules

The third sense is a checklist that needs no eyes. Vercel's web interface
guidelines are about eighty terse MUST, SHOULD, and NEVER rules across
interactions, forms, state, animation, layout, content, performance, theming,
and design, written for an `AGENTS.md` and shipped as a review skill
([web-interface-guidelines](https://github.com/vercel-labs/web-interface-guidelines),
[agent-skills](https://github.com/vercel-labs/agent-skills/blob/main/skills/web-design-guidelines/SKILL.md)).
A sample: full keyboard support per the WAI-ARIA authoring practices; visible
focus rings; hit targets of at least 24 pixels; honour
`prefers-reduced-motion`; animate only `transform` and `opacity`; URL reflects
state; native semantics before ARIA; `color-scheme: dark` on the root in dark
themes. They are the mechanical half of good UI, the way the ESLint purity
rules are the mechanical half of the invariants.

Below them sits axe-core, which catches roughly half of WCAG issues
automatically and runs in Playwright through `@axe-core/playwright` or in
Storybook through its accessibility addon
([Storybook a11y](https://storybook.js.org/docs/writing-tests/accessibility-testing)),
and `eslint-plugin-jsx-a11y` for the static half.

None of the three senses is taste. That is the next section.

## Where taste comes from

Anthropic's own frontend-design skill states the method, and it is worth
repeating because it is the opposite of how an agent builds a UI by default
([frontend-design](https://github.com/anthropics/skills/blob/main/skills/frontend-design/SKILL.md)).
Decide the identity before writing code: a palette of four to six named
values, one or two typefaces with roles, a layout concept in a sentence, and
one place to spend boldness. Ground every choice in the subject's own world,
its materials, instruments, and terms of art. Then review the plan against
the brief and revise anything that reads as the default you would produce
for any similar page. Only then build, deriving every colour and type
decision from the plan.

The skill also names the defaults to avoid, and they are recognisable: warm
cream with a serif display and a terracotta accent; near-black with a lone
acid-green pop; Inter or Space Grotesk as the safe face; identical rounded
cards with soft shadows; numbered markers on content that is not a sequence;
fade-and-slide on every element; everything centred. An agent left alone
converges on these because they are the mode of its training. A brief is
what keeps it off them.

For this repo that suggests a specific division of labour, and it is the
same one ADR 0005 already draws. **The brief is human-owned.** It is a
paragraph and a token list, it belongs in `docs/design.md` or beside it, and
it is the one artifact the client proposal cannot write for itself. **The
tokens are data.** Tailwind v4 makes every design token a CSS variable
through `@theme`, so the palette, type scale, spacing, and radii live in one
CSS file the way balance lives in `tuning.json`
([Tailwind theme variables](https://tailwindcss.com/docs/theme)). The agent
never picks a colour inline; the human adjusts a token and looks. **The look
is judged from scenes.** A scene is a state the sim produced from a fixed
seed, keyword, and action log, rendered at a fixed viewport, and the set of
scenes is curated: the first month, a mid-life creature with a full kit, a
meet month with a battle to pace, the month a purse runs out, a death and a
succession. The human looks at the scenes; the agent regenerates them.

The subject has more vernacular than most. A farm with a purse and a clock, a
shrine that reads a word, a monthly ledger of regimen and meal, a calendar of
meets with fees and prizes, a ladder of five ranks, a kit of techniques
learned by drilling, a finite life measured in months, a roster of coaches
kept after death. Rank letters, stat names, technique classes, and the shape
of a year are the game's own terms and they should be the page's. An
interface for this game has no reason to look like a dashboard.

## A portal, not an owner

The user's framing is the right one. The client is a portal into the system,
and everything below is a way of making sure it stays one.

### The sim is the store

There is no client-side state library holding game state. The client holds a
session: the `State`, the `Action[]` that produced it, and the `Content` it
was produced under. `dispatch(action)` is `reduce` plus an append to the log.
Undo is a replay of a shorter log. Time travel, a bug report, and a save are
all the log, which is what ADR 0002 promised and what the `action-log-save`
change makes concrete. UI-only state, which panel is open, which month is
being reviewed, lives in a separate object that never touches the sim and is
never persisted as part of the save.

The client never carries an RNG of its own. Anything that looks random on
screen, an idle sway, a particle, is presentation, and nothing on screen may
feed back into an action.

### Three renderers, one portal

A portal layer between the client and the sim, pure and framework-free,
turns a `(state, content)` pair into the views a screen needs: the month at
a glance, the moves available and why the others are not, the calendar
ahead, the kit and what each drill would still teach, the roster and what it
adds per stat, the battle beats of a meet. It has no DOM and no React, it is
unit-tested with Vitest like the policies are, and it is the same portal for
three renderers.

The React renderer is the product. A text renderer is the agent's, and it is
also the CLI's interactive play mode and the surface an LLM playtester would
read. The test renderer is the aria golden. If a screen can only show
something the text renderer cannot, that is a question about whether the sim
narrated it, and it is the same question ADR 0011 asks of the battle log.

The text renderer keeps the React one honest in a second way. A view the
agent can read is a view the agent can verify, and a view it cannot read is
one it will get wrong.

### Queries belong to the sim, presentation to the portal

The line between them is the AGENTS.md rule that no game logic lives in
`src/web`, and it needs one refinement: a derived *game fact* is game logic
and belongs in the sim's public surface, and a derived *arrangement* of facts
is presentation and belongs in the portal. `coachBonus`, `isApplicable`,
`learnTechniques`, and `narrateTournament` are already exported through
`src/sim/index.ts` for exactly this reason. The client will find the surface
short in a few places, and each is a sim addition, never a client
reimplementation:

- **Why not, and not only whether.** `isApplicable` returns a boolean. A
  screen that greys out a meet has to say "wrong month", "rank too low", or
  "cannot pay", so the sim wants a reason as a closed enum beside the
  predicate. The reasons are the predicate's own clauses, so this is a
  refactor of `actions.ts` rather than new logic.
- **What a drill would still teach.** Which techniques a breed may learn,
  which drill teaches each, and how far the creature is from each threshold.
  The logic is in `systems/techniques.ts`; the query exposes it.
- **What the calendar holds.** The meets in the months ahead, with fee,
  prize, and rank, from `state.month` and the calendar.

Every query is a pure function of `(state, content)`, exported from
`index.ts`, tested, and never a field of `State`. That last clause is the
whole of ADR 0011 applied to the rest of the game.

### Content drives the client, never the reverse

The client renders whatever content says: however many breeds, drills,
foods, meets, and techniques. It holds no content id, no stance name, no
rank letter, and no stat name as a literal; those come from the schema and
the data, so the `breed-roster` scale-up needs no client change. One
component per content *kind*, never per item, and a test that renders the
client against a fixture with different counts than the shipped data.

### The renderer paces, and the pacing is client data

ADR 0011 gives the client a storyboard: `wind_up`, `impact`, `reaction`,
`fatigue`, in order, with unitless magnitudes. The client owns a pacing
table, a beat name to a duration and an easing, and it lives in the client
as data, never in `tuning.json` and never in the sim. Reduced motion is the
same storyboard with every duration set to zero, which is a strong test that
the client depends on the order of the beats and on nothing else.

### The sim gains no field and no action for the client's sake

No `selectedTab`, no `seen` flag, no animation state in `State`. And no
action that exists because a screen has a button: `set_stance` was rejected
in `actions.ts` for this reason, and the rule generalises. An action exists
because the game has a move.

### Keyword canonicalisation is the client's, and it is frozen

The shrine hashes the code points it is given, and the shrine change
deferred trimming, case folding, and Unicode normalisation to the client with
the note that any such rule would itself have to be frozen. The client is
where that decision lands, as an ADR before the first keyword is shared, and
the function lives in the portal, pure and tested, never in an input
handler.

## An LLM in the loop, and where it is allowed

AGENTS.md bans an LLM at runtime, and nothing here changes that. There are
two places an LLM is in the loop already, and one it could join.

The first is the builder, and everything above is about giving it senses. The
second is the reviewer: a skill that reads the client against a rule set is
a lint pass with judgment, and Vercel ships theirs as one.

The third is a playtester, and the research is worth summarising because it
says what such a tester is good for. Xiao and Yang found that LLM agents
under simple generic prompting play Wordle and Slay the Spire worse than the
average human and yet produce difficulty estimates that correlate strongly
and significantly with human-rated difficulty
([arXiv 2410.02829](https://arxiv.org/abs/2410.02829)). MeepleLM goes
further, simulating persona-specific subjective feedback on board game rules
and beating frontier models at critique quality in a user study, while
naming two limits: it reads rules as text and misses everything visual, and
five aggregated personas cannot stand in for any particular player
([arXiv 2601.07251](https://arxiv.org/abs/2601.07251)).

The reading for this repo is narrow and useful. An LLM playing through the
text renderer is a usability instrument: where it got stuck, what it could
not tell from the screen, which move it did not know it had. It is not a
feel instrument, and it is not a balance instrument; the harness has
policies for balance and they are deterministic. If it is built, it runs
outside the sim, its output is a report rather than an assertion, and it
waits until the text renderer exists to read.

## Tooling: what to take and what to leave

| Tool | Verdict | Why |
| --- | --- | --- |
| `@playwright/test`, aria snapshots | Take, as a gate | The agent's primary sense; deterministic; a committed golden per scene |
| `@playwright/test`, screenshots | Take, as a regression gate | Diffs the look; the human judges the diff; Chromium is already pinned in the environment |
| `@axe-core/playwright` | Take, as a gate | Runs on the same scenes; mechanical half of accessibility |
| `eslint-plugin-jsx-a11y` | Take | Static half; joins the existing lint gate |
| Vercel web interface guidelines | Take, as a review skill and a trimmed rule file | Mechanical half of good UI; drop the rules about forms and SSR this client has no use for |
| Tailwind v4 `@theme` | Take | Tokens as data, in one file, human-adjustable |
| A gallery route | Take | Every component in every state on one page, snapshotted once |
| A headless primitive library (React Aria Components or Base UI) | Take only where keyboard semantics are non-trivial | Dialogs, menus, tabs; most of this client is buttons, lists, and meters, and `<meter>` is native |
| Storybook | Leave for now | The gallery route does the job without a second build; revisit if the component count grows |
| Chromatic, Percy | Leave | Built-in screenshots are enough until they are not |
| A state library | Leave | The sim is the store |
| Playwright CLI, Chrome DevTools MCP | Use, not gate | For the agent's interactive sessions while iterating; the gates are the goldens |
| An LLM playtester | Later, reported not asserted | After the text renderer exists |

Two notes on the toolchain AGENTS.md already names. Vite, React, and
Tailwind were the plan and nothing here argues against them. React is the
frame and not the door: the portal is what a replacement would reuse.

## What this suggests for the OpenSpec sequence

The client is two changes, with a human step before them.

1. **The brief.** Human-written: a paragraph on how the game should feel to
   sit with, a palette of four to six named values, two typefaces with roles,
   a layout concept, and the one element that gets to be memorable. This is
   the first real content of `docs/design.md`, or a sibling of it, and no
   proposal for the client is honest without it.
2. **`client-portal`.** The session model with the action log as the save
   (folding in `action-log-save`); the sim queries above; the portal layer
   and its boundary rule; the text renderer; an interactive play mode in the
   CLI; the curated scenes; aria goldens on the text renderer. No browser,
   no React. Every requirement is a test over `(state, content)`.
3. **`web-client`.** The React renderer over the portal; tokens from the
   brief; the pacing table; the gallery route; Playwright with aria goldens,
   screenshot goldens, and axe on the scenes; the a11y lint rules; the
   keyword canonicalisation ADR. Done when every scene has its three goldens
   committed and the human has played a life through it.

The order matters for the reason the harness came before the game. The
portal and the text renderer are what let an agent build the screen it
cannot see, and building them first means the React change is thin, which
is the shape a portal should have.
