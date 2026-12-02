# Verification: learning-science claims

Checked on 2026-12-02 against `reports/Teaching tools for Cutaway exhibits.md` (line numbers below are that file's). The
report and the notes were not edited.

## How this was checked

Pages on `arxiv.org`, `phet.colorado.edu`, `idl.uw.edu`, `web.stanford.edu` and `www.w3.org` were downloaded and read in
full, including the PDFs of arXiv 1306.6544, 2205.09858 and 2312.15042 and PhET's own copies of Adams et al. Everything
else was checked by web search only, and is marked so.

Three things stayed out of reach. The full-text PDFs of Kim et al. and Conlen et al. are hosted on
`idl.cs.washington.edu`, which is still blocked (the `idl.uw.edu` pages carry only the abstract), and the mirrors on
`mucollective.northwestern.edu`, `digital.lib.washington.edu` and `diglib.eg.org` are blocked too. So no effect sizes
for Kim et al. and no interaction rates for Conlen et al. were read from a primary page. Allowing
`idl.cs.washington.edu` would close both.

Verdicts used: confirmed from primary (full text or the normative page was read), confirmed from abstract only,
confirmed via search only (a search summary quoted it; no page was opened), needs correction, could not verify.

## Corrections needed

### C1. PhET interview counts are attributed to the wrong sources (lines 254 to 256)

Report wording: "PhET's design rests on more than 200 think-aloud interviews and tests each simulation with four to six
[M/T] ([PhET research](https://phet.colorado.edu/en/research),
[Podolefsky, Moore and Perkins](https://arxiv.org/abs/1306.6544))".

Verdict: needs correction (both numbers are real; the citation and the date of the first are wrong).

- "Four to six" is confirmed from primary. The [PhET research page](https://phet.colorado.edu/en/research) says:
  "Between four and six think-aloud style interviews with individual students are done with each simulation."
- "More than 200" is not on the research page and not in Podolefsky, Moore and Perkins. It is the 2008 figure from
  [Adams et al. 2008, Part I](https://phet.colorado.edu/publications/archive/PhET%20interview%20Paper%20Part%20I.htm):
  "Over the past three years we have conducted more than 200 simulation interviews with 89 different students covering
  52 of 60 simulations."
- Podolefsky, Moore and Perkins (2013) give a later and larger figure.
  [The arXiv PDF of 1306.6544](https://arxiv.org/pdf/1306.6544) says the framework developed "over the course of
  designing and testing 125 sims on diverse topics and for diverse educational levels – a process which involved over
  600 individual student interviews and numerous classroom studies."
- A third PhET paper sits between the two:
  [Adams, Paulson and Wieman 2008](https://phet.colorado.edu/web-pages/publications/PERC_Interview_Guidance.pdf) reports
  "over 250 think-aloud style interviews with more than 100 different student volunteers" and "Four to six 30 – 60
  minute interviews are conducted with each version of a simulation".

Replacement text for lines 254 to 256, up to the semicolon:

> PhET's design guidelines were drawn from more than 200 think-aloud interviews by 2008 and over 600 by 2013, and each
> simulation is tested with four to six [M]
> ([Adams et al. 2008](https://phet.colorado.edu/publications/archive/PhET%20interview%20Paper%20Part%20I.htm),
> [Podolefsky, Moore and Perkins](https://arxiv.org/abs/1306.6544),
> [PhET research](https://phet.colorado.edu/en/research));

### C2. The Stanford page does not contain the "about a minute" figure (lines 98 to 99, and row 2 at line 42)

Report wording: "Museum figures put a single exhibit at about a minute of a visitor's time [M, via a course summary of
Allen 2004]", linked to the Stanford EDUC 303X page.

Verdict: needs correction (the claim stands; the cited page does not support it).

- The
  [Stanford EDUC 303X student page on Allen 2004](https://web.stanford.edu/class/educ303x/StudentPages.DesignsForLearningStudyingScienceMuseumExhibitsThatDoMoreThanEntertain.html)
  was read in full. It is one student's reflection, about 450 words, on flow, Vygotsky, parking and narrative. It gives
  no dwell time and never mentions a minute or seconds.
- The figure is Allen's own. A search result quoting a copy of the article gives her definition of an exhibit element as
  "typically engaging visitors for about a minute at our museum"
  ([Allen 2004 record at informalscience.org](https://informalscience.org/research/designs-learning-studying-science-museum-exhibits-do-more-entertain);
  the quoted copy was on Scribd and was not opened). Confirmed via search only.
- Independent support, also via search only: a large observational study reports that "several studies have found that
  groups or individuals tend to spend about a minute at the average science museum/center exhibit", with its own mean at
  62.5 seconds
  ([How Do Children Engage with STEM Museum Exhibits?](https://informalscience.org/how-do-children-engage-stem-museum-exhibits-results-large-observational-study/)).

Replacement text for lines 98 to 99:

> Museum figures put a single exhibit at about a minute of a visitor's time [M, Allen 2004 as quoted in search results;
> a later observational study reports a 62.5 s mean]
> ([Allen 2004](https://informalscience.org/research/designs-learning-studying-science-museum-exhibits-do-more-entertain),
> [observational study](https://informalscience.org/how-do-children-engage-stem-museum-exhibits-results-large-observational-study/))

In row 2 (line 42) replace "[M, summary]" with "[M, quoted via search]". The same Stanford link in
`museum_and_mobile_design.md` line 42 has the same fault.

### C3. The PhET "step-by-step guidance reduces exploration" finding is real and can now be used (lines 545 to 546)

Report wording: "the claimed PhET finding that step-by-step guidance reduces exploration are all recall and were left
out or marked."

Verdict: needs correction (the finding is now confirmed from primary, so it should leave the unverified list, and it
strengthens the Play recommendation). The source is not Adams et al. Part I or Part II but
[Adams, Paulson and Wieman 2008, "What Levels of Guidance Promote Engaged Exploration with Interactive Simulations?"](https://phet.colorado.edu/web-pages/publications/PERC_Interview_Guidance.pdf)
(PERC proceedings; about 250 interviews). It compares four levels of guidance. The wording:

- Abstract: "the nature of guidance influences the amount of student engagement. Minimal but nonzero guidance with many
  of these simulations promotes optimum engaged exploration and learning."
- Driving questions (one or two open conceptual questions): "students tend to explore fewer features of the simulation
  than with Type A guidance, but they tend to explore particular areas in more depth."
- Gently guided (a list of specific questions): "student exploration is limited to looking just enough into the specific
  aspect that has been asked about to answer the question. Then they wait for the next question. They rarely explore
  beyond the bounds of the question."
- Strongly guided: "This type of instruction can also be considered “cookbook” ... They only use the simulation when
  they can’t answer a question without it, and then only enough to find the answer. There is no engaged exploration."
- No instruction is not a free win either: "If the simulation is too complicated and/or too intimidating, students do
  not engage in exploration."

Podolefsky, Moore and Perkins say the same more cautiously: "While using more explicit guidance can be effective for
content learning, it has the potential to limit student-led exploration and achievement of participation and process
goals" ([arXiv PDF of 1306.6544](https://arxiv.org/pdf/1306.6544)).

Replacement text for the clause at lines 545 to 546: delete "and the claimed PhET finding that step-by-step guidance
reduces exploration" from the list of recalled items, and add after that sentence:

> PhET's finding that step-by-step guidance reduces exploration was confirmed afterwards: with "cookbook" directions
> students used the simulation "only enough to find the answer", and "minimal but nonzero guidance" gave the most
> engaged exploration [M, interview study, about 250 interviews]
> ([Adams, Paulson and Wieman 2008](https://phet.colorado.edu/web-pages/publications/PERC_Interview_Guidance.pdf)).

This also bears on recommendation 3 (line 43) and the passage at lines 135 to 144: a single counter target is PhET's
"driving question" level, which narrowed exploration but deepened it; a list of sub-steps would be the level that killed
it. The evidence is qualitative interviews with no effect size, so tag it [M] with that caveat, not as a measured
effect.

### C4. Conlen, Kale and Heer: "concluded" overstates, and the row at line 535 is out of date (lines 267 to 270)

Report wording: "the only study of instrumented interactive articles in the wild logged over 50,000 sessions and
concluded that standard analytics are too coarse to see how people read them [M] ... its interaction rates by device
were not retrieved."

Verdict: 50,000 sessions confirmed from abstract only; "concluded" needs correction; interaction rates still could not
be verified.

- The [paper page at idl.uw.edu](https://idl.uw.edu/papers/idyll-analytics) gives the abstract: "popular analytics tools
  provide only coarse information about how readers interact with individual pages, and laboratory studies often fail to
  capture the variability of a real-world audience ... We present three case studies of interactive articles that were
  instrumented, posted online, and promoted via social media to reach broad audiences, and share data from over 50,000
  reader sessions."
- The coarseness of standard analytics is the paper's stated motivation, not a result. "The only study" is the report's
  own claim and was not checkable.
- Interaction rates by device: the PDF is on a blocked host. The one number found is second-hand, from a search summary
  of Hoffswell, Li and Liu (CHI 2020): the articles "were primarily designed for desktop use, but 30%-50% of readers
  consumed and interacted with the content on a mobile device"
  ([Techniques for Flexible Responsive Visualization Design](https://jhoffswell.github.io/website/resources/papers/2020-ResponsiveVisualization-CHI.pdf),
  not opened). That is a share of readers on mobile, not an interaction rate.

Replacement text for lines 267 to 270:

> the one field study found of instrumented interactive articles logged over 50,000 reader sessions across three
> articles, and starts from the observation that popular analytics tools give only coarse information about how readers
> interact with a page [M, abstract] ([Conlen, Kale and Heer 2019](https://idl.uw.edu/papers/idyll-analytics)); its
> interaction rates by device were not retrieved, though a later paper reports that 30 to 50% of those readers were on
> mobile [M, second-hand].

### C5. WCAG 2.3.3 is a Level AAA criterion, which the report does not say (lines 388 to 389)

Report wording: "WCAG 2.3.3 asks that motion triggered by interaction can be disabled unless essential [S]".

Verdict: wording confirmed from primary; needs a small correction for level, because the same section labels 44 px as
"AAA" and readers will assume the unlabelled criteria are AA.

- [Understanding SC 2.3.3](https://www.w3.org/WAI/WCAG22/Understanding/animation-from-interactions): "Animation from
  Interactions (Level AAA) ... Motion animation triggered by interaction can be disabled, unless the animation is
  essential to the functionality or the information being conveyed."
- The same page separates it from motion the page starts by itself: "2.2.2 Pause, Stop, Hide applies when the web page
  initiates animation 'automatically' that is not in response to an intentional user activation." The hero and the
  autopilots are page-initiated, so SC 2.2.2 (Level A) is the criterion that names them; 2.3.3 covers the tour flight a
  tap triggers.
- The page lists `prefers-reduced-motion` as a sufficient way to meet it.

Replacement text: "WCAG 2.3.3, a Level AAA criterion, asks that motion triggered by interaction can be disabled unless
essential [S]". In row 7 (line 47) replace "WCAG 2.3.3 [S]" with "WCAG 2.3.3 (AAA) [S]". The title of the section at
line 386 ("three gaps that standards name directly") still holds, but only 2.5.7 and 2.5.8 are AA.

### C6. Minor precision fixes

- Line 206, Fidyll. Verdict: confirmed from primary, with one qualifier. The
  [arXiv abstract of 2205.09858](https://arxiv.org/abs/2205.09858) says Fidyll reduces "the amount of non-narrative
  markup that authors need to write by 80-90% compared to Idyll". The body gives the measured range and the baseline:
  "reduced the amount of non-narrative code by 82–90% compared to writing the Idyll markup for each of the three Idyll
  formats directly. Compared to writing the Idyll markup, for a just a single format Fidyll still reduced the amount of
  code written by 33–82% (mean 60%; median 57%)" ([arXiv PDF of 2205.09858](https://arxiv.org/pdf/2205.09858), section
  6.2 and Table 2). The three measured formats were static article, slideshow and scroller, on three example articles
  written by the authors; video is a supported output but was not in the measurement. Replacement: "where one narrative
  source compiled to a static article, a slideshow and a scroller needed 82 to 90% less non-narrative markup than
  writing the three by hand in Idyll (33 to 82% less against a single format; three examples, measured by the tool's
  authors) [M]".
- Lines 235 to 236, Kaliisa et al. Verdict: confirmed from primary; "limited evidence" is, if anything, mild. The
  [arXiv abstract of 2312.15042](https://arxiv.org/abs/2312.15042): "This systematic review synthesizes the findings of
  38 research studies ... there is no evidence to support the conclusion that LADs have lived up to the promise of
  improving academic achievement. Most studies reported negligible or small effects ... Notably, LADs showed a
  relatively substantial impact on student participation." Suggested replacement: "A review of 38 studies of learning
  analytics dashboards found no evidence that they improve achievement, and medium to large effects only on
  participation [M]". The participation result is worth keeping because it matches the notes' "may bring people back".
- Row 5, line 45: "sample-size advice was not sourced". It now is; see the first new fact below.

## Confirmed claims

### PhET

- Line 45 (row 5), "PhET tests every simulation with think-aloud interviews [M/T]". Confirmed from primary.
  [arXiv PDF of 1306.6544](https://arxiv.org/pdf/1306.6544): "For each new sim design, we conduct a series of individual
  think aloud interviews with students using the sim. Typically, students openly explore the sims, with no accompanying
  written or verbal guidance."
- Implicit scaffolding (notes lines 264 to 270; used in the report's framing). Confirmed from primary.
  [arXiv abstract of 1306.6544](https://arxiv.org/abs/1306.6544): "Implicit scaffolding employs affordances,
  constraints, cueing, and feedback in order to frame and scaffold student exploration without explicit guidance". The
  paper has 30 pages and its worked example is Energy Skate Park: Basics, a middle-school simulation.

### Prediction

- Lines 64 to 66, Kim, Reinecke and Hullman: "people prompted to predict data and explain the gap recalled and
  understood more than controls". Confirmed from abstract only.
  [Paper page at idl.uw.edu](https://idl.uw.edu/papers/explaining-the-gap): "We find that participants who are prompted
  to reflect on their prior knowledge by predicting and self-explaining data outperform a control group in recall and
  comprehension. These effects persist when participants have moderate or little prior knowledge on the datasets. We
  discuss how the effects differ based on text versus visual presentations of data." CHI 2017, Best Paper Award. What
  was measured: recall and comprehension of data after graphically drawing a prediction, seeing feedback on the gap, and
  self-explaining, against a control; controlled experiments with text and visualization conditions. Effect sizes,
  sample size and platform: could not verify (PDF on a blocked host; a search summary says Mechanical Turk). Line 543's
  "Effect sizes for Kim et al. ... were not seen" stays true.
- Lines 59 to 62, Crouch et al. 61%, 70%, 77%, 82%. Confirmed via search only, in part. A search summary of the
  [group's 2006 slides](https://materials.physics.swarthmore.edu/wp-content/uploads/2012/07/BCCEAug06final.pdf) gives
  61% (no demonstration, N = 297), 70% (observe, p = 0.03, N = 220) and 77% (predict, p < 0.001, N = 179) for correct
  outcomes; the 82% row was cut off. Note the 70% is itself significant against 61% for outcomes; "no better than
  students who never saw it" is about explanations, as line 88 implies. Suggested tightening of line 60: "understood the
  concept no better" is right for explanations; for outcomes, watching helped a little (61% to 70%).
- Line 88, "only about 30% ... gave a fully correct explanation". Could not verify; no retrieved text carried the
  explanation rates.
- Lines 63 to 64, prequestions g = 0.54 and g = 0.04. Confirmed via search only (the search quoted the abstract): "A
  preregistered meta-analysis found a moderate specific effect (g = 0.54, k = 97) but a virtually nonexistent general
  effect (g = 0.04, k = 91)" ([St. Hilaire, Chan and Ahn 2024](https://doi.org/10.3758/s13423-023-02353-8), Psychonomic
  Bulletin and Review 31, 411 to 441).

### Other effect sizes

- Lines 110 to 112, Alfieri, Nokes-Malach and Schunn 2013, d = 0.50, 57 experiments, "principle presented" a moderator.
  Confirmed via search only: 57 experiments and 336 tests, and the four reliable moderators ("the objective of the
  comparison, the presentation of a principle, the content, and the lag between the comparison and testing") appear in
  the abstract as quoted by search; d = .50 was seen only on a secondary page. One detail the report could use: the
  abstract says "providing principles after the comparisons" is associated with greater learning, which supports
  "principle caption directly after the first toggle" more exactly than "a principle was presented" does.
- Lines 113 to 114, Sinha and Kapur 2021, g = 0.36, 53 studies. Confirmed via search only (abstract quoted from the
  [record at ouci.dntb.gov.ua](https://ouci.dntb.gov.ua/works/4KnMgZq7)): "a meta-analysis of 53 studies with 166
  comparisons ... a significant, moderate effect in favor of PS-I (Hedge's g 0.36 [95% confidence interval 0.20;
  0.51])", larger with high fidelity to Productive Failure principles (g 0.37 to 0.58). The abstract states 0.36 as the
  overall effect; "for conceptual knowledge" is the report's gloss and was not confirmed.
- Lines 135 to 137, Alfieri et al. 2011, d = -0.38 and d = +0.30. Confirmed via search only: "The first set of results
  favored explicit instruction over unassisted discovery-based instruction (d = -0.38) ... The second set of analyses
  favored enhanced discovery-based instruction over other types of instruction (d = 0.30)", from a sample of 164 studies
  ([paper PDF](https://www.fisme.science.uu.nl/publicaties/literatuur/2011_alfieri_discovery_learning.pdf), not opened).
- Lines 143 to 144, learner control g = 0.05, 18 studies. Confirmed via search only, still second-hand: 18 studies from
  1996 to 2012, effect "almost zero (g = 0.05)"
  ([Education Week on Karich, Burns and Maki 2014](https://edweek.org/leadership/review-casts-doubt-on-importance-of-learner-control-in-computerized-instruction/2014/05)).
  The report's "[M, via press report]" tag is accurate.
- Lines 189 to 191, Höffler and Leutner 2007, d = 0.37. Confirmed via search only, with a wording caution. The value
  0.37 is quoted by later papers. The paper's own abstract calls it "a medium-sized overall advantage of instructional
  animations over static pictures" (26 studies, 76 comparisons), while later authors call it small or small to medium.
  The report's "is small" is a defensible reading by Cohen's benchmarks but is not the authors' word; "modest" avoids
  the conflict.
- Line 321, signaling d = 0.38. Confirmed via search only (abstract quoted from the
  [record at WSU](https://rex.libraries.wsu.edu/esploro/outputs/journalArticle/A-meta-analysis-of-signaling-principle-in/99900601052901842)):
  "signaling is associated with increased learning outcomes (d = .38, p < .01)". The paper is Alpizar, Adesope and Wong
  2020, Educational Technology Research and Development 68(5); the report could name it in place of "meta-analysis
  record".

### WCAG

- Lines 375 to 376, "The 44-pixel target ... is WCAG's AAA figure; 24 pixels is the AA minimum". Confirmed from primary.
  [Understanding SC 2.5.8](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum): "Target Size (Minimum)
  (Level AA) ... The size of the target for pointer inputs is at least 24 by 24 CSS pixels, except when: ...".
  [Understanding SC 2.5.5](https://www.w3.org/WAI/WCAG22/Understanding/target-size-enhanced): "Target Size (Enhanced)
  (Level AAA) ... at least 44 by 44 CSS pixels". The link at line 376 is labelled SC 2.5.8 and supports only the 24 px
  half; the 44 px half needs the 2.5.5 page.
- Lines 390 to 392, "WCAG 2.2 SC 2.5.7 requires a single-pointer alternative to any drag". Confirmed from primary, with
  two exceptions the report omits.
  [Understanding SC 2.5.7](https://www.w3.org/WAI/WCAG22/Understanding/dragging-movements): "Dragging Movements (Level
  AA) ... All functionality that uses a dragging movement for operation can be achieved by a single pointer without
  dragging, unless dragging is essential or the functionality is determined by the user agent and not modified by the
  author." [What's New in WCAG 2.2](https://www.w3.org/WAI/standards-guidelines/wcag/new-in-22/) lists both 2.5.7 and
  2.5.8 as new AA criteria.

## New, materially useful facts

- A sourced sample size for the watched-minute test.
  [Adams et al. 2008, Part I](https://phet.colorado.edu/publications/archive/PhET%20interview%20Paper%20Part%20I.htm):
  "the interface problems that arose in interviews were problems for most if not all of the interview subjects. In fact,
  when six students were interviewed on a single simulation, the last two interviews very rarely provided new useful
  information regarding interface design." Four people per exhibit is therefore a defensible number for interface and
  caption problems. The same passage says responses on conceptual issues "were more varied", so four is enough to find a
  confusing caption and not enough to show an exhibit teaches.
- How PhET runs the interview, which is the protocol recommendation 5 describes.
  [Adams, Paulson and Wieman 2008](https://phet.colorado.edu/web-pages/publications/PERC_Interview_Guidance.pdf): "The
  student is not asked for their opinion or feedback on the simulation during these interviews, only to think out-loud
  as they explore." Podolefsky et al.: apart from think-aloud reminders "the interviewer is quiet through most of the
  interview". Part I adds that interviewees are chosen who "have not yet received formal instruction on the ideas
  covered by the simulation", and that new volunteers are recruited after a major revision so that first use is what is
  observed.
- Watching without interacting did not produce sense-making. Part I: "if the simulation simply demonstrates the motion
  of an object, students rarely develop new ideas or insights ... Students engage in exploration and sense-making only
  after they begin to interact with the simulation. This finding suggests that the educational value of animations
  without interactivity is quite limited." This is direct support for the report's heading at line 57 from a second
  research group, and a caution for recommendation 6's idle self-demonstration: it is a hook, not a lesson.
- "Performance mode". Part I: "The more the students believe they know, the less they engage with the simulation".
  Students who had seen a simulation before "rushed through it, and never really effectively engaged". Relevant to the
  working-developer half of the audience and to the prediction prompt, whose job is to show such a visitor that they do
  not already know.
- Distracting fun. Part I: "there is a fine line between a fun simulation that stimulates learning and fun features of a
  simulation that distract the student from learning", with the example of a firefighting dog students clicked
  repeatedly to count dogs. Supports the coherence point at the report's Mayer passages.
- A legend fixed a labelling problem in one PhET sim. Part I, on Nuclear Physics: "a small legend that included a
  thumbnail of the nuclei with the label Uranium 235 beside it was added to the top of the control panel", after which
  students used the correct terms. A small, primary, on-topic data point for recommendation 8 (a legend on the Lens).
- Disabled controls are read as meaningful. Part I: "disabling controls for non-physical reasons can lead to incorrect
  ideas because students attribute meaning to the ability to manipulate controls." Relevant to any exhibit that greys
  out a control on the fallback tier.
- Prediction questions in PhET's own protocol. Part I's interviews were structured either with "prediction-type
  conceptual questions (where the student describes their understanding of an idea/concept before seeing the
  simulation)" which the student may then revise, or with free exploration. The guidance paper reports that with driving
  questions "about half of the interviewees spontaneously revise their answers ... while the other half appear to have
  forgotten the questions." That is a reason to keep the visitor's guess on screen, as recommendation 1 already says.
- SC 2.5.7's definition of a drag.
  [Understanding SC 2.5.7](https://www.w3.org/WAI/WCAG22/Understanding/dragging-movements): a dragging movement is "an
  operation where the pointer engages with an element on the down-event and the element (or a representation of its
  position) follows the pointer until an up-event". A Lens that follows a hovering mouse is not a drag by this
  definition; a Lens moved by a held finger is. Tap-to-place satisfies the criterion in both cases, so the
  recommendation is unchanged, but the gap exists on touch, not on desktop hover. Camera orbit by drag is in scope too
  unless it is judged essential or has button or key alternatives; the report does not mention it.
- SC 2.5.8's spacing exception. An undersized target passes if a 24 CSS px circle centred on it intersects no other
  target's circle, and the criterion "is scoped to all pointer input modalities – not just touch", which is why it is
  smaller than touch guidance. Keeping the skill's 44 px for touch is consistent with that.
- PhET's scale by 2013: 125 simulations and over 600 interviews (Podolefsky et al.), up from 60 simulations and 200
  interviews in 2008.

## Still unverified after this pass

- Effect sizes, sample and platform for Kim, Reinecke and Hullman (line 64); interaction rates by device for Conlen,
  Kale and Heer (line 269). Both need `idl.cs.washington.edu`.
- Crouch et al.'s 82% and the explanation rates behind "about 30%" (lines 61 and 88). The slides or the American Journal
  of Physics paper need to be opened; `materials.physics.swarthmore.edu` was not on the allowed list and was not tried.
- Allen's "about a minute" in her own text (line 98); seen only as a search quotation of a third-party copy.
- Every effect size marked "via search only" above was matched to an abstract quoted by a search engine, not to a page
  that was opened.
