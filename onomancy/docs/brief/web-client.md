# Web client brief: Waterline

Status: adopted. An agent drafted this brief from issue #24. The owner chose
the direction, named Waterline, from three rendered directions on 2026-12-19.
The owner then said that no human writes `docs/design.md`. The agent wrote
the Feel section of that file from section 16, and the section adopts this
brief. Task 7.1 of `openspec/changes/web-client/tasks.md` checks that the
Feel section and this brief agree.

This brief replaces the palette, the typefaces, and the layout of issue #24.
The owner saw that proposal rendered and called it bland. The lifespan chart
is the one part of issue #24 that remains. It is now the largest element of
the page. Issue #24 calls the lifespan chart the lifespan rule.

The brief decides every look and every word of the client. An agent that
builds a component takes each value from this file. Where this file is
silent, the agent stops and asks. The agent does not choose. A token that is
missing from this file stops the task, and the owner adds it.

Three pictures show the target. They are references and not goldens.

| Picture | Shows |
| --- | --- |
| `reference/month.png` | A farm in generation 7. The creature loses 3 months at the month's end. |
| `reference/death.png` | A dead creature, before the succession. |
| `reference/meet.png` | A first life in month 1, with the ring on the page. |

`reference/reference.css` is the CSS file of the mock that made the pictures.
It is plain CSS. The client uses Tailwind tokens. The agent translates the
file and does not copy it. Section 15 lists where the mock and the pictures
differ from this brief. In those places the brief is correct.

Terms. Each term has one meaning in this file.

| Term | Meaning |
| --- | --- |
| page | One screen of the client: the month page, the shrine page, or the gallery page. |
| page content | The centred region of a page, 1280px wide. |
| the line | The 52px band of the current month. No other thing is called a line. `line height` is the CSS term and is a different thing. |
| the field | The coloured region above the line. A data member is a property. |
| the lifespan chart, the chart | The SVG drawing of every life. |
| rule | A constraint of this brief. |
| keyword | The text that names a creature. A drill, a food, a meet, a technique, a breed, and an opponent have a name. |
| life | One creature of the farm, and one column of the chart. |
| generation | The number of a life, from 0. |
| tick | The drawing of one month in the chart. |
| legend | The four samples above the Lives table, with their words. |
| label | A short text that names a figure or a control. The type token is `label` in code type. The HTML element is the `label` element. |
| text row | One row of text that is not a table row. |
| move | One input of the player. The sim calls it an action. |
| exchange | One attempt of one fighter in a round, with the beats that follow it. |

## 1. The idea

**Every life is a column of months, and all columns hang on one line. The
line is the current month.**

Months lived stand above the line, in a flat blue field. Months not lived
hang below the line, on paper. A month lost to mistreatment is red. The line
is yellow. When a creature dies, the field becomes black and the line
becomes red.

The chart is the largest element of the page. The controls are smaller than
the chart. The sources of the look are printed charts: a tide table and a
growth chart. The colour is flat. The type is large. The composition is not
symmetric: the chart is at the left, and the keyword is at the right.

The game gives the reasons:

- Lifespan only decreases (invariant 2). The line only moves one way.
- The farm outlives the creature (ADR 0008). The row of columns is the farm.
- The keyword names the creature. The keyword is the largest text on the
  page.
- Mistreatment costs months. The red months show the months that
  mistreatment removed.

The page must still answer two questions fast. What can the player do this
month? What does the month's end cost? Both answers sit directly under the
line, in the first screen.

## 2. Colour

Five named values. The table gives the jobs of each. The CSS variable of a colour token is
`--color-{token}`.

| Token | Hex | Job |
| --- | --- | --- |
| `tide` | `#2231C4` | The field. Months lived. Meter fill on paper. Column headings and help text on paper. The ground of the book section. |
| `chalk` | `#F2F2EC` | The paper below the line. Text and ticks on `tide` and on `pitch`. |
| `pitch` | `#11122A` | All text on paper. Borders. The ground of the ring. The field of a dead creature. |
| `yolk` | `#FFCB1F` | The current month and the player's own side. The line, the month block, this month's meet row, the living row in Lives, each primary button, the squares of the `lead` text row, and the focus outline on `tide` and on `pitch`. In the ring: the title, the count of rounds won, the creature's bars, and the result of a round that the creature wins. |
| `burn` | `#FF4530` | Lost months and refusals. Lost ticks and the lost chip, the stroke of a tick that the month's end removes, cost cells, the fill of a meter with a cost, the cost block, and the border under a `Lost` cell. The line and the month block of a death, the strike through the keyword, and the ground of the word `Dead`. The border of a reason and the border under `rank not met`. |

Four derived values. Each is a fixed mix of two named values. They are not
new colours, and no other mix is allowed.

| Token | Hex | Mix | Job |
| --- | --- | --- | --- |
| `hair` | `#C5C5C5` | 20% `pitch` in `chalk` | Row borders and meter tracks on paper. |
| `weak` | `#8D8D95` | 45% `pitch` in `chalk` | Disabled controls only. Never text that a player must read. |
| `tide-deep` | `#1A237F` | 45% `pitch` in `tide` | Meter tracks on `tide`. Row borders on `pitch`. |
| `pitch-lift` | `#3E3F51` | 20% `chalk` in `pitch` | Meter tracks and bar tracks on `pitch`. |

Text pairs, as WCAG 2.1 contrast ratios. A script computed each ratio.

| Text | Ground | Ratio | Allowed |
| --- | --- | --- | --- |
| `pitch` | `chalk` | 16.34 | yes |
| `chalk` | `pitch` | 16.34 | yes |
| `pitch` | `yolk` | 12.08 | yes |
| `yolk` | `pitch` | 12.08 | yes |
| `chalk` | `tide` | 8.11 | yes |
| `tide` | `chalk` | 8.11 | yes |
| `yolk` | `tide` | 5.99 | yes |
| `pitch` | `burn` | 5.37 | yes |
| `burn` | `chalk` | 3.04 | no |
| `burn` | `tide` | 2.67 | no |
| `weak` | `chalk` | 2.93 | disabled controls only |

Rules:

- `burn` is a fill and never a text colour. Text on `burn` is `pitch`.
- A component uses `yolk` and `burn` only for the jobs in the table.
- Colour never carries a fact alone. A lost month is red and also has a
  different shape (section 6). A cost is a red cell and also a number.
- No gradient, no shadow, no background image, and no texture.
- No opacity below 1, with two exceptions. The lived ticks of past columns
  have opacity 0.8 (section 6). A beat that the ring has not yet revealed has
  opacity 0 (section 8). The classes are `opacity-80`, `opacity-0`, and
  `opacity-100`.
- Text has `pitch` colour on `chalk`, on `yolk`, and on `burn`. Text has
  `chalk` colour on `tide` and on `pitch`. A sentence of this brief that
  names another colour for a text overrides this rule.
- No dark mode in this change. The root sets `color-scheme: light` in
  `theme.css`.
- No named CSS colour (`white`, `black`) in any client file.

## 3. Type

Two typefaces. Both have the SIL Open Font License 1.1. Neither licence file
declares a Reserved Font Name.

| Typeface | Weights | Role |
| --- | --- | --- |
| Big Shoulders Display | 700, 900 | Display text. The keyword, the month numeral, the rank letter, section titles, figures on the line, labels inside the chart, opponent names. |
| Archivo | 400, 600, 700 | All other text. Body text, tables, labels, buttons, every figure in a column. |

Source: `@fontsource/big-shoulders-display` 5.3.1 and `@fontsource/archivo`
5.3.1. Copy five latin woff2 files into `src/web/fonts/`, and copy each
package's `LICENSE` beside them. Do not add the packages as dependencies.

| File | Bytes |
| --- | --- |
| `big-shoulders-display-latin-700-normal.woff2` | 14,424 |
| `big-shoulders-display-latin-900-normal.woff2` | 14,016 |
| `archivo-latin-400-normal.woff2` | 14,700 |
| `archivo-latin-600-normal.woff2` | 13,820 |
| `archivo-latin-700-normal.woff2` | 14,508 |

Each `@font-face` uses `font-display: block`. The browser suite waits for
`document.fonts.ready` before it takes a screenshot.

Fallback stacks: `'Big Shoulders Display', 'Archivo', ui-sans-serif,
sans-serif` and `'Archivo', ui-sans-serif, system-ui, sans-serif`. A keyword
can hold any Unicode character, so a fallback typeface can show. The scenes
use the keyword `reference`, so no golden shows a fallback typeface.

Figures:

- Archivo has tabular figures behind the `tnum` feature. `theme.css` sets
  `font-variant-numeric: tabular-nums` on `body`.
- Big Shoulders Display has no tabular figures. Its `1` is narrow. Use it for
  a figure that stands alone. Never use it for a column of figures. The mock
  sets the stat values in Big Shoulders Display. The client sets them in
  Archivo 700.

Glyphs: both latin files hold ASCII, `’`, `·`, `×`, `−`, `↑`, and `↓`. Neither
holds `→` or `✓`. A client string holds no character outside ASCII except
`’` (U+2019). A missing glyph shows in a system typeface, and the screenshot
golden then differs by platform. Task 7.3 holds a unit test of the five
files. It finds the `tnum` feature in the three Archivo files and these
glyphs in all five.

Apostrophes: every apostrophe in a client string is `’` (U+2019). This file
writes each one as the ASCII `'`. The pictures show the correct character.

The type scale. Sizes are in rem with a 16px root. Each row is one token in
`theme.css`. The CSS variable of the token `X` is `--text-X`, and the class
is `text-X`. The token holds its line height (`--text-X--line-height`) and
its weight (`--text-X--font-weight`). A token cannot hold a typeface. A
component adds the class `font-display` to each Big Shoulders token. Archivo
is the default typeface and needs no class.

| Token | Size / line height | Typeface, weight | Use |
| --- | --- | --- | --- |
| `name-1` | 12.5rem / 0.86 | Big Shoulders 900 | Keyword of 7 code points or fewer |
| `name-2` | 11.5rem / 0.86 | Big Shoulders 900 | Keyword of 8 or 9 code points. The `h1` of the shrine. |
| `name-3` | 8.5rem / 0.86 | Big Shoulders 900 | Keyword of 10 to 12 code points |
| `name-4` | 6.5rem / 0.86 | Big Shoulders 900 | Keyword of 13 to 16 code points |
| `name-5` | 4rem / 0.9 | Big Shoulders 900 | Keyword of 17 code points or more |
| `numeral-1` | 12.25rem / 0.9 | Big Shoulders 900 | The month numeral, 1 or 2 digits |
| `numeral-2` | 8.25rem / 0.9 | Big Shoulders 900 | The month numeral, 3 digits |
| `numeral-3` | 6rem / 0.9 | Big Shoulders 900 | The month numeral, 4 digits or more |
| `rank` | 11rem / 0.86 | Big Shoulders 900 | The rank letter |
| `poster` | 7.5rem / 0.84 | Big Shoulders 900 | The title of the ring. The count of rounds won. The `h1` of the gallery. |
| `slab` | 4.5rem / 0.9 | Big Shoulders 900 | Titles: Lives, Kit, Roster, The book, and Succession while the creature lives. The part titles of the gallery. |
| `round` | 3rem / 1 | Big Shoulders 900 | An opponent's name in the ring. The total of the cost block. |
| `title` | 2.125rem / 1 | Big Shoulders 900 | Titles: Regimen, Feed, The month's end, Calendar, and Succession after a death. The meet's name in the ring. Figures on the line. The text of an input. |
| `count` | 1.875rem / 1 | Big Shoulders 900 | The In figure of a calendar row |
| `mark` | 1.5rem / 1 | Big Shoulders 900 | The rank letter in a calendar row. The Gen cell of the Lives table. The generation text that the chart draws on the line. |
| `chart-top` | 0.9375rem / 1 | Big Shoulders 700 | The label above a column of the chart. Letter spacing 0.05em. |
| `lead` | 1.1875rem / 1.625rem | Archivo 600 | The text row under the keyword. A stat value, at weight 700. |
| `action` | 1.0625rem / 1.25rem | Archivo 700 | The text of a primary button |
| `body` | 0.9375rem / 1.375rem | Archivo 400 | Body text and table cells. Row headings use weight 700. |
| `small` | 0.8125rem / 1.125rem | Archivo 400 | Reasons, help text (600), button text (700), beat sentences, the cells of the Lives table |
| `label` | 0.6875rem / 0.875rem | Archivo 700 | Column headings, figure labels, stat row names, ladder letters, chips and turned keywords in the chart. Letter spacing 0.09em. |
| `chart-axis` | 0.625rem / 1 | Archivo 600 | The axis numbers of the chart |

A text for which this brief names no token uses `body`.

Picking a size:

- The client picks the `name-*` token from the count of code points in the
  keyword. The count is `[...keyword].length`. The empty keyword shows as `No
  keyword`, which counts as 10.
- The client picks the `numeral-*` token from the count of digits.
- Each pick is a choice between fixed class names. The lint bans the JSX
  `style` attribute, so the client computes no size.
- `name-1` to `name-4` do not wrap (`whitespace-nowrap`). The `h1` cuts the
  overflow at its left and right edges (`overflow-x-clip`). A keyword of
  wide letters can therefore lose its end. The Lives table shows every
  keyword whole.
- `name-5` wraps at any character (`wrap-anywhere`). It shows at most 3 rows
  of text (`line-clamp-3`).

Case. CSS changes the case. No client string holds a stat id, a technique
class, an intensity, or a rank.

| Text | Case |
| --- | --- |
| The keyword | As the session holds it. One exception: the turned keyword in the chart is uppercase. |
| A title in Big Shoulders Display | Uppercase |
| A `label` text | Uppercase. One exception follows. |
| A stat id as a column heading (Kit, Succession, a coach table) | `label`, capitalized, not uppercase |
| A stat id as a row name (the stats table) | `label`, uppercase |
| A technique class in a table cell and on a stance button | Capitalized |
| An intensity on a button | Capitalized |
| A stance inside a sentence | As stored |
| A rank | As stored. The schema holds uppercase letters. |
| A button, except the intensity and stance buttons | Uppercase |
| The result sentence of a round, and the word `Dead` in the field | Uppercase |
| The labels of the chart | Uppercase |
| Every other string of this brief | As this brief writes it. `The month itself` and the meter row names have no transform. |

The classes are `uppercase`, `capitalize`, and `normal-case`.

## 4. Space, borders, and shape

Sizes:

- The spacing unit is `--spacing: 0.25rem`.
- Gaps and padding use only these multiples: 1, 2, 3, 4, 6, 9, 10, 12, 14.
  They are 4, 8, 12, 16, 24, 36, 40, 48, and 56 pixels.
- A fixed size that this brief states in pixels uses the spacing utility for
  that size. The multiple is the size divided by 4. Tailwind 4.3.5 emits
  every step of 0.25 with no token. The table below lists each fixed size.
- Where this brief states no gap or padding, the agent reads the value from
  `reference.css`. The agent uses the nearest listed multiple. When two
  multiples are equally near, the agent uses the smaller.
- A table has the full width of its container and the automatic table
  layout. A column has the width of its content, except where this brief
  states a width. The agent reads no width from `reference.css`.
- In a row of the ring, the bar is 96px wide (`BAR_W`). The sentences start
  12px right of the bar.
- A width that this brief gives a `--container-*` token uses that token, as
  `w-{name}` or `max-w-{name}`.
- Components use no arbitrary value. No class holds square brackets.
- Columns are flex items with a width class. No component uses a grid
  template that needs an arbitrary value. `grid-cols-2` is allowed.

Fixed sizes:

| Pixels | Multiple | Use |
| --- | --- | --- |
| 8 | 2 | The square between the items of the `lead` text row |
| 10 | 2.5 | The height of a meter |
| 14 | 3.5 | The numeral's overflow below the month block |
| 22 | 5.5 | A ladder box |
| 26 | 6.5 | A row of the costs table |
| 27 | 6.75 | A row of the stats table |
| 30 | 7.5 | A row of the Lives table. The height of a stance button. |
| 34 | 8.5 | A row of other tables. The least height of a plain button. |
| 38 | 9.5 | A row of the regimen grid |
| 46 | 11.5 | A row of the calendar |
| 48 | 12 | The least height of a primary button |
| 52 | 13 | The line. The height of an input. |
| 62 | 15.5 | The width of a stance button |
| 80 | 20 | The width of an intensity button |
| 120 | 30 | The width of a meter cell |
| 208 | 52 | The height of the month block and of the rank group |
| 214 | 53.5 | The width of the month block |
| 244 | 61 | The offset of the stats table from the chart |
| 480 | 120 | The height of the field |
| 724 | 181 | The left padding of the line |

Widths. Each is a token in `theme.css`.

| Token | Value | Use |
| --- | --- | --- |
| `--container-page` | 80rem | The page content, 1280px |
| `--container-chart` | 30rem | The left column and the chart, 480px |
| `--container-regimen` | 23.75rem | The first sub-column under the line, 380px |
| `--container-stats` | 22rem | The stats table, 352px |
| `--container-rank` | 9.375rem | The rank group, 150px |
| `--container-title` | 27.5rem | The title column of a full-width section, 440px |
| `--container-shrine` | 22.5rem | The column of the shrine page and the most width of an input, 360px |

Offsets:

- The page content sits in the centre of a wider window. The ground outside
  the page content is `chalk`.
- The left column is 480px wide. It holds the chart and the Lives section.
- The keyword group starts 36px right of the chart, which is 516px from the
  left edge. It ends 40px from the right edge.
- The month block starts at the right edge of the chart, at 480px.
- The stats table starts 244px right of the chart, at 724px. The four
  figures of the line start at the same place.
- The rank group ends 40px from the right edge.
- A full-width section has a 40px margin at the left and at the right. Its
  title column is 440px wide. Its content starts 36px right of the title
  column, at 516px.
- The right column under the line has 36px of padding at its left and 40px
  at its right. It has 56px at its lower end.
- The Lives section has 40px of padding at its left and 16px at its right.
  It has 56px at its lower end.

Borders and shape:

- Every radius is 0. `theme.css` declares no radius token, so the page has
  no rounded corner.
- 1px `hair` between table rows (`border-b`).
- 2px `pitch` under column headings and around controls (`border-2`).
- 6px `pitch` above each full-width section and above the calendar
  (`border-t-6`).
- The other widths are `border-l-8`, `border-b-4`, `border-b-5`,
  `outline-3`, and `outline-offset-2`.

Tokens that are not colour or type. `theme.css` clears the Tailwind defaults
with `--*: initial`. The reset removes every default token. `theme.css` then
declares only the tokens of this brief. Each name below emits its class under
Tailwind 4.3.5 after the reset. A compile run checked each one.

| Token | Value | Class |
| --- | --- | --- |
| `--spacing` | 0.25rem | Every spacing utility |
| `--font-display` | The Big Shoulders stack of section 3 | `font-display` |
| `--font-text` | The Archivo stack of section 3 | `font-text` |
| `--default-font-family` | `var(--font-text)` | None. The root uses it. |
| `--font-weight-regular` | 400 | `font-regular` |
| `--font-weight-semibold` | 600 | `font-semibold` |
| `--font-weight-bold` | 700 | `font-bold` |
| `--font-weight-black` | 900 | `font-black` |
| `--tracking-label` | 0.09em | `tracking-label` |
| `--tracking-button` | 0.05em | `tracking-button` |
| `--ease-out` | `cubic-bezier(0, 0, 0.2, 1)` | `ease-out` |
| `--breakpoint-wide` | 80rem | The variants `wide:` and `max-wide:` |
| The seven `--container-*` tokens | See the table above | `w-*`, `max-w-*` |

The fade of the ring takes 120ms. It needs no token. The component uses the
classes `transition-opacity duration-120 ease-out`. Tailwind emits
`duration-120` from the bare number.

`label` holds its letter spacing as `--text-label--letter-spacing: 0.09em`.
`chart-top` holds `--text-chart-top--letter-spacing: 0.05em`.

`theme.css` imports Tailwind with `source(none)` and names `src/web` as the
one source.

## 5. The page, top to bottom

One page shows one month. There are no tabs, no modal, no drawer, and no
collapsed region. The page shows everything that the text renderer prints.

Landmarks: the page is one `header`, one `main`, and one `footer`. No content
is outside them. The `header` holds `ChartAbove`, the field, and the line,
in that order. The `main` holds
the left column, the right column, and the full-width sections. The `footer`
holds The book. Each section is a `section` element with no accessible name.

Headings: one `h1`, the keyword. These titles are `h2`: Regimen, The month's
end, Calendar, Lives, The ring, Kit, Roster, Succession, The book. These are
`h3`: Feed, Still to learn, and the opponent's name of each round.

A living creature, in DOM order:

1. **The field.** The second child of the `header`, after `ChartAbove`
   (section 6). The `header` has the class `relative`. `ChartAbove` covers
   the left 480px of the field and of the line. The field is on `tide` and
   is 480px high. It holds these elements, in this order.
   - The keyword group. It has 16px of padding at its top. It holds four
     elements with 8px between them, except that the two text rows touch.
     - The wordmark row, in `label`: `Onomancy` at the left, and `Seed
       {seed}. {n} moves written.` at the right.
     - The keyword, as the `h1`, in `name-*`.
     - A text row in `lead`: `{breedName}`, `Generation {generation}`, and
       `Alive`. An 8px `yolk` square separates the three. Each square is a
       `span` with `aria-hidden="true"`.
     - A text row in `small`: `Born with {born} months. Lived {lived}. Lost
       {lost}.`
   - The month block: a `yolk` block, 214px by 208px, that stands on the
     line. Its label `Month` sits 12px from its left and top edges. The farm
     month sits under the label in `numeral-*`. The numeral's box starts 8px
     from the left edge. It ends 14px below the lower edge of the block. The
     block cuts the overflow.
   - The stats table, 352px wide. Its lower edge is 12px above the line. It
     has one row for each stat. Its headings are `Stat`, `Value`, `Of {cap}`,
     and `Coaches add, per {scale}`. A 2px `chalk` border runs under the
     headings. A row is 27px high and has no border. The row name is the
     stat id in `label`. The value is in `lead` at weight 700, aligned right.
     The `Of {cap}` cell holds a meter and is 120px wide. The last cell is
     the coach bonus, aligned right.
   - The rank group, 150px wide and 208px high, aligned right. Its label
     `Rank` sits 12px from its top. The letter is in `rank`. The ladder sits
     12px above the line. The ladder is an `ol` with one box for each rank
     id, in schema order. A box is 22px square with a 1px `chalk` border and
     4px between boxes. Each box holds its rank id in `label`. The box of the
     current rank has a `chalk` ground and `tide` text.
2. **The line.** The last child of the `header`. It is a `dl` on `yolk`, 52px
   high. It has five `div` groups. Each group holds one `dt` and one `dd`.
   The groups are `Generation`, `Month of year`, `Age`, `Lifespan left`, and
   `Purse`. Each `dt` is in `label` and each `dd` is in `title`.
   - The `Generation` group has the class `sr-only`. The chart draws the same
     words on the line (section 6), and that drawing is outside the
     accessibility tree.
   - The other four groups start 724px from the left edge. They have 36px
     between them. A `dt` and its `dd` share a baseline, with 8px between
     them.
3. **The left column.** The first child of `main`, 480px wide. It holds
   `ChartBelow`, the lower SVG of the chart, in normal flow. **Lives**
   follows it: the title in `slab`, the legend of the chart, and the Lives
   table (section 6).
4. **The right column.** The second child of `main`. It holds two
   sub-columns side by side, and then the calendar. Each sub-column has a
   2px `pitch` border on its left edge, and the border starts at the line.
   The first sub-column is 380px wide. The gap between the two is 24px. The
   second sub-column takes the rest.
   - **Regimen.** In the first sub-column. The ledger text (section 9). The
     help text `One each month. Train, rest, or enter the meet.` in `tide`.
     The reasons, if any. Then the grid, which is a table. Its headings are
     `Drill` and `Intensity`. The `Intensity` heading spans one column for
     each intensity. The table has one row for each drill and one button for
     each intensity. The last row has the name `No drill` and one `Rest`
     button that spans the intensity columns.
   - **Feed.** Below Regimen in the first sub-column. One button for each
     food. The buttons share the width of the row and wrap.
   - **The month's end.** In the second sub-column. The costs table, the
     cost block, the `End the month` button, and the `Undo the last move`
     button. The two buttons take the full width.
   - **Calendar.** Under the sub-columns, 36px lower, under a 6px `pitch`
     border. The help text (section 9), in `tide`. Then one table row for
     each meet, soonest first. The headings are `In`, `Meet`, `Rank`,
     `Standing`, `Fee`, `Prize`, `Rounds`, and `Enter, lead with`. The In
     figure is in `count` and the rank is in `mark`. The meet's name has
     weight 700. The last cell holds one button for each stance. The row of
     this month's meet has a `yolk` ground and a 1px `pitch` border. The
     reason sits under the meet's name, in `small`.
5. **The ring.** Full width, on `pitch`. It is on the page only while the
   client shows a meet (section 8).
6. **Kit.** Full width. The title in the title column, the tables at the
   right.
   - The first table lists the known techniques. Its headings are
     `Technique`, `Class`, and `Known`.
   - The `h3` `Still to learn` follows, in `label`. It is always on the page.
   - The second table lists the prospects. Its headings are `Technique`,
     `Class`, `Drill`, and then one heading for each stat id. Each stat cell
     holds the shortfall.
   - The words of section 9 follow the table.
7. **Roster.** The same shape. The count sentence, then one table for each
   coach (section 9).
8. **Succession.** The same shape (section 7).
9. **The book.** The `footer`, on `tide`, with the same two columns. The
   title is in `slab`. The right side holds the `output` element of the
   notice (section 12). Then the text row `Seed {seed}. {n} moves written.`
   in `body`. Then three buttons: `Export the save`, `Import a save`, and
   `Go to the shrine`. Section 14 gives the file `input` of the import.

The costs table:

- The headings are `Meter`, `Value`, `Cap`, and `Costs`. The `Value` heading
  spans two columns: the figure and the meter. The meter cell is 120px wide.
- It has one row for each meter of the month view: `Fatigue`, `Stress`,
  `Fullness`, and `Weight`. Each row holds the value, a meter, the cap, and
  the cost. The row name has weight 600.
- The `Weight` row has an empty cost cell, because weight removes no month.
- A last row has the name `The month itself`. Its value cell and its cap
  cell are empty. Its cost cell holds `cost.natural`.
- A cost cell of a meter row whose cost is above 0 has a `burn` ground. Its
  figure has weight 700. The cost cell of `The month itself` never has a
  `burn` ground.
- The table shows the current value of each meter. The sim judges the cost
  after the passive step of the month's end (section 13). A meter can
  therefore show a value at its threshold and a cost of 0. The `Costs` cell
  is the authority. The client derives no cost from a meter value.

A dead creature differs in these ways:

- The field is `pitch`. The line and the month block are `burn`. The label of
  the month block is `Died in month`.
- The keyword has a `burn` strike through it (`line-through decoration-burn`).
  The thickness depends on the type token: `decoration-17` for `name-1`,
  `decoration-16` for `name-2`, `decoration-12` for `name-3`, `decoration-9`
  for `name-4`, and `decoration-5` for `name-5`.
- The word `Dead` replaces `Alive`. It is `pitch` text on a `burn` ground,
  with 8px of padding at its left and right.
- In the ladder, the box of the current rank has `pitch` text.
- Succession is absent from place 8. It is the first section of the right
  column, directly under the line. It takes the full width of the column. It
  has one 2px `pitch` border on its left edge. Its title uses `title`.
- The two sub-columns follow 40px below Succession, under a 6px `pitch`
  border. Every move is disabled, with the reason `The creature is dead.`
  `Undo the last move` stays enabled while the log is not empty.
- The cost block is absent.

Lists grow with content. A fifth drill adds a row. A fourth food wraps to a
second row of buttons. A fourth stance adds a button to each calendar row.
No component assumes a count.

## 6. The lifespan chart

The lifespan chart is two SVGs from one component file, `src/web/Chart.tsx`.
Both are 480px wide. Both take no pointer events (`pointer-events-none`).

- `ChartAbove` is in the `header`. It is 480 units wide and `FIELD + BAND`
  units high. It sits at the left and top edges of the `header`, over the
  field and the line (`absolute left-0 top-0`). It draws the months lived and
  the generation text on the line.
- `ChartBelow` is the first element of the left column of `main`. It is in
  normal flow, so the Lives section follows it. It has a `width` attribute
  of 480 and a `height` attribute. It draws the months left and the months
  lost. Its upper edge is the lower edge of the line.

Facts that the chart reads, each from a view (section 13): for each life
`born`, `lived`, `lost`, `left`, `generation`, `keyword`, and `alive`. For
the current creature also the cost of the month's end.

Geometry. All numbers are SVG user units. One unit is one pixel. They are
named constants in one client module, `src/web/chart.ts`. That module holds
every SVG constant of the client. The constants are drawing data in the same
sense as the pacing table.

| Constant | Value | Meaning |
| --- | --- | --- |
| `FIELD` | 480 | Height above the line |
| `BAND` | 52 | Height of the line |
| `CHART` | 480 | Width of the chart |
| `EDGE` | 40 | Left margin, which holds the axis |
| `SHOWN` | 12 | The chart draws the latest 12 lives. The Lives table lists every life. |
| `STEP` | `min(40, floor(380 / (past + 3)))` | Distance between the left edges of two past columns. `past` is the count of past lives that the chart draws. |
| `GAP` | 10 | Space between two columns |
| `TICK_MAX`, `TICK_MIN` | 5, 3 | Limits of the tick height. The tick height is `floor(450 / L)`. L is the largest `lived` of the drawn lives. The tick height is at least 3 and at most 5. When L is 0 it is 5. |
| `TICK_GAP` | 2 | Space between two ticks |
| `INSET_PAST` | 6 | Inset of a month tick in a past column |
| `INSET_SHARE`, `INSET_MAX` | 16, 28 | Inset of a month tick in the current column: `min(INSET_MAX, floor(width * INSET_SHARE / 100))` |
| `GEN_INSET` | 4 | Space between the left edge of the current column and the generation text |
| `CUT` | 12 | The most code points of a turned keyword |
| `LABEL_GAP` | 8 | Space between a column and a label |
| `LABEL_CHAR` | 10 | Room for one code point of a turned label |
| `CURRENT_ROOM` | 32 | Room under the current column for its text |
| `FOOT` | 16 | Empty room at the lower end of `ChartBelow` |
| `CHIP_W`, `CHIP_H` | 72, 20 | Size of a chip |
| `LEGEND_W`, `LEGEND_H` | 22, 4 | Size of a legend sample |
| `BAR_W`, `BAR_H` | 96, 8 | Size of a bar in the ring (section 8) |
| `TALLY_W`, `TALLY_H`, `TALLY_GAP`, `TALLY_MAX` | 6, 36, 4, 12 | A bar of the cost tally, the gap, and the most bars (section 12) |

`STEP` is 40 for up to 6 past lives. It is 38, 34, 31, 29, and 27 for 7, 8,
9, 10, and 11 past lives. The current column is then 174, 168, 161, 150, and
143 units wide. The widest generation text of two digits is 138 units wide,
so it fits each column.

The height of `ChartBelow`:

- The hang of a life is `(left + lost)` times the tick height.
- The room of a past life is `LABEL_GAP + LABEL_CHAR` times the count of
  code points in its label.
- The room of the current life is `CURRENT_ROOM`.
- The height is the largest `hang + room` of the drawn lives, plus `FOOT`.

Drawing:

- One column for each drawn life, oldest at the left. The first column
  starts at `EDGE`. A past column is `STEP - GAP` wide. The current column
  starts at `EDGE + past * STEP` and ends at 480. With no past life it
  starts at `EDGE`.
- A month is a tick: a rectangle one tick height high, less `TICK_GAP`.
- Count the ticks from 1, from the edge of the line. Tick n starts `n - 1`
  tick heights from that edge. It ends n tick heights from that edge, less
  `TICK_GAP`. The gap is at the far side of the tick.
- Lived ticks measure upward from the upper edge of the line. Left ticks
  and lost ticks measure downward from its lower edge.
- **Lived** months stack upward from the line. Fill `chalk`. The lived ticks
  of past columns have opacity 0.8 (section 2). Every label has opacity 1.
- **Left** months hang downward from the line. Each is a rectangle 1 unit
  high, with fill `pitch`, at the near edge of its tick.
- **Lost** months are the last `lost` ticks of the column, at its lower end.
  Fill `burn`, full width, one tick height high less `TICK_GAP`.
  Mistreatment removes months from the end of a life, so the red ticks sit
  at the end.
- **Months that the month's end removes.** Take the cost of the month's
  end, less the natural cost. That number is a count of months. The same
  count of left ticks, directly above the lost ticks, are `chalk` with a
  1-unit `burn` stroke. Each is as high as a lost tick and has the full
  width of the column. They show the loss before the player ends the month.
  Only the current column has them.
- Count the ticks from the line, upward and downward. Every
  `monthsPerYear`-th tick is a year tick. A year tick has the full width of
  its column. Each other lived tick and left tick has an inset at its left
  side only.
- The upper edge of the SVG cuts a column that is higher than the field. No
  life of the shipped content is that long.
- The axis sits in the left margin. It has a number at every `monthsPerYear`
  months, above and below the line, as far as the longest column. Each
  number is the count of months from the line: `monthsPerYear`, then twice
  that, and so on. The axis shows no 0. Each number is in `chart-axis` and
  ends 24 units from the left edge. A 1-unit stroke runs from 28 to 34
  units beside it. The stroke of a number sits that count of months, times
  the tick height, from the edge of the line. The fill is `chalk` above the
  line and `pitch` below it.
- Labels of the current column:
  - `{lived} lived of {born}` in `chart-top`, in `chalk`. It starts at the
    left edge of the column, `LABEL_GAP` above the highest lived tick.
  - `Generation {n}` in `mark`, in `pitch`, on the line. It starts
    `GEN_INSET` right of the left edge of the column.
  - A chip `{left} left` in the middle of the left ticks. It shows when
    `left` times the tick height is at least `CHIP_H + LABEL_GAP`. The chip
    is a `chalk` rectangle with a 2-unit `pitch` stroke. Its text is in
    `label`.
  - A chip `{lost} lost` in the middle of the lost ticks. It shows when
    `lost` times the tick height is at least `CHIP_H + LABEL_GAP`. Its fill
    is `burn`.
  - When `lost` is above 0 and the lost chip does not show, the text `{lost}
    lost` sits under the column in `label`. It starts at the left edge of
    the column, `LABEL_GAP` below the lowest tick. When `lost` is 0, the
    column has no lost label.
  - Each chip is `CHIP_W` by `CHIP_H` units. It is centred on the width of
    the column. The left ticks end `left` tick heights below the line. The
    lost ticks follow them directly.
- Labels of a past column:
  - The count of months lived, in `chart-top`, centred `LABEL_GAP` above the
    highest lived tick.
  - The generation number, in `mark`, centred on the column, on the line.
  - The turned label, in `label`, in `pitch`. It holds the keyword, cut to
    `CUT` code points. When the life lost a month, ` {lost} lost` follows.
    The `transform` attribute turns the label 90 degrees clockwise about its
    start point. The start point is at the centre of the column's width,
    `LABEL_GAP` below the lowest tick. An empty keyword shows as `No
    keyword`.
- The place of an SVG text. Each text has a `text-anchor` attribute and a
  `dominant-baseline` attribute.
  - A text that starts at a point has `text-anchor="start"`. A centred text
    has `text-anchor="middle"`. An axis number has `text-anchor="end"`.
  - A text on the line, a chip text, an axis number, and a turned label have
    `dominant-baseline="central"`. The y value is the middle of the line,
    the middle of the chip, the y value of the stroke, or the start point.
  - A label above a column has `dominant-baseline="text-after-edge"`. Its y
    value is `LABEL_GAP` above the highest lived tick.
  - The text `{lost} lost` under the column has
    `dominant-baseline="text-before-edge"`.
  - A column with no tick on one side measures its labels from the edge of
    the line.
- The SVG uses geometry attributes and the `transform` attribute. Colours
  come from token classes (`fill-chalk`, `fill-burn`, `stroke-burn`). Text
  sizes come from the type classes.

Accessibility:

- `ChartAbove` has `role="img"`. Its first child is a `title` element that
  holds the name: `The lifespan chart. One column for each life. Months lived
  stand above the line of the current month. Months not lived hang below
  it.` Every group inside it has `aria-hidden="true"`.
- `ChartBelow` has `aria-hidden="true"` and no role.
- Every other SVG of the client has `aria-hidden="true"` and no role. The
  same fact is text beside it. Those SVGs are the legend samples, the bars of
  the ring, and the cost tally.
- The ticks and the labels are outside the accessibility tree. The Lives
  table holds every number of the chart as text.
- If the lint reports `role="img"` on the SVG, a comment stands above the
  element. The comment holds `oxlint-disable-next-line`, the name of the
  lint rule, and the reason.

The Lives table has one row for each life. Its headings are `Gen`,
`Keyword`, `Breed`, `Born`, `Lived`, `Lost`, `Left`, and `State`. The `State`
cell reads `Alive` or `Dead`. A row is 30px high, in `small`. The Gen cell is
in `mark`. The keyword has weight 700. The row of the living creature has a
`yolk` ground and weight 700. A `Lost` cell above 0 has a 5px `burn` border
under it and weight 700.

The legend above the table has four entries. Each is a sample and words, in
`small` at weight 600. A sample is an SVG, `LEGEND_W` by `LEGEND_H` units.

| Words | Sample |
| --- | --- |
| `a month lived` | A `tide` rectangle, 22 by 4 |
| `a month left` | A `pitch` rectangle, 22 by 1, at mid height |
| `a month lost to mistreatment` | A `burn` rectangle, 22 by 4 |
| `a month that ending this month removes` | A `chalk` rectangle, 22 by 4, with a 1-unit `burn` stroke |

A first life at month 0 has an empty blue field on the left. That is correct.
The field fills as the farm ages.

## 7. Succession

The section is always on the page. While the creature lives, the player uses
the section to read a keyword before the creature dies.

- The status text. Alive: `A succession follows a death.` Dead: `{keyword} is
  dead. Choose the keyword of the successor, then a legacy.` It has weight
  600.
- The input, with the label `Successor keyword`. Its first value is the
  keyword of the current creature. The input shows the text that the player
  typed, unchanged. On every change the client canonicalises the text
  through the portal. It passes the canonical form to the succession view
  and to `successions`. The input stays empty for an empty keyword.
- The reading: `The shrine reads {keyword}: {breedName}, born with {lifespan}
  months. Shrine version {shrine}.` `{keyword}` is the canonical form, at
  weight 700.
- The table. Its first column heading is `Figure`, in a `span` with the
  class `sr-only`. One column follows for each stat. It has four rows: `The
  successor's base`, `Its affinity, per {scale}`, `As an offspring it starts
  with`, and `As a coach {dead keyword} adds, per {scale}`. `{dead keyword}`
  is the keyword of the current creature.
- The legacy buttons: `Seat {keyword} as a coach`, `Combine {keyword} into the
  offspring`, `Retire {keyword}. Keep nothing.` `{keyword}` is the keyword of
  the current creature. With a full roster, the first button becomes one
  button for each slot: `Replace the coach in slot {slot} with {keyword}`.
- While the creature lives, the buttons are disabled and the reason shows
  once, above them.

After a succession, the page shows the new creature. The new column starts at
the line with no month lived. The input holds the keyword of the new
creature.

## 8. The ring

The ring shows one meet. The client shows it in two cases.

- In play: the ring shows while `ledger.result` of the month view is not
  null. The client derives the meet from the session log and never from UI
  state. It finds the last action of type `enter_tournament` in
  `session.actions`, at index `i`. It renders `meetView(stateAt(session, i),
  action, content)`.
  `stateAt` is a portal function. The client keeps no copy of a session.
- In a scene: the scene carries an `entry`. While the session log equals the
  log of the scene, the ring renders the meet view of the scene's state and
  that entry. The client dispatches nothing. After the first move in the
  scene, the rule for play applies, and that rule alone.

The ring is never a preview in play. The player sees a meet only after the
entry.

The ring needs no rule to close it. An undo of the entry, the month's end, an
import, and `Go to the shrine` each change the session. The ring then follows
the new session. After a reload the ring shows again, because the log holds
the entry.

Layout, on `pitch`, with 48px of padding at the top:

- Left, in the title column:
  - The `h2` `The ring` in `poster`, in `yolk`.
  - The meet's name in `title`, uppercase.
  - The sentence `{keyword} leads with {stance}.` in `small`.
  - The count of rounds won in `poster`, in `yolk`. Beside it, `of {n} rounds
    won by {keyword}` in `body` at weight 600.
  - The button `Show the whole meet`.
- The count of rounds won is the count of rounds whose `winner` is the
  creature's side. `{n}` is the count of rounds in the meet view. Both are
  counts of the rounds that the ring shows.
- Right: one column for each round, two columns to a row (`grid-cols-2`).
  Each column has a 6px `chalk` border at its top. It holds the label `Round
  {round}` and the opponent's name as an `h3` in `round`. A meet with one
  round shows one column of half the width.
- Under each name, an `ol` with one row for each exchange. A `wind_up` beat
  starts an exchange. The `impact` and `reaction` beats that follow join the
  same row. A `fatigue` beat has its own row. Each row has a 1px `tide-deep`
  border under it. The sentences are in `small`.
- At the left of each row, a bar shows the magnitude of the impact. The bar
  is an SVG, `BAR_W` by `BAR_H` units. Its track is a `pitch-lift` rectangle
  1 unit high, at mid height, over the full width. Its fill is a rectangle
  `BAR_H` high. The fill is `yolk` for the creature and `chalk` for the
  opponent.
- The width of the fill is `BAR_W` times the magnitude, divided by `{scale}`,
  rounded to the nearest unit. A magnitude is a share in scale units, so the
  full width is `{scale}`. A row with no impact shows the track only.
- After the last row, the result: `{fighter} wins the round.` It is in
  `small` at weight 700, with letter spacing `tracking-button`. It is `pitch`
  on `yolk` when the creature wins. It is `chalk` with a 2px `chalk` border
  when the opponent wins.

Pacing:

- Every element of the ring is in the DOM from the first frame. Only opacity
  changes. The accessibility tree is therefore the same at every moment.
- The client reveals one beat at a time, in the order of the log. A beat
  that is not yet revealed has opacity 0. A revealed beat has opacity 1. No
  element slides, scales, or changes colour.
- The fill of a bar appears with its `impact` beat. The track is always
  visible. The titles, the labels, and the opponent names are always
  visible.
- Rounds reveal in order. Round 1 starts after the result of round 0.
- A cue starts at the sum of the waits before it. The fade runs inside the
  wait.
- The result of a round appears when the wait of its last beat ends. The
  first beat of the next round starts at the same moment.
- The count of rounds won, and the text beside it, appear with the result of
  the last round.
- The result of a round, the count of rounds won with its text, and the fill
  of a bar use the same 120ms fade as a beat.
- The reveal starts each time the ring appears on the page.
- `Show the whole meet` reveals every beat at once. It stays on the page and
  stays enabled. It does nothing when every beat shows. It keeps the focus.
- With reduced motion, every beat is visible from the first frame.
- The pacing table gives the wait after each beat. The fade takes 120ms
  (`duration-120`) with `ease-out`.

| Beat | Wait (ms) | Easing |
| --- | --- | --- |
| `fatigue` | 480 | ease-out |
| `wind_up` | 320 | ease-out |
| `impact` | 200 | ease-out |
| `reaction` | 280 | ease-out |

These four waits are provisional. Nobody has watched a meet at this pace.
Task 11.1 lets the owner change them.

## 9. Words

The client holds the words that this brief gives in code type, and no
others. Sections 5 to 8, 12, and 14 give words in their place. This section
gives the rest. `src/web/words.ts` holds every word. A word in `{braces}`
arrives at run time. The page says `meet`, never `tournament`. It says
`purse`, never `money`. It says `creature`, never a word for a kind of
animal. It never says `gym`.

The ledger text joins three parts: the regimen, the feed, and the meet
result.

| Fact | Words |
| --- | --- |
| regimen `none` | `No regimen chosen yet.` |
| regimen `train` | `Trained.` |
| regimen `rest` | `Rested.` |
| regimen `compete` | `Competed.` |
| fed, true | `Fed.` |
| fed, false | `Not fed.` |
| result, null | `No meet entered.` |
| result, present | `{meet name}, led with {stance}: won {roundsWon} rounds.` then `Won the meet.` or `Lost the meet.` |

Reasons. The map has one entry for each `InapplicableReason`. A new reason
fails the type check until it has words.

| Reason | Words |
| --- | --- |
| `dead` | `The creature is dead.` |
| `alive` | `The creature is alive.` |
| `regimen_spent` | `The creature already used this month's regimen.` |
| `already_fed` | `The creature ate this month.` |
| `unknown_drill` | `No such drill.` |
| `unknown_food` | `No such food.` |
| `unknown_tournament` | `No such meet.` |
| `wrong_month` | `Not this month.` |
| `rank_too_low` | `The rank is too low.` |
| `cannot_pay` | `The purse cannot pay the fee.` |
| `roster_full` | `The roster is full.` |
| `bad_replace` | `That roster slot is not valid.` |
| `no_breeds` | `The shrine holds no breed.` |

Button names. The part in brackets belongs to the accessible name. The page
does not display it. It sits in a `span` with the `sr-only` utility. The
client uses no `aria-label`.

| Move | Name |
| --- | --- |
| train | `[Train {drill name}, ]{intensity}` |
| rest | `Rest` |
| feed | `[Feed ]{food name}` |
| enter | `[Enter {meet name}, lead with ]{stance}` |
| end the month | `End the month` |
| succeed | See section 7. |

Names. A move holds ids only.

- A meet's name comes from the calendar view row with the same tournament
  id. The ledger result and the meet view hold the name already.
- A drill's name, a food's name, and the technique's name of a beat come from
  `session.content`, by id.
- When the content holds no such id, the page shows the id, as the views do.
- `{scale}` is `session.content.tuning.scale`. `monthsPerYear` is
  `session.content.tuning.calendar.monthsPerYear`.
- An intensity, a stance, a class, a stat id, and a rank show as the schema
  stores them. CSS changes the case (section 3).

The empty keyword. Wherever the page shows a keyword and the keyword is
empty, it shows `No keyword`. That covers the `h1`, every sentence, every
button name, the Lives table, and the chart. An input stays empty.

Table headings and row names:

| Place | Words |
| --- | --- |
| Stats table, headings | `Stat`, `Value`, `Of {cap}`, `Coaches add, per {scale}` |
| Costs table, headings | `Meter`, `Value`, `Cap`, `Costs` |
| Costs table, row names | `Fatigue`, `Stress`, `Fullness`, `Weight`, `The month itself` |
| Regimen grid, headings | `Drill`, `Intensity` |
| Regimen grid, last row name | `No drill` |
| Calendar, headings | `In`, `Meet`, `Rank`, `Standing`, `Fee`, `Prize`, `Rounds`, `Enter, lead with` |
| Lives table, headings | `Gen`, `Keyword`, `Breed`, `Born`, `Lived`, `Lost`, `Left`, `State` |
| Kit, known table, headings | `Technique`, `Class`, `Known` |
| Kit, prospects table, headings | `Technique`, `Class`, `Drill`, then each stat id |
| Succession table and coach table, first heading | `Figure`, in a `span` with the class `sr-only` |

`words.ts` holds the four meter row names under the property names of the
month view: `fatigue`, `stress`, `fullness`, and `weight`.

Other words:

| Place | Words |
| --- | --- |
| Section titles | `Regimen`, `Feed`, `The month's end`, `Calendar`, `Lives`, `The ring`, `Kit`, `Roster`, `Succession`, `The book` |
| The field, labels | `Onomancy`, `Month`, `Died in month`, `Rank`, `Alive`, `Dead` |
| The line, labels | `Generation`, `Month of year`, `Age`, `Lifespan left`, `Purse` |
| Regimen, help text | `One each month. Train, rest, or enter the meet.` |
| Calendar, help text | `The meet in 0 months is this month's meet. An entry uses this month's regimen.` |
| Calendar, `ranked` true / false | `rank met` / `rank not met` (the second has weight 700 and a 4px `burn` border under it) |
| Cost block | `Ending the month costs {n} months of lifespan.` |
| Kit, `innate` true / false | `innate` / `learned` |
| Kit, heading of the prospects | `Still to learn` |
| Kit, note under the prospects table | `Each figure is the count of stat points that the technique still needs.` |
| Kit, a prospect with every shortfall 0 | `The next {drill name} teaches it.` |
| Kit, no prospect | `Nothing left to learn.` |
| Roster, count | `{free} of {slots} slots free.` |
| Roster, no coach | `The roster holds no coach.` |
| Roster, a coach | The table caption `Slot {slot}, {breedName}`, a row `Stats`, and a row `Adds, per {scale}` |
| Undo | `Undo the last move`. With an empty log it is disabled, with the reason `Nothing to undo.` |
| The book | `Seed {seed}. {n} moves written.`, `Export the save`, `Import a save`, `Go to the shrine` |
| Import refused | `That file is not a save.` then the portal's error text, unchanged |
| Moves skipped on load | `{n} saved moves no longer apply.` |
| Unknown scene id | `No scene has that id.` |
| The empty keyword | `No keyword` |

Kit details:

- The note under the prospects table is in `tide`, in `small`. It shows when
  the table has a row.
- `The next {drill name} teaches it.` sits under the technique's name, in
  the same cell, in `small`. A reason sits under a meet's name in the same
  way. The zero cells of that row stay.
- With no prospect, `Nothing left to learn.` replaces the table and the
  note. The heading `Still to learn` stays.
- A technique's name and a row heading have weight 700.

Roster details. A coach table has the caption, the `Figure` heading, and one
column for each stat. The caption is in `body` at weight 700, aligned left.

A count of 1. These strings have a second fixed form in `words.ts`. No other
string changes with a count.

| With a count above 1, or 0 | With a count of 1 |
| --- | --- |
| `won {roundsWon} rounds.` | `won 1 round.` |
| `of {n} rounds won by {keyword}` | `of 1 round won by {keyword}` |
| `{n} moves written.` | `1 move written.` |
| `Born with {born} months.` | `Born with 1 month.` |
| `born with {lifespan} months.` | `born with 1 month.` |
| `{free} of {slots} slots free.` | `{free} of 1 slot free.` |
| `{n} saved moves no longer apply.` | `1 saved move no longer applies.` |
| `Ending the month costs {n} months of lifespan.` | `Ending the month costs 1 month of lifespan.` |

Beats in the ring. `{fighter}` is the keyword for `self` and the opponent's
name for `opponent`.

| Beat | Words |
| --- | --- |
| `fatigue` | `{fighter} arrives tired, {magnitude}.` |
| `wind_up` | `{fighter} readies {technique name}.` |
| `impact`, `clean` | `It lands clean, {magnitude}.` |
| `impact`, `glancing` | `It glances, {magnitude}.` |
| `impact`, `blocked` | `The defender blocks it, {magnitude}.` |
| `impact`, `evaded` | `It misses, {magnitude}.` |
| `reaction`, `staggered` | `{fighter} staggers, {magnitude}.` |
| `reaction`, `held` | `{fighter} holds, {magnitude}.` |
| `reaction`, `countered` | `{fighter} counters, {magnitude}.` |

The gallery. Its `h1` is `Gallery`. Its part titles, in order, are `Tokens`,
`Type`, `Buttons`, `Meters`, `Reasons`, `The lifespan chart`, `Lives`,
`Fields`, `Calendar`, `Roster`, `Succession`, `The ring`, and `Notices`. Each
state has a caption in `label`.

| Part | Captions |
| --- | --- |
| Tokens | The token name of each colour |
| Type | The token name, set in that token |
| Buttons | `Plain`, `Primary`, `Stance`, `On tide`, `On pitch`, `Disabled`, `Disabled in the yolk row` |
| Meters | `On paper`, `On paper, with a cost`, `On tide`, `On a dead field` |
| Reasons | The reason id |
| The lifespan chart | `1 life`, `2 lives`, `13 lives` |
| Lives | `13 lives` |
| Fields | The `title` of each scene |
| Calendar | The `title` of the scene `meet-month`, then of the scene `purse-empty` |
| Roster | `A full roster` |
| Succession | `A succession with a full roster` |
| The ring | `A lost round` |
| Notices | `A refused import`, `Skipped moves`, `An unknown scene` |

The sample text of a button in the gallery is its caption.

Gallery fixtures. The gallery draws scenes and fixtures. A fixture is a view
object that `Gallery.tsx` builds. No fixture is a `State`, a session, or a
move. A gallery button dispatches nothing. A fixture takes each stat id from
the schema constants. It takes each breed from the shipped content, by
index. It takes each word from `words.ts`.

| Caption | Fixture |
| --- | --- |
| `1 life` | The lineage view and the cost of the scene `first-month` |
| `2 lives` | The lineage view and the cost of the scene `succession` |
| `13 lives`, in both parts | 13 lives, with the generations 0 to 12. Each has the keyword of the scene `first-month` and the first breed of the content. Life g, for g from 0 to 11, is dead. It has born `36 + 3g`, lived `36 + 2g`, lost `g`, and left 0. Life 12 is alive. It has born 60, lived 12, lost 3, and left 45. The cost is natural 1, fatigue 2, stress 0, and fullness 0. |
| The four meter captions | A meter with the value 40 and the cap 100. Its row heading is its caption. |
| `A full roster` | A roster view with `slots` from the tuning and `free` 0. It has one coach for each slot. Each coach has the first breed of the content, every stat 100, and every contribution 100. |
| `A succession with a full roster` | The succession view of the scene `death`. The legacy buttons are one `Replace` button for each slot of the tuning, then the combine button and the retire button. |
| `A lost round` | The meet view of the scene `meet-month`, with its first battle only. The `winner` of that battle is the opponent's side. |
| `A refused import` | `That file is not a save.` |
| `Skipped moves` | `2 saved moves no longer apply.` |
| `An unknown scene` | `No scene has that id.` |

## 10. Numbers

- Every number shows as the plain integer that the view holds. No grouping,
  no percent, no rounding, and no unit sign.
- A value in scale units keeps its integer. Its column heading says `per
  {scale}`, and `{scale}` comes from the tuning.
- The month of the year shows as its index, from 0. Content has no month
  names, and the client invents none.
- A roster slot shows as its index, from 0. A round shows as its index, from
  0.
- The purse has no currency sign.
- Figures in a column align right.

The client shows the plain integer because the completeness test searches the
page for each leaf of each view. A formatted number does not match.

## 11. How a leaf appears

The completeness test (task 10.3) walks every leaf of every view. This table
says what the test accepts for each kind of leaf. The client exports the
words as data from `src/web/words.ts`, and the test imports them from there.
The test compares text without regard to case, because CSS changes the case.

| Leaf | On the page |
| --- | --- |
| A number | The integer, as text |
| A name (`breedName`, `name`, `drillName`, `opponentName`) | The name, as text |
| The keyword | The keyword, as text. The empty keyword shows as `No keyword`. |
| An id with a name beside it (`breed`, `tournament`, `technique`, `drill`, `opponent`) | Not shown. The page shows the name and not the id. |
| A technique id in a beat | The technique's name, from content |
| A stat id, a class, a stance, a rank | The value, as text |
| `alive` | `Alive` or `Dead` |
| `fed`, `innate`, `ranked`, `won` | The words of section 9 |
| `regimen` | The words of section 9 |
| `result`, when null | `No meet entered.` |
| `side`, `winner` | The keyword, or the opponent's name |
| `beat`, `outcome` | The sentence of section 9 |
| A meter | The value as text in the same row. The cap as text in the same row or in the column heading. |

## 12. Controls and states

Buttons. Every button has uppercase text with letter spacing 0.05em
(`tracking-button`). The case table of section 3 lists the exceptions.

| Kind | Look |
| --- | --- |
| Plain | `chalk` ground, 2px `pitch` border, `pitch` text in `small` at weight 700, at least 34px high |
| Primary (`End the month`, `Start a farm`, the legacy buttons after a death) | `yolk` ground, 2px `pitch` border, `pitch` text in `action`, at least 48px high |
| Stance (an enabled stance button) | `pitch` ground, 2px `pitch` border, `chalk` text |
| On `tide` or `pitch` | Transparent ground, 2px `chalk` border, `chalk` text |
| Plain and Primary, hover | `pitch` ground, `chalk` text |
| Stance, hover | `chalk` ground, `pitch` text |
| On `tide` or `pitch`, hover | `chalk` ground, `pitch` text |
| Pressed | The same as hover |
| Disabled | Transparent ground, 1px dashed `weak` border, `weak` text |
| Disabled, in the `yolk` row | Transparent ground, 1px dashed `pitch` border, `pitch` text at weight 400 |

- A hover change is instant. A disabled button has no hover look.
- An intensity button is 80px wide. A stance button is 62px wide and at
  least 30px high. The `Rest` button takes the full width of its cell.
- A refused move is a native `disabled` button. Its reason is visible text.
  The button refers to the reason with `aria-describedby`.
- Each id comes from the React `useId` hook, so no two elements share an id.
- A group shows each distinct reason of its buttons once, in order. The
  groups are: the regimen grid with Rest, the foods, End the month, Undo,
  each calendar row, and the legacy buttons.
- A reason under the line is `pitch` text in `small`, with an 8px `burn`
  border at its left. A reason in a calendar row is plain `pitch` text in
  `small` under the meet's name. A reason with a `burn` border sits above its
  group.
- Focus: a 3px outline with a 2px offset, on `:focus-visible`. The outline is
  `pitch` on `chalk` and on `yolk`. It is `yolk` on `tide` and on `pitch`. A
  title that takes focus shows the same outline.
- No transition on any control. The ring's fade is the only transition in the
  client.

Focus after a move:

- When two rules of this list apply to one move, the later rule applies.
- The focus stays on the control that the player activated, when that control
  is still enabled.
- When that control is now disabled, the focus moves to `End the month`.
- After a death, the focus moves to the Succession title.
- After a succession, the focus moves to the `h1`.
- After an entry, the focus moves to the title of the ring.
- After `Start a farm`, the Continue button, or an import, the focus moves to
  the `h1`.
- After `Go to the shrine`, the focus moves to the `h1` of the shrine.
- `Show the whole meet` keeps the focus.
- A title that takes focus has `tabindex="-1"`. The client uses no
  `autoFocus`.

Meters:

- A native `meter`, 10px high, with no radius. It holds `min` 0, `max` the
  cap, and `value`.
- Each `meter` has `aria-labelledby` with the id of the row heading of its
  row. The row heading is a `th` with `scope="row"`.
- On paper the track is `hair` and the fill is `tide`. A meter whose cost is
  above 0 has a `burn` fill.
- On `tide` the track is `tide-deep` and the fill is `chalk`. On a dead field
  the track is `pitch-lift` and the fill is `chalk`.
- `theme.css` styles the `meter` element and its parts, because a utility
  class cannot select them. It defines four classes, one for each look:
  `meter-paper`, `meter-cost`, `meter-tide`, and `meter-dead`. `meter-cost`
  is the look on paper with a cost above 0. Each `meter` holds exactly one
  of the four.
- The value is always text in the same row. The cap is text in the same row
  or in the column heading.

The cost block:

- A box with a 2px `pitch` border. It holds the total in `round`, the tally,
  and the sentence of section 9 in `small` at weight 700.
- The total is the sum of the four properties of `cost`.
- The tally is an SVG with one bar for each month of the total. A bar is
  `TALLY_W` by `TALLY_H` units, with `TALLY_GAP` between bars. The first
  `cost.natural` bars are `pitch`. Each further bar is `chalk`. The tally
  draws at most `TALLY_MAX` bars.
- When the total is above `cost.natural`, the ground of the box is `burn`.

The input: `chalk` ground, 2px `pitch` border, 52px high, at most 360px wide,
with 12px of padding at its left and right. Its text is in `title`, in
`pitch`. Its label is a `label` element above it, in the `label` token. It
has no placeholder.

Notices:

- A notice reports a refused import, skipped moves, or an unknown scene.
- A notice is the text of one `output` element. Its native role is `status`.
- The `output` element is always in the DOM. It is empty when no notice
  exists. It holds at most one notice, and a later notice replaces an
  earlier one.
- It sits at the top of the right side of the book section. On the shrine
  page it sits at the top of the column.
- A notice stays until the next move or until the page changes.

## 13. Facts the client needs and the views do not hold

The portal half exists, and it lacks three facts. Each is a sim query plus a
view property, by the rule of ADR 0014. None adds a property to `State`. None
changes a snapshot. The agent adds them before the scaffold task.

1. **The account of a life.** `lifespanAccount(state)` in `src/sim/state.ts`
   returns `{ born, lived, lost, left }`. `born` is the origin's
   `lifespanMonths`. `lived` is the creature's age. `left` is its lifespan.
   `lost` is `born - lived - left`, whatever the tuning holds. `lost` equals
   the months that mistreatment removed only while
   `aging.naturalDecayPerMonth` is 1. The shipped tuning holds 1. The month
   view gains `born` and `lost`.
2. **The lives of a farm.** `generations(start, actions, content)` in
   `src/sim/replay.ts` folds the log once. It returns the state in which each
   creature ended, oldest first, and the current state last. The portal gains
   `lineageView(session)` and `renderLineage(session)`. Each life holds
   `generation`, `keyword`, `breed`, `breedName`, `born`, `lived`, `lost`,
   `left`, and `alive`.
3. **The cost of the month's end.** `advanceCost(state, content)` in
   `src/sim/systems/aging.ts` returns `{ natural, fatigue, stress, fullness }`.
   It judges the meters as they stand after `applyPassiveStep`, as the month
   boundary does. `applyAging` clamps the lifespan at 0. So `advanceCost`
   charges the four terms in the order natural, fatigue, stress, fullness.
   Each term takes the smaller of its decay and the lifespan that the earlier
   terms left. The sum equals the lifespan that `advance_month` removes from
   that state. The month view gains `cost` with those four properties. For a
   dead creature each property is 0.

The costs table shows the current meter values. The cost comes from the
values after the passive step (section 5). The tally and the cost sentence
count months. They assume nothing about the size of `cost.natural`.

The six text goldens and the play transcript change when the month view
gains properties. Each scene gains a lineage golden.

The ring needs no new portal function. `stateAt(session, count)` in
`src/portal/session.ts` gives the state before the action at index `count`.

## 14. Other pages and rules of the store

The document title is `Onomancy` on every page. `index.html` holds one root
`div` and the module script, and no other content.

**The shrine.** The client opens here when it holds no session.

- The page is one `header` and one `main`.
- The `header` holds the field and the line. The field is `tide`, full
  width, 480px high, with no chart. The `h1` is `Onomancy`, in `name-2`. It
  sits 40px from the left edge and 16px from the top.
- The line is an empty `div` on `yolk`, 52px high, with `aria-hidden="true"`.
- The content of `main` starts 40px from the left edge and 24px under the
  line. It is one column, 360px wide, with 12px between its elements.
- The elements, in order: the `output` element of the notice. The sentence
  `Enter a keyword. One keyword always names one creature.` The label
  `Keyword`. The input. The primary button `Start a farm`.
- The input and `Start a farm` are in one `form`. The Enter key in the input
  starts the farm.
- When storage holds a save, a plain button follows: `Continue {keyword},
  month {month}`. An empty keyword shows there as `No keyword`.
- An empty keyword is allowed. The page says nothing about it.
- The input shows the text that the player typed. `Start a farm` passes the
  canonical form to the session.

**The address.**

- After a farm starts, the address holds `seed` and `keyword`.
- An address that names a farm starts that farm, unless the stored save has
  the same seed and keyword. The stored save then opens.
- An address with no parameter opens the stored save. With no stored save it
  opens the shrine. The plain page has these two rules, and the client keeps
  them.
- `?scene={id}` loads a scene. `?gallery` shows the gallery.
- `gallery` overrides every other parameter. `scene` overrides `seed` and
  `keyword`.
- An address names a farm only when it holds a `seed` and a `keyword`. The
  seed must be a safe integer. A `keyword` parameter with no text is the
  empty keyword. Every other address counts as an address with no
  parameter. The plain page has this rule too.
- An unknown scene id opens the shrine with the notice `No scene has that
  id.` The stored save stays.

**The store.**

- A session from a scene never writes storage. Its address keeps
  `?scene={id}` after every move.
- `Start a farm` replaces the stored save. The page says nothing about it.
- `Go to the shrine` keeps the stored save and removes every parameter from
  the address. The client then holds no session, and the shrine shows the
  Continue button. A reload at that address opens the stored save.
- An import replaces the session and the stored save. It sets the address to
  the seed and the keyword of the imported save.
- A refused import changes nothing and writes nothing.
- UI state holds the progress of the ring's reveal and the text of an input.
  It holds no session and no state of the sim.

**Export.** The file name is `onomancy-save.json`. It holds no date. The
client makes a `Blob` of the save as JSON. It opens the `Blob` through an `a`
element with the `download` attribute. That `a` element is never in the DOM.

**Import.** `Import a save` is a plain `button`. A file `input` follows it in
the book section. The `input` has the `hidden` attribute, so it is outside
the accessibility tree. It accepts `.json`. The button opens the file dialog
of the `input`.

**The gallery.** One page on `chalk`. Section 9 gives its titles and
captions.

- The page is one `main` and nothing else.
- The `h1` is in `poster`. Each part title is an `h2` in `slab`.
- A field in the gallery is a `div` and not a `header`. Its keyword is a `p`
  in `name-*` and not a heading.
- A section in the gallery keeps its own `h2` and `h3`.

The parts, in order:

1. The tokens. Each colour has a swatch, with its name as text. The page
   shows no hex value. The unit test of task 7.3 checks each hex value in
   `theme.css`.
2. The type scale.
3. The buttons in every state that needs no pointer.
4. The meters.
5. Every reason with its words.
6. The lifespan chart with 1 life, with 2 lives, and with 13 lives.
7. The Lives table.
8. The field of each scene.
9. The calendar with a meet that the purse can pay and a meet that it cannot
   pay.
10. A full roster.
11. The succession with a full roster.
12. The ring with a lost round.
13. The notices.

**The browser suite.** Viewport 1280 by 900. Device scale factor 1. Full-page
screenshots. Colour scheme light. `maxDiffPixelRatio` 0.002. The audit runs
the tags `wcag2a`, `wcag2aa`, `wcag21a`, `wcag21aa`, and `best-practice`. The
pin is `@playwright/test` 1.63.0, whose Chromium is build 1243. The remote
environment holds that build. Task 10.1 of `tasks.md` and design D14 name
the same version and the same build.

**Narrow windows.** This brief designs one width, 1280px. The breakpoint is
`--breakpoint-wide`, 80rem. The DOM does not depend on the width. Below
80rem the page content is one column, in DOM order:

1. The keyword group.
2. The month block, the stats table, and the rank group.
3. The line, with its four figures.
4. `ChartBelow`, as section 6 draws it. It keeps its 480px width and every
   drawn life. The client draws no second chart.
5. Every section in DOM order.

The rules below 80rem:

- `ChartAbove` has the class `max-wide:hidden`. The Lives table holds its
  numbers.
- Each class that positions an element, or that places it beside another,
  has the `wide:` variant. Each element is therefore a block in normal
  flow, at the full width of the page content.
- The field has no fixed height. The month block, the stats table, and the
  rank group keep their sizes and sit at the left.
- The line is at least 52px high (`min-h-13`), and its groups wrap. It has
  no 724px padding.
- The field, the line, each column, and each section have 16px of padding at
  the left and right (`px-4`).
- The left column cuts `ChartBelow` at its right edge (`overflow-x-clip`).
- The keyword uses the next smaller `name-*` token. A keyword in `name-5`
  keeps `name-5`. Every other type token stays.
- Where this section is silent, the agent keeps the wide value and does not
  ask.

A wide table scrolls sideways inside a `div`. Six kinds of table are wide:
the calendar, the Lives table, the two Kit tables, each coach table, and the
succession table.

- The `div` is in the DOM at every width.
- It has `tabindex="0"`, `role="region"`, and `aria-labelledby`.
- `aria-labelledby` names the nearest heading above the table. That is the
  `h2` of the section, the `h3` `Still to learn`, or the caption of a coach
  table. No two regions share a name.
- The lint reports the `tabindex` (`jsx-a11y/no-noninteractive-tabindex`) and
  the `role` (`jsx-a11y/prefer-tag-over-role`). A comment stands on the line
  above each reported attribute. The comment holds
  `oxlint-disable-next-line`, the name of the lint rule, and the reason.
  When both attributes share one source line, one comment names both rules.
- In the gallery, `aria-labelledby` names the caption of the state first and
  then the heading. The gallery shows two calendars, and their regions must
  differ in name.

No golden covers the narrow layout, and nobody has seen it. It is
provisional.

## 15. Where the mock and the pictures differ from this brief

| The mock or the pictures | The brief |
| --- | --- |
| Sets the keyword and numeral size with an inline `style` | Fixed size tokens (section 3) |
| Sets stat values in Big Shoulders Display at 22px | `lead` at weight 700 (section 5) |
| Uses a 15px root | A 16px root. The token table holds the converted sizes. |
| Focus outline is `tide` everywhere | Section 12 |
| Shows the count of rounds won at once | It appears with the last result (section 8) |
| A dead field uses the literal `#34364f` | The token `pitch-lift` |
| Shows no reason for the Undo button | Section 9 |
| Writes `The purse cannot cover the fee.` | Section 9 |
| Shows older words in the calendar help text, the Kit note, the `blocked` beat, the count of rounds won, the last legend entry, the `regimen_spent` reason, and the last button of The book | The words of sections 6, 8, and 9 |
| Has no narrow layout | Section 14 |
| Draws the chart as one SVG that lies over the page | Two SVGs (section 6) |
| Draws `Generation {n}` in the chart only | Also an `sr-only` group of the line (section 5) |
| The line is outside the `header` | The line is the last child of the `header` |
| `month.png` shows 16 in the month block, which is the age, and month of year 4 | The block holds the farm month. For that farm it is 471, in `numeral-2`, and the month of year is 3. |
| Dims the disabled buttons of the `yolk` row | No opacity (section 12) |
| The ring track is `weak` | `pitch-lift` (section 8) |
| The full width of a ring bar is the largest magnitude in the meet | The full width is `{scale}` (section 8) |
| Shows no sentence for a prospect with every shortfall 0 | `The next {drill name} teaches it.` (section 9) |
| Writes `The Month Itself`, capitalized by CSS | `The month itself`, with no transform |
| The costs table has an empty heading above the meters | The `Value` heading spans the figure and the meter |
| The Lives table has no heading above `Alive` and `Dead` | The heading `State` |
| The succession table has an empty first heading | The `sr-only` heading `Figure` |
| The count of rounds won at 150px | `poster`, 120px |
| The meet's name in the ring at 40px | `title`, 34px |
| The total of the cost block at 60px | `round`, 48px |
| The legacy buttons after a death at 14px | `action`, 17px |
| Text at 12px and at 14px | `small`, 13px. Stat row names and ladder letters use `label`, 11px. |
| The Gen cell of the Lives table at 20px | `mark`, 24px |
| Stat rows end 14px above the line, and the ladder too | 12px |
| The keyword group has offsets of 20px, 10px, and 2px | 16px, 8px, and 0px (section 5) |
| The ladder has 2px between boxes | 4px |
| The sub-columns have 28px between them | 24px |
| Marks a `Lost` cell with an inset shadow | A 5px `burn` border under the cell |
| Places columns with grid templates in pixels | Flex items with width tokens (section 4) |
| Holds small letter spacings and margins that this brief does not name | The client does not use them |
| The hover look of a Stance button equals its rest look | Section 12 |
| The notice is a paragraph | An `output` element |
| The month numeral at 212px, 150px, and 112px | `numeral-1` to `numeral-3`: 196px, 132px, and 96px. The widest numeral then fits the month block. |
| `month.png` shows 7 past columns at a distance of 40 units | 38 units. `STEP` is `min(40, floor(380 / (past + 3)))`, so the current column is at least 143 units wide. |
| `Generation {n}` starts 10 units right of the column edge | 4 units (`GEN_INSET`). A generation text of two digits then fits the narrowest column. |

## 16. The Feel section

The Feel section of `docs/design.md` holds this text. A change to one is a
change to the other, in the same commit.

> The client is a chart of lives. Every life is a column of months. All
> columns hang on one line. The line is the current month. Months lived
> stand above the line. Months not lived hang below it. The colour is flat
> and the type is large. Every figure is a plain integer.
>
> **Palette.** `tide` `#2231C4`, the field of months lived. `chalk` `#F2F2EC`,
> the paper. `pitch` `#11122A`, the ink and the field of a death. `yolk`
> `#FFCB1F`, the current month and the player's own side. `burn` `#FF4530`,
> lost months and refusals.
>
> **Typefaces.** Big Shoulders Display for the keyword, the numerals, and the
> titles. Archivo for text, tables, and every column of figures.
>
> **Layout.** One page is one month. The chart is at the left and the keyword
> is at the right, above the line. The month's choices and the cost of the
> month's end hang directly under the line.
>
> **The memorable element.** The lifespan chart. It draws one tick for each
> month of each life. The yellow line divides each column. The lost months
> are red, at the lower end of the column.
>
> The full brief is `docs/brief/web-client.md`. This section adopts it. The
> owner chose its direction, named Waterline, from three rendered directions.

## 17. What this brief does not decide

- Whether the four waits of the pacing table are right. The owner decides
  after a played meet (task 11.1).
- The narrow layout, beyond the provisional text in section 14.
- The values of the gallery fixtures in section 9. An agent proposed them.
- The chart for a generation of three digits. The generation text and the
  generation number of a past column can then exceed their columns.
- A dark mode, creature art, a logo, sound, and any motion outside the ring.
