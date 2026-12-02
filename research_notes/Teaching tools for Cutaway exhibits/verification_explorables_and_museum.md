# Verification: explorable explanations, museum and mobile claims

Checked on 2026-12-02 against primary pages for the report `reports/Teaching tools for Cutaway exhibits.md`. Line
numbers refer to that report as it stood on this date. Nothing in the report or the earlier notes was edited.

Verdicts used: **confirmed from primary**, **confirmed from abstract only**, **needs correction**, **could not verify**.

## Access notes

- `archive.informalscience.org` still did not answer (connection reset on every attempt). Every document the report
  cites there is also served by the live host, and those copies were read: reports and papers sit under
  `https://informalscience.org/wp-content/uploads/2019/02/` with the same file name, and the Gutwill interview is at
  `https://informalscience.org/engagement/Josh-Gutwill/`. The report's `archive.` links should be swapped for these.
- Still blocked: `www.vis4.net` (Aisch), `www.niemanlab.org`, `eepro.naaee.org`, `www.exploratorium.edu`. Claims resting
  on them are marked accordingly.
- Archie Tse's own slide deck was fetched from `raw.githubusercontent.com`.
- Matuschak's Patreon letters open with the line "Private copy; not to be shared publicly". They are reachable by URL,
  but quote them sparingly.

## Corrections needed (summary)

| Report line | Problem                                                                                                          | Severity |
| ----------- | ---------------------------------------------------------------------------------------------------------------- | -------- |
| 238-242     | The quoted words "won't work as originally designed in most other reading contexts" are in neither cited note    | High     |
| 238-242     | The 29% figure is not the stated reason for that conclusion; the notes are Matuschak's alone, not "the authors'" | High     |
| 455-457     | Distill: 50+ hours applied to early articles, and was one named factor in burnout, not the stated cause of pause | Medium   |
| 46          | Tse's second rule is about tooltips and rollovers, not clicks                                                    | Medium   |
| 365-367     | Tse's first rule can now be quoted from his own slides; "as others quote it" and the Nieman Lab link can go      | Low      |
| 372-373     | Hoober's 49/36/15 split is of the 780 people touching the screen, not of all 1,333 observations                  | Medium   |
| 351-352     | NN/g: the 91% against 94% gap was not statistically significant; only the difficulty rating was                  | Medium   |
| 401-403     | Serrell's own text gives an average of 20 minutes; the "13 minutes" in that source is one outlier exhibition     | Medium   |
| 309-312     | Juicy-question effect sizes are now known (0.3 to 0.7); "about 20 minutes" is not in the abstract                | Low      |
| 376-377     | The "trapped while scrolling" admission is on Patel's Little Design Things page, not the draggable page          | Low      |
| 69          | Case's pattern is titled "Place Your Bets!"                                                                      | Low      |
| 101-103     | The evaluation calls the comparison group "non-APE" exhibits; add the sample sizes                               | Low      |
| 536-544     | The access table and the unverified list are out of date for the items confirmed below                           | Low      |

## 1. Nicky Case

### Line 69 (and table row at line 41): the "Bets" pattern

Report wording: "Nicky Case names the pattern "Bets" [T]".

Verdict: **confirmed from primary**, with a small naming correction.

Evidence, from
[Explorable Explanations: 4 More Design Patterns](https://blog.ncase.me/explorable-explanations-4-more-design-patterns/)
(20 June 2018): the heading is "Pattern #2: Place Your Bets!", and the text reads "give them the answer, but only after
they've wrestled with the question" and "By forcing you to put down your expectations, the real answer comes as a bigger
shock." Case scopes it: "This Design Pattern is good for: teaching topics with a clear right or wrong answers".

Replacement text for line 69:

> The practitioners agree: Nicky Case names the pattern "Place Your Bets!" and scopes it to topics with a clear right or
> wrong answer [T]

In the table row at line 41, `"Bets" pattern [T]` becomes `"Place Your Bets!" pattern [T]`.

### Not in the report: the steps of "How I Make Explorable Explanations"

The notes recorded only that the post was "billed as a three-step guide". The full list, from
[How I Make Explorable Explanations](https://blog.ncase.me/how-i-make-an-explorable-explanation/), is three headings:
"Start With 🤔?", "Up The Ladder of Abstraction", and "End With 🤔?".

On play before explanation, the post is direct: "So: start on the ground. The very first thing you should do is give the
reader a concrete experience. In Parable of the Polygons, you start by directly dragging & dropping a neighborhood of
shapes." The question comes even before that: "you've got to make your reader / viewer / player curious – you've got to
make them love your question." The sandbox comes last: "In the beginning, I start by giving the player my question. And
at the end, I want them to explore their own questions."

This supports the report's recommendations 2 and 3 (lines 42-43) as testimony. Verdict for the report: no claim to
correct; the gap in the notes is closed.

## 2. Distill

### Lines 455-457: why Distill stopped

Report wording: "Distill stopped because its editors were spending 50 or more hours an article [T]".

Verdict: **needs correction**. The figure is real but it describes early articles, and the essay gives it as one risk
factor for burnout among several structural reasons.

Evidence, from [Distill Hiatus](https://distill.pub/2021/distill-hiatus/) (2 July 2021): "with early articles, volunteer
editors would often spend 50 or more hours improving articles that were submitted to Distill and bringing them up to the
level of quality we aspired to. This invisible effort was comparable to the work of writing a short article of one's
own. It wasn't sustainable". Elsewhere: "For some of our early articles, we provided more than 50 hours of help ...
Although we've generally dialed this down over time, each article still requires significant work." The stated reasons
for the hiatus are wider: "Running Distill as a journal creates a great deal of structural friction ... Distill is
volunteer run and these frictions have caused our team to struggle with burnout", with sections on mentorship being in
tension with running a journal, editors publishing in their own journal, and a belief that "the future for most types of
articles is probably self-publication".

Replacement text:

> Distill went on hiatus in 2021 citing volunteer burnout and the friction of running as a journal; its editors wrote
> that on early articles they would often spend 50 or more hours improving a single submission, which "wasn't
> sustainable" [T]

### Hohman et al., challenges section (not used in the report; notes said "not retrieved")

Verdict: section now read; nothing in the report contradicts it. Evidence, from
[Communicating with Interactive Articles](https://distill.pub/2020/communicating-with-interactive-articles/), section
"Challenges for Authoring Interactives":

- Cost: "The act of creating a successful interactive article is closer to building a website than writing a blog post,
  often taking significantly more time and effort than a static article, or even an academic publication."
- Skills: "To design an interactive article successfully requires a diverse set of editorial, design, and programming
  skills."
- Rot and devices: interactive articles "are burdened by rapidly changing web technologies that could break interactive
  content after just a few years", and authors must adapt "for desktop and mobile screen sizes with varying connection
  speeds".
- Accessibility: "Making interactive articles accessible to people with disabilities is an open challenge."
- Evidence: "There is limited empirical evaluation of the effectiveness of interactive articles. The problem is
  exacerbated by the fact that large publishers are unwilling to share internal metrics, and laboratory studies may not
  generalize to real world reading trends."
- On the New York Times figure (bears on lines 270-272): "This statement from The New York Times has solidified as a
  rule-of-thumb for designers and many choose not to utilize interactivity because of it, despite follow-up discussion
  that contextualizes the original point ... However, other research found that many readers, even those on mobile
  devices, are interested in utilizing interactivity when it is a core part of the article's message."

## 3. Quantum Country

### Lines 238-242: the quotation and the 29%

Report wording: "Quantum Country's authors concluded that their spaced-repetition design "won't work as originally
designed in most other reading contexts" after seeing 29% of finishers continue to the one-month level [M/T]".

Verdict: **needs correction** on three counts.

First, the quoted words could not be found. They are not in either cited note
([Effects of the mnemonic medium on reader memory](https://notes.andymatuschak.org/zt1TyUANyt84UkQVBJjWEGZ3JUd2HP92r65),
[Lessons learned from applying the mnemonic medium to non-technical texts](https://notes.andymatuschak.org/zG29usta2L9LLjkVbnvCzcV)),
nor in the reader-control note, nor in the Patreon letters of 24 August 2021, 30 September 2021, 28 February 2022 or 14
October 2022, and a web search for the phrase returned nothing. Treat it as an unverified paraphrase and remove the
quotation marks.

Second, the nearest real wording is in Matuschak's
[letter of 24 August 2021](https://notes.andymatuschak.org/zNXS7UkMmGYTFRyJCeLnEoH): "The mnemonic medium's current
design works much less well in contexts where these assumptions don't hold." The assumptions are that the text is a
primer in a well-established technical field. The
[reader-control note](https://notes.andymatuschak.org/z3XqmAYKcD411jZgBik9oyXgcrarXycADWVeh) opens: "The initial
mnemonic medium is implicitly authoritarian in premise." These are Matuschak's notes alone, so "authors" is wrong.

Third, the 29% figure is real but is not the reason given. The working note lists it as a behaviour statistic under the
title "In 2019H1, 29% of QCVC readers who finished the in-text level finished the 1 month level". The later conclusion
rests on reader testing of other texts, not on that funnel. The page behind that title did not load, so the figure is
confirmed from the note's title only.

Replacement text:

> and Quantum Country's own data show the limits of scheduled review even for a committed audience: in the first half of
> 2019, 29% of readers who finished the in-text questions went on to finish the one-month level [M], and Matuschak later
> wrote that the design "works much less well" outside primers in established technical fields and called the original
> medium "implicitly authoritarian in premise" [T]
> ([working note](https://notes.andymatuschak.org/zt1TyUANyt84UkQVBJjWEGZ3JUd2HP92r65),
> [reader-control note](https://notes.andymatuschak.org/z3XqmAYKcD411jZgBik9oyXgcrarXycADWVeh))

### Notes only: 195 users; 86% at one week and 81% at two months

These figures are in the notes and not in the report. Both are **confirmed from primary**.

From [How can we develop transformative tools for thought?](https://numinous.productions/ttft/): "Six months after
release of the prototype, 195 users had demonstrated one full month of retention on at least 80% of cards in the essay,
demonstrating an extraordinary level of commitment to the process". The essay also confirms 112 questions and "an
average of 54 days of demonstrated retention".

From the [Patreon letter of 30 November 2021](https://notes.andymatuschak.org/zLMSaF4f9LoF9RR8HGxpyKN), fraction
remembered at first delayed review, all reviews pooled by condition: "1 week: 86% (N=138 readers, 6381 reviews)", "2
weeks: 84% (N=142 readers, 6319 reviews)", "1 month: 83% (N=90 readers, 4477 reviews)", "2 months: 81% (N=50 readers,
1744 reviews)". Two caveats the notes should carry: the letter is a schedule experiment where readers were assigned to
conditions, and the author calls the result "an almost unbelievably gentle forgetting curve" and a source of confusion,
not a headline.

## 4. Amit Patel

### Lines 324-325: colour-matched words

Report wording: "Amit Patel's practice is to colour a word in the text like the thing it names in the diagram [T]".

Verdict: **confirmed from primary**. Evidence, from
[Little Design Things](https://www.redblobgames.com/making-of/little-things/), section 1.2 "Color in diagrams match
text": "I sometimes use colors in the text to match the color in the diagrams." He adds a caution worth carrying into
recommendation 8: "I think I used too many colors. It would have been better to break this up into several steps, each
focusing on one concept. In each step, I would use color only for the one concept I am trying to explain."

### Lines 376-379: the draggable canvas inside a scrolling page

Report wording: "The known trap of a draggable canvas inside a scrolling page [T]
([Patel](https://www.redblobgames.com/making-of/draggable/)) is avoided by construction".

Verdict: **confirmed from primary**, with the citation split across two pages.

The admission is on the other page, [Little Design Things](https://www.redblobgames.com/making-of/little-things/): "Be
careful about how touch-drag interacts with scrolling. Typically I'll capture the touch-drag and stop scrolling, but
that means if you're rapidly scrolling down the page, you might get trapped on a diagram. I don't have a good solution
for this."

The mechanics are on [Draggable objects](https://www.redblobgames.com/making-of/draggable/): "On touch devices,
single-finger drag will scroll the page. But single-finger drag also drags the circle. By default, it will do both! The
simplest fix is to add CSS touch-action: none on the diagram. But this prevents scrolling anywhere in the diagram". On
pointer capture: "The pointer capture feature lets us track the pointer even when it's not on the circle, the diagram,
or even the browser window." His own choice is not `touch-action`: "I use the .preventDefault() solution. Note that it
needs to be on touchstart, not on pointerstart."

Replacement text:

> The known trap of a draggable canvas inside a scrolling page, where a reader scrolling quickly gets caught on a
> diagram [T] ([Patel, Little Design Things](https://www.redblobgames.com/making-of/little-things/); mechanics in
> [Draggable objects](https://www.redblobgames.com/making-of/draggable/)) is avoided by construction

## 5. Museum sources

### Lines 101-103 and 140-142 (and table row at line 43): Going APE holding times

Report wording: "the Exploratorium's planned-discovery exhibits held visitors for **51 s** on average [M]" and "the
Exploratorium's open-ended exhibits held visitors for **132 s against 51 s** [M]".

Verdict: **confirmed from primary**. Evidence, from the
[Going APE Phase 1 summative evaluation](https://informalscience.org/wp-content/uploads/2019/02/report_153.pdf) (Tisdal,
Selinda Research Associates, April 2004): "The mean APE score was 132.3 seconds (SD=113.7) with a median of 108.0
seconds. The mean non-APE score was 51.1 seconds (SD=32.2) with a median of 49.3 seconds." The table gives N = 73
visitors with an APE score and N = 77 with a non-APE score, across three APE and six non-APE exhibits. "A Wilcoxan
Signed Ranks Test for two related samples ... The groups were significantly different at the p < .001 level."

Two qualifications from the same document. The comparison group is called "non-APE"; "planned-discovery" is the
project's description of what good non-APE exhibits may be. And the executive summary adds: "Although APE exhibits were
more effective at prompting more extended engagements, this occurred only in a few cases." The medians (108 s against 49
s) are the fairer comparison because the distributions are skewed.

Replacement text for lines 101-103:

> the Exploratorium's non-APE (planned-discovery) exhibits held visitors for a mean of **51 s** and a median of 49 s
> (n = 77) [M] ([Going APE Phase 1](https://informalscience.org/wp-content/uploads/2019/02/report_153.pdf))

For lines 140-142:

> the Exploratorium's open-ended (APE) exhibits held visitors for a mean of **132 s against 51 s**, medians 108 s
> against 49 s, n = 73 and 77, three exhibits against six [M]

### Lines 256-258: "relatively few" visitors, cued and uncued testing

Report wording: "museum formative testing decides from "relatively few" observed visitors and distinguishes cued tests,
where someone is handed the exhibit, from uncued ones [T]".

Verdict: **confirmed from primary**. Evidence, from
[Visitor-Tested Exhibits](https://informalscience.org/wp-content/uploads/2019/02/VSA-a0a1o6-a_5730.pdf) (Patricia
McNamara, Science Museum of Virginia): "When cued visitor testing is underway (i.e., visitors are invited to interact
with an exhibit), the exhibit is cordonned off so that the cued visitor is not interrupted by others. During noncued
testing, visitors are free to approach the exhibit and interact as they wish." And: "When an exhibit is first
introduced, decisions are often made after relatively few visitors have been observed/interviewed (e.g., 10-15). At that
stage, problems are usually very obvious."

No correction is required. The number is worth adding:

> decides from "relatively few" observed visitors (McNamara gives 10 to 15 for a first prototype)

This also closes the notes' gap that "no source gave a recommended sample size for formative exhibit testing".

### Lines 304-305: reading time per word falls as word count rises

Verdict: **confirmed from primary**. Evidence, from
[The Effects of Sign Length, Letter Size, and Proximity on Readings](https://informalscience.org/wp-content/uploads/2019/02/VSA-a0a1o0-a_5730.pdf)
(Thompson and Bitgood, Jacksonville State University; a zoo study): "The 30-word signs received an average of .19
seconds of reading for each word, the 60-word signs received .17 seconds-per-word, the 120-word sign, .14
seconds-per-word, and the 240-word sign, .11 seconds-per-word. ANOVA of time-per-word found the progressive loss of
reading time per word accompanying the increase in sign length to be significant [F= 6.89; df= 3, 219; p<.05]."

One caveat for the report's use: in the same study the fall in the share of visitors who stopped to read (15.15% at 30
words down to 9.73% at 240) was not statistically significant.

### Lines 277-279: Gutwill on holding time

Verdict: **confirmed from primary**. Evidence, from the
[interview with Josh Gutwill](https://informalscience.org/engagement/Josh-Gutwill/): "With holding time, you don't
always know what's happening in learners' minds, and we think it's a good proxy for engagement, but for some people that
might not be accurate."

### Lines 309-312: the juicy-question study

Report wording: "found them learnable in about 20 minutes in a randomised comparison whose effect sizes were not
retrieved [M]".

Verdict: **confirmed from abstract only**, and the effect sizes are now known. Evidence, from the informalscience.org
record for [Facilitating Family Group Inquiry at Science Museum Exhibits](https://informalscience.org/?p=61140) (Gutwill
and Allen, Science Education 94(4), 2010): "In a randomized experimental design, two versions of the programs, called
inquiry games, were compared to two control conditions ... Results indicated that visitors who learned the inquiry games
improved their inquiry more than those who did not. Effect sizes ranged from 0.3 to 0.7, depending on the assessment
measure. Visitors who learned the collaborative inquiry game showed even more improvement than those who learned the
individualized game".

The "about 20 minutes" training time is not in this abstract, and sample sizes are not given; the full text was not
reachable. The page the report links (the book record) contains no results at all, so the link should point at the
article record.

Replacement text:

> and found them learnable in a randomised comparison against two control conditions, with effect sizes of 0.3 to 0.7
> depending on the measure and the collaborative version doing better than the individual one [M, abstract]
> ([Gutwill and Allen 2010](https://informalscience.org/?p=61140))

Keep "in about 20 minutes" only if another source for it is added.

### Lines 401-403 and 543-544: Serrell's dwell figures

Report wording: "Tracking studies pooled across 110 exhibitions found 20 minutes or less the most common total visit,
with a second summary giving 13 minutes; the sources disagree on the central figure [M, via secondary summaries]".

Verdict: **needs correction**. The disagreement is not real. The linked page is Serrell's own article, and it states the
central figure directly.

Evidence, from
[Paying More Attention to Paying Attention](https://informalscience.org/paying-more-attention-paying-attention/)
(Serrell): the 1998 work "Created a database of tracking-and-timing studies of visitor use of 110 educational
exhibitions", and "Three overarching findings from the database are: the relatively brief duration of museum exhibition
visits (an average of 20 minutes), the tendency for smaller exhibitions to be explored more fully by visitors, and a
trend for science museums to have underused exhibitions." The only "13 minutes" in that article is one exhibition: the
Hall of Mammals, "25,000 square feet of exhibits divided by an average time of 13 minutes", which she calls "a definite
outlier". Her [Seeing evaluation](https://informalscience.org/wp-content/uploads/2019/02/Seeing_tracking_and_timing.pdf)
agrees: "Typically, after about 20 minutes, regardless of the size of the space, most visitors are ready to move on to
another area or take a break."

The 8,507-visitor total in the notes was not found in either document and stays unverified. The wording "20 minutes or
less was the most common" was also not found; her own phrase is "an average of 20 minutes".

Replacement text for lines 401-403:

> Serrell's database of tracking studies of 110 exhibitions put the average visit to a whole exhibition at about 20
> minutes, whatever its size [M] ([Serrell](https://informalscience.org/paying-more-attention-paying-attention/))

At lines 543-544, delete the sentence "Serrell's central dwell figure differs between two summaries." In the notes, the
"13-20 minute ceiling" should read "about 20 minutes".

The same article also verifies the notes' "51% solution" recollection in part: exhibitions are "thoroughly used" at a
sweep rate index under 300 and more than 51% diligent visitors, and across 50 newer exhibitions the average was a sweep
rate of 300 and 26% diligent visitors.

## 6. Hoober

### Lines 372-375: how people hold phones

Report wording: "Street observation of 1,333 phone users found 49% touching one-handed, 36% cradling and 15% two-handed
[M]".

Verdict: **needs correction** to the denominator; all numbers are **confirmed from primary**.

Evidence, from
[How Do Users Really Hold Mobile Devices?](https://www.uxmatters.com/mt/archives/2013/02/how-do-users-really-hold-mobile-devices.php)
(Hoober, February 2013): "made 1,333 observations of people using mobile devices on the street, in airports, at bus
stops, in cafes, on trains and busses ... Of these people, 780 were touching the screen to scroll or to type, tap, or
use other gestures to enter data." And: "The users who we observed touching their phone's screens or buttons held their
phones in three basic ways: one handed—49%, cradled—36%, two handed—15%".

Replacement text:

> Street observation of 1,333 phone users, 780 of them touching the screen, found that of those 49% used one hand, 36%
> cradled the phone in two hands and 15% used both thumbs [M]

## 7. NN/g mobile tutorials

### Lines 351-353: the tutorial study

Report wording: "A 70-user study of four mobile apps found that users who read an upfront tutorial succeeded slightly
less often (**91% against 94%**), rated tasks harder and were no faster [M, industry research]".

Verdict: **confirmed from primary**, but the success gap **needs correction** because it was not significant.

Evidence, from
[Mobile Tutorials: Wasted Effort or Efficiency Boost?](https://www.nngroup.com/articles/mobile-tutorials/): "a
quantitative usability test with 70 users and 4 mobile apps that used deck-of-cards tutorials"; "70 participants, 35 in
each group"; "Task success across the four apps tested was 91% for the those who read the tutorial (n=35) and 94% for
those who skipped the tutorial (n=35). This difference was not statistically significant (p=0.443)". Difficulty: "group
A, who read the tutorials (n=35), had an average SEQ of 4.92 while group B, who skipped tutorials (n=35), had an average
SEQ of 5.49. This difference was statistically significant (p=0.047)", on a scale of 1 (very difficult) to 7 (very
easy). Time: "93.49 seconds" against "85.17 seconds", "not statistically significant (p > 0.1)", excluding the time
spent reading the tutorial.

Replacement text:

> A 70-user study of four mobile apps found that users who read an upfront tutorial were no more successful (**91%
> against 94%**, not a significant difference) and no faster, and rated the tasks harder (4.92 against 5.49 on a 7-point
> ease scale, p = 0.047) [M, industry research]

## 8. Remaining figures

### Lines 66-68: Gutwill and Dancstep, 13% to 43%

Verdict: **could not verify from primary**; consistent with a secondary summary seen only as a search excerpt. The
summary page on `eepro.naaee.org` was blocked. The excerpt reads that the proportion of time in metacognitive talk "went
from 13% (baseline) to 43% (exhibit-specific questions) to 42% (real-world questions)". Two details differ from the
report's wording: the study (Visitor Studies 20, 72-88, 2017) used social-science exhibits in the plural, and the
questions sat under flip labels. No replacement is proposed until the paper or its abstract is read; keep the existing
"[M]" with "via summary" added.

### Lines 270-272 (and table row at line 46): Aisch's 15%

Verdict: **could not verify from primary** (`www.vis4.net` blocked). A search excerpt of
[In Defense of Interactive Graphics](https://www.vis4.net/blog/in-defense-of-interactive-graphics) indicates the post
speaks of 85% of visitors not clicking a prominent button in a couple of 2015 graphics, so "15% clicked" is the inverse
and not a number Aisch states. Hohman et al. corroborate the existence and the reception of the data point (quoted in
section 2 above). Suggested wording until the post is read:
`that about 85% of readers did not click a prominent button`.

### Lines 365-367 and table row at line 46: Archie Tse's rules

Report wording, line 365: "Archie Tse's rule, as others quote it, is that if the reader must do something other than
scroll, something spectacular has to happen [T]". Table row, line 46: "assume nobody sees what needs a click" [T].

Verdict: line 365 **confirmed from primary**; line 46 **needs correction**.

Evidence, from Tse's own slides,
[Why We Are Doing Fewer Interactives](https://github.com/archietse/malofiej-2016/blob/master/tse-malofiej-2016-slides.pdf)
(Malofiej 2016), under "3 rules for visual storytelling (2016 edition)":

1. "If you make the reader click or do anything other than scroll, something spectacular has to happen."
2. "If you make a tooltip or rollover, assume no one will ever see it. If content is important for readers to see, don't
   hide it."
3. "When deciding whether to make something interactive, remember that getting it to work on all platforms is
   expensive."

Replacement text for line 365:

> Archie Tse's first rule is "If you make the reader click or do anything other than scroll, something spectacular has
> to happen" [T] ([Tse's slides](https://github.com/archietse/malofiej-2016/blob/master/tse-malofiej-2016-slides.pdf))

For the table row at line 46: `"If you make a tooltip or rollover, assume no one will ever see it" [T]`.

### Lines 536-544: the access table and the unverified list

Verdict: **needs correction** once the above is applied. In the "Explorable explanations" row, Case's and Tse's wording
has now been read directly; only Victor's has not. In the "Museum and mobile" row, the Exploratorium, Serrell and Hoober
figures are now confirmed from the documents themselves. In the paragraph that follows, "the inquiry-games study" can be
removed from the list of unseen effect sizes, and the sentence about Serrell's dwell figure should go.

## New, materially useful facts

- Tse's slides list what the Times stopped doing ("Steppers", "Tabs and fixies", "Sliders") and why: "readers weren't
  getting to all of the content", "Readers just want to scroll." Cutaway's lesson is a stepper and its Play beat is
  sliders, so recommendation 6 (the reveal performs itself) answers the right objection. The slides add: "If animation
  or motion is needed, try to trigger it when user scrolls" and "We still do interactives, but the bar is now VERY
  high."
- Case on the sandbox, which bears on recommendation 3: "The upside of throwing your audience into the deepest end of
  the pool is that this is the way to get the deepest form of knowledge. The downside is they could drown." The remedy
  offered is "put the full 'sandbox mode' at the end of the explorable, and everything leading up to that just
  introduces bits and pieces of the sandbox", which is the order Cutaway's lesson already has.
- Case's "Puzzle It Out" pattern is direct testimony for a goal the world can check: puzzles "make your players prove
  they actually understand the underlying ideas before they can move on. 'Teaching' and 'Assessment' get rolled up in
  one."
- Going APE Phase 1, per-exhibit means in minutes: the three APE exhibits 1.4 to 2.0 (medians 1.0 to 1.3), the six
  non-APE exhibits 0.6 to 1.4 (medians 0.4 to 1.2). Every exhibit's median is under 80 seconds, which supports the
  report's "about a minute" at line 98 from a primary source. No significant differences by gender, age or group size.
- Quantum Country: one full pass through the first essay's 112 questions "takes about 25 minutes" (Patreon letter, 30
  November 2021), and in-essay accuracy was 91 to 92%.
- Matuschak's test readers of a non-technical mnemonic text described the prompts as "school homework" and "stressful";
  one "got through about 30% of the article and then exited"
  ([lessons note](https://notes.andymatuschak.org/zG29usta2L9LLjkVbnvCzcV)). This is first-hand support for the report's
  caution that a guess must be unscored and skippable (line 78).
- Hoober: over 40% of the 1,333 observations involved no screen input at all; among one-handed users the thumb on the
  screen was the right in 67% and the left in 33%; among cradlers 72% used a thumb; two-handed users held the phone in
  portrait 90% of the time.
- NN/g on why tutorials hurt: "tutorials can make apps seem overly complicated", and "Half a point is a fairly
  substantial difference on a 1–7 rating scale." Thirteen trials (5%) were excluded.
- Patel's draggable page records that Chrome, Safari and Firefox made touch listeners passive by default around 2017 to
  2018, "which causes the page to scroll while trying to drag the object", and that `touch-action: none` on the dragged
  element alone "behaves badly. It looks like the CSS has to be on the diagram to have an effect". Cutaway sets it on
  the container, which matches.
- McNamara's rule of thumb for a first prototype: "no more than one person-week and $100 in materials", because "time
  and money spent on a prototype is inversely related to the scope of changes made during testing".
- Thompson and Bitgood's mean reading times were 5.6 s for a 30-word sign and 10.0 s for 60 words. A twelve-word caption
  sits well inside what a standing visitor gives a sign.

## Not verified in this pass

- Victor's wording (`worrydream.com` not attempted; not in the list of opened hosts).
- The full text of Gutwill and Allen 2010 (training time, sample sizes) and of Gutwill and Dancstep 2017.
- Aisch's post itself.
- Serrell's 8,507-visitor total.
- The page behind the 29% note's title.
