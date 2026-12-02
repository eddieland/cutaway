# Make visitors predict before they break it

Cutaway already has the structure the research favours (a hook, a contrast, an explanation last, one idea, a number that
moves), and the largest gap is that the visitor never commits to anything: the lesson is watch, do the named thing, read
the next caption. The best measured evidence the researchers found says a demonstration that is only watched gives
little or no gain in understanding: in the one direct study, students who watched predicted the outcome slightly better
than students who saw no demonstration and explained it no better, while those who predicted first did better. A
committed guess before the reveal, a single-difference contrast and a principle stated straight after it each carry a
medium effect. Three cheap changes follow, and all three reuse machinery that exists: ask for one guess of the headline
number before the break-it switch, move the break-it into the first minute with its principle caption directly behind
it, and give the Play beat a counter target where it now has only sliders. The second gap is that nothing tells you
whether a stranger understood anything, which is the roadmap's own test of success; a silent one-minute watched session
per exhibit answers that sooner than any analytics. On future exhibits, the catalogue sits almost entirely where no
interactive explanation exists on the web, and the next additions that reuse built instruments are shadow maps, mip
aliasing, overdraw and depth precision, followed by a new simulation wing (fixed timestep, then netcode). Read all of
this with one caution. The first draft was written while network policy blocked nearly every primary page. The allowlist
was then widened and three verification passes read primary pages for the claims they list; this revision applies their
corrections. Many effect sizes are still confirmed only from an abstract or a search engine's quotation of one, some
hosts remain blocked, and every effect size comes from classrooms and labs, never from adults on phones in a
three-minute exhibit. Pull request 27, open and unmerged as this is revised, builds two more exhibits and the gallery's
clips; a section near the end says which statements here it overtakes. Nothing recommended here needs a dependency.

## How much weight each claim can bear

The first draft of this report was written while network policy blocked nearly every primary page, so every external
claim in it had been seen only as a search-result summary or an abstract. The allowlist was then widened, and three
verification passes read primary pages for the claims they list. Their records sit beside the research notes in
`research_notes/Teaching tools for Cutaway exhibits/`: `verification_learning_science.md`,
`verification_explorables_and_museum.md` and `verification_engines_and_references.md`. Each gives a verdict and the
source's own words for every claim it checked, and this revision applies their corrections. A claim now stands at one of
three levels.

**Confirmed from a primary page.** The page or document was read. This covers PhET's interview practice and its findings
on guidance; the Fidyll and learning-dashboard papers; the WCAG criteria; Case's, Tse's, Patel's and Matuschak's wording
and the two Distill essays; the Going APE evaluation, McNamara's and Thompson and Bitgood's papers, Serrell's article
and the Gutwill interview; Hoober's and NN/g's figures; the engine conventions in Epic's, Unity's (2022.3), Godot's and
Cesium's documentation; and Gambetta's articles and the Red Blob Games pages. Three references whose sites are blocked
(WebGPU Fundamentals, Fix Your Timestep and Forsyth's blog) were read from their authors' source repositories.

**Confirmed from an abstract or a search quotation only.** The abstract was read on a record page, or a search engine
quoted it and no page was opened. This covers the meta-analytic effect sizes, Crouch's figures in part, Kim et al.,
Conlen et al., the inquiry-games study and Allen's "about a minute". These carry "abstract" or "via search" inside the
tag.

**Not rechecked, or still unverified.** A claim that carries no such qualifier and is not named in a verification file
stands as it did in the first draft: seen as a search-result summary or an abstract, never read in full. The limits
section lists what could not be confirmed and which hosts remain blocked.

Five tags carry the labelling through. **[M]** is measured evidence: a study, a meta-analysis, an evaluation report or a
logged number. **[T]** is practitioner testimony: what an author or designer says works. **[S]** is a standard or
platform document. **[I]** is an inference, by the researchers or by this report, that no source states. **[R]** marks a
claim given from the researchers' recall, with a URL that was not opened; treat names, colours and numbers under it as
pointers to check. Claims about the repository cite `path:line` from the internal audit (Part A of the audit notes),
which read source and docs at head `9c440e3` and ran nothing. That head predates pull request 27, so the audit's counts
describe 30 live exhibits.

Sizes are rough. **Small** is a change in one place or a script edit across exhibits. **Medium** is a change to `core`,
`kit` or `shell` that several exhibits then adopt. **Large** is a new subsystem, or anything that needs a decision and a
phone before it can be called done.

## Ten changes, ranked by evidence and cost

The ranking weighs the strength of the evidence against the size of the change. Rows 1 to 4 are the teaching loop
itself; rows 5 and 9 are how you find out whether it works; the rest remove known obstacles.

| #   | Recommendation                                                                                                                       | What the audit found                                                                                                                                    | Evidence                                                                                                                                                                                                                                                              | Strength                                                                                           | Size                             |
| --- | ------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- | -------------------------------- |
| 1   | One unscored guess of the headline number before the break-it switch, with the guess left on screen beside the measured value        | A step has only `caption`, `gate`, `enter` (`packages/core/src/lesson.ts:4-14`); no step can take an answer                                             | Watched demos gave little or no gain in understanding, predicted ones more [M, via search]; prequestions g = 0.54 on the asked item only [M, via search]; predict-and-explain helped recall of data [M, abstract]; "Place Your Bets!" pattern [T]                     | Strongest in this report; all from classrooms or crowdsourced studies, none on phones              | Medium                           |
| 2   | Put the break-it inside the first minute and its principle caption directly after the first toggle                                   | The audit counts 19 of 30 scripts whose last step is gated on the break-it; nothing follows it                                                          | Every exhibit's median visit was under 80 s in one museum evaluation [M]; "about a minute" is typical [M, quoted via search]; case comparison d = 0.50 with "principle presented" a moderator [M, via search]                                                         | Good on direction; dwell figures are from museum floors                                            | Small                            |
| 3   | Give Play one goal: a counter target checked by a range, shown after the last caption                                                | Gates are booleans or thresholds; `next()` returns false at the end and nothing happens (`packages/core/src/lesson.ts:57-67`)                           | Unassisted discovery d = -0.38, guided d = +0.30 [M, via search]; "minimal but nonzero guidance" gave the most engaged exploration [M, interviews]; open-ended exhibits held a mean of 132 s against 51 s [M]; goal-state games [T]                                   | Good for "sandbox alone loses"; the specific mechanic is testimony                                 | Medium                           |
| 4   | "Builds on" and "next" as catalogue data; one onward link in the chrome and at the lesson's end; a short default path in the gallery | `ExhibitMeta` has no such field (`packages/kit/src/catalogue.ts:7-19`); the chrome leads only back and to Source (`packages/shell/src/chrome.ts:13-29`) | Visitors hop and skip most elements [M, summary]; learner control of sequence g = 0.05 [M]; overload hits newcomers with no prior preference [M, contested]                                                                                                           | Moderate; evidence for maps and progress displays is weak, so keep it to links                     | Small                            |
| 5   | Watch one person use each exhibit cold for a minute, then ask "what was that showing you?"; rewrite captions from that               | Every `lesson.ts` is an agent's first draft; "hook lands in ten seconds" is checked by no tool (`docs/EXHIBITS.md:82`)                                  | PhET tests each simulation with four to six think-aloud interviews, and the last two rarely add interface findings [M]; museums decide on a first prototype from 10 to 15 observed visitors [T]; feeling of learning misleads [M]                                     | Good; the method is standard practice and the sample sizes are sourced                             | Small, human                     |
| 6   | The reveal performs itself if nothing is touched, and stops on touch; the first frame shows something touchable                      | E02 already plays its own reveal as hero (`apps/lab/src/registry.ts:45-51`); no step uses `enter`                                                       | About 85% did not click a prominent button in two news graphics [M, narrow, via search]; "If you make a tooltip or rollover, assume no one will ever see it" [T]; interaction blindness [M, summary]; animation without interaction has limited value [M, interviews] | Moderate; the pattern itself is untested, and a reveal that plays itself is a hook, not the lesson | Medium                           |
| 7   | Reduced motion reaching the canvas, a non-drag way to place the Lens, and a text state line fed by the HUD                           | No `matchMedia` in `packages`, `apps` or `exhibits`; the CSS rule covers DOM only (`packages/shell/src/style.css:1732-1737`)                            | WCAG 2.2 SC 2.5.7 and 2.5.8 (AA), SC 2.2.2 (A), SC 2.3.3 (AAA) [S]                                                                                                                                                                                                    | Normative, not empirical                                                                           | Small to medium                  |
| 8   | A legend on the Lens itself, and captions and counters that light up what they refer to                                              | The docs define 21 colour rows, the gallery shows four, an exhibit shows none (`docs/EXHIBITS.md:37-60`, `packages/shell/src/gallery.ts:51-56`)         | Signaling d = 0.38 [M, via search]; linked text and figure raised engagement, n = 180 [M]; Unreal's documented colour key and on-screen scale [S]; forum confusion over engine colours [M, anecdotal]                                                                 | Moderate                                                                                           | Small (legend), medium (linking) |
| 9   | Count behaviours, not page views: first touch, break-it toggled, furthest step, onward or exit                                       | Page views only; D33 defers custom events (`docs/DECISIONS.md:832-857`)                                                                                 | A field study of 50,000 sessions starts from the premise that standard analytics are too coarse to see reading behaviour [M, abstract]; holding time alone is a weak proxy [T]                                                                                        | Moderate; reopens D33 on its own stated condition                                                  | Medium, plus a decision          |
| 10  | Let the capture harness walk a lesson end to end, tap in the canvas, and render shots through a colour-deficiency simulation         | The harness cannot tap in the canvas, so E21, E22, E41, E52 and E55 gates are never exercised (`docs/ROADMAP.md:380-382`)                               | No external evidence; follows from the audit and from the unmeasured palette [I]                                                                                                                                                                                      | Inference only                                                                                     | Medium                           |

Several ideas the notes raise are deliberately absent from this list because the evidence is against them or a decision
already rejected them; they are named where they arise below.

## Exhibits: the visitor watches where the evidence says to commit

### A demonstration that is only watched is the weakest condition measured

The most direct study is Crouch, Fagen, Callan and Mazur (2004). Physics students who only watched a demonstration
predicted its outcome slightly better than students who never saw it and, by the first draft's reading, explained it no
better, while those who predicted first did better still: correct-outcome rates were **61% (no demonstration, N = 297),
70% (observe, N = 220) and 77% (predict, N = 179)** in a search summary of the group's slides [M, via search]
([slides](https://materials.physics.swarthmore.edu/wp-content/uploads/2012/07/BCCEAug06final.pdf)). The first draft also
gave 82% for students who discussed; verification could not re-find that row. A second research group reached the same
view from interviews: PhET found that when a simulation simply demonstrates motion "students rarely develop new ideas or
insights", and wrote that "the educational value of animations without interactivity is quite limited" [M, interviews]
([Adams et al. 2008](https://phet.colorado.edu/publications/archive/PhET%20interview%20Paper%20Part%20I.htm)). A
preregistered meta-analysis of prequestions puts the benefit at **g = 0.54 on the material asked about and g = 0.04 on
everything else** [M, via search] ([St. Hilaire, Chan and Ahn](https://doi.org/10.3758/s13423-023-02353-8)), and a CHI
2017 study found that people prompted to predict data and explain the gap did better than controls on recall and
comprehension [M, abstract; effect sizes not seen]
([Kim, Reinecke and Hullman](https://idl.uw.edu/papers/explaining-the-gap)). At an Exploratorium exhibit, an open
question on the label raised the share of time visitors spent in metacognitive talk from **13% to 43%** [M, via summary]
([summary](https://eepro.naaee.org/research/eeresearch/using-open-ended-questions-exhibit-labels-enhance-visitor-metacognition)).
The practitioners agree: Nicky Case names the pattern "Place Your Bets!" and scopes it to topics with a clear right or
wrong answer [T] ([post](https://blog.ncase.me/explorable-explanations-4-more-design-patterns/)), and Brilliant has
learners attempt before being told [T]
([Brilliant](https://brilliant.org/resources/choosing-brilliant/how-brilliant-teaches-math/)). Case's own three steps
put the same things in the same order: start with a question the reader has been made to care about, give a concrete
experience before any abstraction, and end with a sandbox for the reader's own questions [T]
([How I Make Explorable Explanations](https://blog.ncase.me/how-i-make-an-explorable-explanation/)).

Cutaway applies this loop to its author and not to its visitor. The roadmap's Predict, Build, Measure, Explain is for
the human (`docs/ROADMAP.md:14-27`); the visitor's lesson has no predict step, and `LessonStep` cannot hold one
(`packages/core/src/lesson.ts:4-14`). The notes converge on the same design, which is the researchers' inference from
the studies above [I]: one question, about the exhibit's single idea, asked after the wordless hook and before the
break-it; answered by a gesture and never by typing; the visitor's number left on screen beside the measured one, in the
same units; no score, no gate, skippable. That last condition has first-hand support: Matuschak's test readers of a
non-technical text with embedded review prompts described the prompts as "school homework" and "stressful" [T]
([lessons note](https://notes.andymatuschak.org/zG29usta2L9LLjkVbnvCzcV)). So does leaving the guess on screen: in
PhET's interviews with driving questions about half the students revised their answers unprompted, while the other half
"appear to have forgotten the questions" [M, interviews]
([Adams, Paulson and Wieman 2008](https://phet.colorado.edu/web-pages/publications/PERC_Interview_Guidance.pdf)). A
wrong guess is the useful case, since pretesting benefits persist when the guess is wrong [M]
([Psychological Research 2024](https://link.springer.com/article/10.1007/s00426-024-02042-8)), and the reveal must
answer the guess within seconds, because the benefit runs on surprise at the feedback [M]
([Brod 2021](https://www.ncbi.nlm.nih.gov/pmc/articles/PMC8642250/)).

Three limits keep this honest. The effect is narrow, so the question has to be about the headline number and nothing
else. It is largest where intuition is wrong [M]
([Brod and colleagues 2022](https://www.deutsche-digitale-bibliothek.de/item/J2OSLMPFZT4RYAP4JQ6HI2HP4UE3JF2H?lang=en)),
which argues for piloting in the exhibits whose break-it contradicts a common belief (E01, where calls and not triangles
cost; E05, where most of what is in view is hidden; E04's flat line) before touching the rest. And even with prediction
only about 30% of Crouch's students gave a fully correct explanation (a figure from the first draft that verification
could not re-find), so the guess improves memory of what happens more than why; the Explain captions still do work. Two
project rules bear on the design. The question occupies one of the five captions and its twelve words, so one existing
caption goes. And the guess must stay in the world to satisfy hard rule 11 and the reasoning of D34: the HUD headline is
the natural place, since it is already "the number that would be absurd without the technique"
(`packages/shell/src/hud.ts:23-42`). The human's Prediction in `NOTES.md` is untouched by this; it remains the human's
alone under hard rule 8, though showing it beside the visitor's guess, once written, would be a worked example of being
wrong [I].

### The break-it switch arrives after most visitors have left

Museum figures put a single exhibit at about a minute of a visitor's time. The primary figure is the Exploratorium's
Going APE evaluation: across its nine exhibits every per-exhibit median was under 80 seconds, and the six non-APE
(planned-discovery) exhibits held visitors for a mean of **51 s** and a median of 49 s (n = 77) [M]
([Going APE Phase 1](https://informalscience.org/wp-content/uploads/2019/02/report_153.pdf)). Allen's own phrase for an
exhibit element, "typically engaging visitors for about a minute at our museum", and a later observational study's mean
of 62.5 s were seen as search quotations [M, quoted via search]
([Allen 2004](https://informalscience.org/research/designs-learning-studying-science-museum-exhibits-do-more-entertain),
[observational study](https://informalscience.org/how-do-children-engage-stem-museum-exhibits-results-large-observational-study/)),
and a CHI 2020 paper cites two minutes or less even for a successful exhibit [M, as cited]
([Roberts et al.](https://tidal.northwestern.edu/media/files/pubs/pn4758-robertsA.pdf)). The researchers judge that a
phone visitor arriving from a link stays for less than a museum visitor who has paid and travelled [I]. Against that,
the audit finds the break-it gated on the final step in 19 of 30 scripts, and roughly 95 of the 150 captions carry a
gate of their own. The contrast the whole exhibit exists to show is therefore the part a one-minute visitor is least
likely to reach.

The learning research says the contrast should come early and the principle should follow it at once. Comparing cases
beat single-case instruction at **d = 0.50** across 57 experiments, with the presentation of a principle among the
reliable moderators and "providing principles after the comparisons" associated with greater learning [M, via search]
([Alfieri, Nokes-Malach and Schunn 2013](https://www.lrdc.pitt.edu/Schunn/papers/ContrastingCasesMeta-AlfieriEtAl2013.pdf)),
and problem-solving before instruction beat the reverse at **g = 0.36** across 53 studies, more when the consolidation
step was done faithfully [M, via search] ([Sinha and Kapur 2021](https://ouci.dntb.gov.ua/works/4KnMgZq7)). This
supports the five beats as written, with explanation last; it argues only against the scripts' current habit of spending
four captions before the switch. A workable allocation, which is an inference from the label and inquiry studies and not
a tested recipe [I], is: what to notice; the prediction question; break it; the mechanism in one sentence; a goal or the
next exhibit. The researchers also note that a break-it is a contrasting case and not productive failure proper, since
the system fails on the visitor's behalf, so the 0.50 figure transfers more directly than the productive-failure one,
and no study of "ablation" demonstrations in software teaching was found.

One property of the switch deserves a check across the 30 exhibits. A contrast teaches when the cases differ in the one
feature that matters [T]
([Stanford AAA Lab](https://aaalab.stanford.edu/research/inventive-learning/contrasting-cases/)), and the
Exploratorium's "five pitfalls" paper lists options that invite visitors to disrupt the phenomenon as a way
multi-control exhibits fail [M, abstract only]
([reproduction](https://erjunwangblog.blogspot.com/2021/03/designing-with-multiple-interactives.html)). The difference
between a lesson and that pitfall is that the break is reversible in one tap and changes nothing else. Exhibits with two
or three break-it switches (E05, E06, E12, E13, E51) and E40 with seven are where equal salience is most at risk; the
same paper's remedy is a hierarchy, one primary control at a time.

### Play has constraints and no goal

The Play beat is specified as "one or two sliders" (`docs/EXHIBITS.md:10-18`). The discovery-learning meta-analysis is
blunt about that condition: unassisted discovery lost to explicit instruction at **d = -0.38**, while discovery with
feedback, scaffolding or elicited explanation beat other instruction at **d = +0.30** [M, via search]
([Alfieri et al. 2011](https://www.fisme.science.uu.nl/publicaties/literatuur/2011_alfieri_discovery_learning.pdf)), and
a synthesis of 72 studies found that the need for guidance does not fall with age [M]
([Lazonder and Harmsen 2016](https://research.utwente.nl/en/publications/supporting-inquiry-learning-a-meta-analysis/)).
The assumption that developers will explore unaided is not supported. PhET's interviews say how much guidance is enough:
"minimal but nonzero". One or two open driving questions made students explore fewer features and go deeper into them; a
list of specific questions confined them to each answer, after which "they wait for the next question"; step-by-step
directions left "no engaged exploration"; and no guidance at all failed where a simulation was complicated or
intimidating [M, an interview study of about 250 interviews, with no effect size]
([Adams, Paulson and Wieman 2008](https://phet.colorado.edu/web-pages/publications/PERC_Interview_Guidance.pdf)). A
single counter target sits at the driving-question level, and a list of sub-steps would sit at the level that ended
exploration [I]. At the same time the Exploratorium's open-ended (APE) exhibits held visitors for a mean of **132 s
against 51 s**, medians 108 s against 49 s, n = 73 and 77, three exhibits against six [M]
([Going APE Phase 1](https://informalscience.org/wp-content/uploads/2019/02/report_153.pdf)), though the evaluation adds
that the longer engagements "occurred only in a few cases". So Play is where the second minute comes from; and more
controls do not help, since learner control has a near-zero average effect on achievement (**g = 0.05**, 18 studies) [M,
via press report]
([Education Week](https://edweek.org/leadership/review-casts-doubt-on-importance-of-learner-control-in-computerized-instruction/2014/05)).

The guidance that fits Cutaway is a goal the world can check. Learn Git Branching, Flexbox Froggy and NandGame [R for
NandGame] show a target state and let the learner know they are done without a quiz [T]
([Learn Git Branching](https://learngitbranching.js.org/generatedDocs/levels.html)); Human Resource Machine adds
optional size and speed challenges per level [T] ([Wikipedia](https://en.wikipedia.org/wiki/Human_Resource_Machine)). A
goal of the form "get draw calls under 50 without losing a visible tree" or "find a camera angle where culling saves
nothing" is a counter range, which is how gates and capture checks already work, and the frame strip already draws a
budget line (`packages/shell/src/hud.ts:44-49`). It also gives the lesson the ending it lacks. Two cautions come from
the same body of testimony. Turing Complete players complain that collapsing gates, delay and ticks into one score hides
the trade-off the game teaches [T]
([Steam discussion](https://steamcommunity.com/app/1444480/discussions/0/4038104984934591499)), so a goal should name
one counter. And the Zachtronics histogram of other players' solutions, attractive as it is, needs a server and stored
solutions; Cutaway is a static site with a no-hidden-state rule (D9) and page-view analytics (D33), so a fixed, authored
par fits and a live distribution does not. The designer's own reasoning for histograms could not be confirmed in this
research. Case's testimony supports both the goal and its place at the end: his "Puzzle It Out" pattern makes players
"prove they actually understand the underlying ideas before they can move on", and he puts the full sandbox last because
readers thrown in at the deep end "could drown" [T] (Case's blog, as quoted in the verification record, which does not
name the post).

Under YAGNI the goal belongs first in the exhibits whose Play already has more than one interesting setting (E03's leaf
size, E06's allowed error, E12's sliders, E41, which is already a game), since open-endedness was one of only two
exhibit traits that explained holding time in a 61-exhibit tracking study [M]
([Sandifer 2003](https://tigerweb.towson.edu/csandife/jrst2003.pdf)).

### What the exhibits already get right, and should not trade away

The graphics survey found that the strongest teaching resources share three moves (the diagram is the live algorithm,
one parameter moves one thing, the failure appears before the fix) and that no resource it knows combines a live 3D
scene, a cost counter and an off switch for an engine-scale technique [I, from a limited search]. Break it with a live
cost number is therefore both the best-supported beat and the most distinctive one. The observer view targets the one
documented difficulty in graphics learning, weak spatial models of transformations [M]
([Suselo, Wunsche and Luxton-Reilly 2022](https://www.scitepress.org/Papers/2022/110031/110031.pdf)), and "three is the
canvas, not the lesson" matches the one graphics-teaching result found, that students learned rendering APIs better
after an API-free introduction to the pipeline [M]
([Eurographics Education 2018](https://diglib7.eg.org/bitstream/handle/10.2312/eged20181007/047-050.pdf)).
Freeze-and-fly-out and per-tile error labels have professional precedents in Unreal's `FreezeRendering` and Cesium's
Freeze Frame and geometric-error labels [S]
([Unreal](https://dev.epicgames.com/documentation/en-us/unreal-engine/visibility-and-occlusion-culling-in-unreal-engine),
[Cesium](https://cesium.com/learn/cesiumjs/ref-doc/Cesium3DTilesInspectorViewModel.html)). Stepped captions are the
better-evidenced layout among readers in a study: a slideshow gave better comprehension than vertical scroll with 180
participants [M] ([Zhi, Ottley and Metoyer 2019](https://diglib.eg.org/handle/10.1111/cgf13719)), and segmenting has
small-to-medium positive effects across 56 investigations [M]
([Rey et al. 2019](https://is.mpg.de/publications/rey2018segmenting)). Practice at the New York Times points the other
way, and the tension should be stated and not hidden: Archie Tse's 2016 slides list steppers, tabs and sliders among the
things the Times stopped building, because "readers weren't getting to all of the content" and "just want to scroll" [T]
([Tse's slides](https://github.com/archietse/malofiej-2016/blob/master/tse-malofiej-2016-slides.pdf)). The two measure
different things, comprehension in a study against reach among news readers, so neither cancels the other. This report
still recommends keeping the stepper, and takes Tse's objection as the reason for recommendations 2 and 6: put what
matters where a visitor who never presses Next still meets it. Where interactive prior art exists (Red Blob Games for
E21, E51 and E58, pages opened; 0 FPS for E52 and E53 and Stålberg's demo for E56, both [R]), the exhibit has to add
what the prior art lacks: 3D, scale, a cost number and the switch.

One warning cuts across all of it. Students in active classes learned more and rated their learning lower [M]
([Deslauriers et al. 2019](https://pubmed.ncbi.nlm.nih.gov/31484770/)), and the average advantage of animation over
static pictures is modest (**d = 0.37**, which its authors call medium-sized) [M, via search]
([Höffler and Leutner 2007](https://wikicap.ulb.be/images/e/ef/Hoffler_Leutner_2007.pdf)). A scene at 60 fps with a
satisfying toggle produces a strong feeling of understanding that is not evidence of any. "That was cool" and dwell time
say the hook works; they say nothing about the lesson.

## Infrastructure: a lesson engine that can ask, stage and finish

### Three small extensions to `LessonStep` cover most of the teaching changes

The engine is an index into a flat array of at most five steps (`packages/core/src/lesson.ts:16-32`, `:57-84`).
Recommendations 1 to 3 need three things of it: a step that takes a number and remembers it for the session, a terminal
state after the last step, and a goal expressed as a counter range. None needs branching, which no source in the notes
argues for. The existing `enter` hook, described as "camera cue or state change, run each time the step becomes current"
and used by no exhibit, is the cheapest lever in the codebase: with it a step can stage the scene it talks about, a deep
link to `step=3` restores a staged view instead of a caption over whatever the URL held, and a lesson becomes a list of
states. That last idea has measured backing in authoring research, where one narrative source compiled to a static
article, a slideshow and a scroller needed 82 to 90% less non-narrative markup than writing the three by hand in Idyll
(33 to 82% less against a single format; three examples, measured by the tool's authors) [M]
([Fidyll](https://arxiv.org/abs/2205.09858)). For Cutaway the same step data could drive the stepper, the idle
self-demonstration of recommendation 6 and the capture walk of recommendation 10. That is three users, which clears the
YAGNI bar; a general tour compiler does not, and E40's tour should stay its own code until a second tour exists.

The audit notes two behaviours worth deciding rather than discovering. `goTo` bypasses gates, so a shared URL can land
past a gate (`packages/core/src/lesson.ts:77-84`); that is consistent with D9 and harmless if steps stage themselves.
And gates advance inside the fixed-step loop, so a visitor who pauses and then satisfies a gate sees Next enable but no
advance until time runs (`packages/kit/src/mount.ts:466-470`, the audit's inference from reading, not a reproduced bug).
Since a live scene is transient information and the caption's referent can leave the screen before the caption is read,
the researchers suggest holding the referent highlighted or slowing the simulation while a new caption is current [I];
the quarter-speed control already exists (`packages/kit/src/mount.ts:324-338`).

### The catalogue should carry the order the roadmap already states

The roadmap's build-order rationale, that the break-it of every GPU exhibit is the CPU exhibit before it, appears
nowhere in the app (`docs/ROADMAP.md:44-47`). Captions say "as E02 did" and "E12's conveyor" with no link, and the only
in-app routes between exhibits are the tour's chapter cards. Two fields on `ExhibitMeta`, what an exhibit builds on and
what to open next, would let the chrome and the lesson's end state offer a single onward step, serve the deep-linked
arrival who has never seen E00, and express the prerequisite chains of the proposed exhibits below. The evidence for
this is indirect but consistent. Teaching names and tools before they are needed is Mayer's pre-training principle [M,
secondary handout]
([Mayer handout](https://www.unh.edu/teaching-learning-resource-hub/sites/default/files/media/2023-06/itow-research-based-principles-for-designing-multimedia-instruction-mayer.pdf));
a recommended next step costs nothing because learner control of sequence barely moves achievement; and visitors move
quickly from one exhibit to the next as a matter of course [M, secondary]
([SRCD slides](https://lifeonearth.seas.harvard.edu/sites/projects.iq.harvard.edu/files/lifeonearth/files/srcd-informal-learn-evans-final.pdf)).
The catalogue also holds one inconsistency the fields would expose: E15 is filed under Streaming and described as the
finale of the Worlds wing (`packages/kit/src/catalogue.ts:165-174`).

What the evidence does not support is a progress map. A review of 38 studies of learning analytics dashboards found no
evidence that they improve achievement, and a substantial effect only on participation [M]
([Kaliisa et al.](https://arxiv.org/abs/2312.15042)), a longitudinal classroom study found badges and a leaderboard
lowered intrinsic motivation and exam scores [M, via citing papers]
([mapping study](https://arxiv.org/pdf/2305.08346.pdf)), and Quantum Country's own data show the limits of scheduled
review even for a committed audience: in the first half of 2019, 29% of readers who finished the in-text questions went
on to finish the one-month level [M, from the note's title; the page behind it did not load], and Matuschak later wrote,
in a letter to his supporters, that the design "works much less well" outside primers in established technical fields,
and called the original medium "implicitly authoritarian in premise" [T]
([working note](https://notes.andymatuschak.org/zt1TyUANyt84UkQVBJjWEGZ3JUd2HP92r65),
[reader-control note](https://notes.andymatuschak.org/z3XqmAYKcD411jZgBik9oyXgcrarXycADWVeh)). These notes are
Matuschak's alone. Badges, points, streaks, leaderboards, accounts and scheduled review are all recommended against. A
quiet "seen" mark on a gallery card is harmless by that evidence, but it would be the first visitor state in browser
storage (the only `localStorage` use today is the device pass, `apps/lab/src/pass.ts:138-148`) and it sits uneasily with
D9's "no hidden state"; without evidence that it teaches, it does not earn the exception. The retrieval benefit that
spaced repetition chases is available structurally and free: a later exhibit that opens on an earlier exhibit's counter
or colour is a recall test [I], and the shared visual language makes every exhibit one.

### Evaluation: one watched minute beats a month of page views

The roadmap's capstone test is that a stranger can "be impressed in ten seconds, and understand something after two
minutes" (`docs/ROADMAP.md:352-353`), and the audit's plainest finding is that this has no instrument. The cheapest one
is borrowed from museums and from PhET. PhET's design guidelines were drawn from more than 200 think-aloud interviews by
2008 and over 600 by 2013, and each simulation is tested with four to six [M]
([Adams et al. 2008](https://phet.colorado.edu/publications/archive/PhET%20interview%20Paper%20Part%20I.htm),
[Podolefsky, Moore and Perkins](https://arxiv.org/abs/1306.6544),
[PhET research](https://phet.colorado.edu/en/research)); museum formative testing decides from "relatively few" observed
visitors (McNamara gives 10 to 15 for a first prototype) and distinguishes cued tests, where someone is invited to use
the exhibit, from uncued ones [T]
([Visitor-Tested Exhibits](https://informalscience.org/wp-content/uploads/2019/02/VSA-a0a1o6-a_5730.pdf)). A handful of
people answers one question and not the other. PhET reports that when six students were interviewed on one simulation
"the last two interviews very rarely provided new useful information regarding interface design", while responses on
conceptual issues "were more varied" [M]; so four people find a confusing caption, and four do not show that an exhibit
teaches. The Cutaway version is to hand someone a phone with one exhibit open, stay silent for a minute, and ask what it
was showing. PhET's protocol has the same outline: the interviewee has not been taught the topic, is asked only to think
aloud and never for an opinion of the simulation, the interviewer stays quiet, and new volunteers are recruited after a
major revision so that first use is what is observed [M]
([Adams, Paulson and Wieman 2008](https://phet.colorado.edu/web-pages/publications/PERC_Interview_Guidance.pdf)). If the
answer lacks the exhibit's one idea, no counter rescues it. The result fits in one line of the exhibit's `NOTES.md`
outside the two sections that are the human's alone; whether to add a line to the template is the owner's call. The
Outdoor Exploratorium team's caution applies: such findings inform one prototype in one context and should not be
carried from one exhibit to all without re-checking [T]
([report](https://annex.exploratorium.edu/outdoor/research-evaluation.html)).

Counting behaviour is the second instrument, and it reopens D33, which deferred custom events "until something is worth
counting" and names "a custom event is wanted" as its reopen condition. The case for reopening is that something now is:
the one field study found of instrumented interactive articles logged over 50,000 reader sessions across three articles,
and starts from the observation that popular analytics tools give only coarse information about how readers interact
with a page [M, abstract] ([Conlen, Kale and Heer 2019](https://idl.uw.edu/papers/idyll-analytics)); its interaction
rates by device were not retrieved, though a later paper reports that 30 to 50% of those readers were on mobile [M,
second-hand]. The best-known rate is Gregor Aisch's, that about **85% of readers did not click a prominent button** in
two 2015 New York Times graphics [M, via search; the post is on a blocked host]
([Aisch](https://www.vis4.net/blog/in-defense-of-interactive-graphics/)); that figure describes news readers arriving
from a home page, and no number exists for a gallery whose visitors came to play. Distill's review of the form says the
figure "has solidified as a rule-of-thumb" despite later discussion that puts it in context, and that other research
found many readers, "even those on mobile devices", interested in interactivity when it is a core part of an article's
message [T] ([Hohman et al. 2020](https://distill.pub/2020/communicating-with-interactive-articles/)). A minimal event
set maps onto the museum measures [I]: seconds before first touch, break-it toggled and toggled back, furthest lesson
step, and onward navigation against exit, aggregated per exhibit with no identifiers. D33 already rejected the
`@vercel/analytics` package and records that the queue stub can be added without it; whether page views arrive at all is
still unverified by that decision's own account, and should be confirmed first. In development the same counts can go
down the existing report path to `.lab/device.ndjson` (`apps/lab/src/main.ts:90-96`). Holding time by itself is "a good
proxy for engagement" that does not show what is happening in a learner's head, in the words of the Exploratorium's own
researcher [T] ([Gutwill interview](https://informalscience.org/engagement/Josh-Gutwill/)).

### Capture can check more of the lesson than it does

The harness proves what is drawn at named states and cannot tap inside the canvas, so the lessons whose gates need a tap
in the world are never exercised end to end. Three extensions follow from the audit alone and have no external evidence
behind them [I]. First, a lesson walk: drive each script from step 0 to its end by satisfying each gate, which would
catch an unreachable gate and would exercise the prediction and goal steps once they exist. Second, taps at canvas
coordinates, which Playwright's pointer input should allow (why the harness does not do this today was not examined);
D19 rejected a scene-inspection server in favour of the harness, and this stays within that decision. Third, a pass that
renders existing shots through a colour-vision-deficiency transform, which is a fixed matrix per deficiency and needs no
dependency; it would replace the researchers' reasoning about which hues collide with a picture. The device pass needs
no change on this evidence: D41's choice to measure each exhibit in its capture state stands, and the reference iPhone's
features, including `timestamp-query`, are already recorded (`README.md:98`).

## Presentation: fewer words to find, more of the screen that answers back

### Captions: keep the cap, change what the sentences do

The twelve-word, five-caption cap is inside every published guideline the researchers found. An exhibition that capped
labels at 50 words found visitors rated them easier, more interesting and more informative than longer ones [M,
evaluation via an AAM article]
([The Hemingway Effect](https://aam-us.org/wp-content/uploads/2024/03/10_Exhibition_TheHemingwayEffect.pdf)); five
captions are a 60-word label in instalments. The cap is a house rule and not a number from the literature, and nothing
here argues for raising it or for a "learn more" paragraph inside an exhibit. Showing one caption at a time is right for
the same reason: reading time per word falls as word count rises, from 0.19 s a word on a 30-word sign to 0.11 s on a
240-word one in a zoo study [M]
([Thompson and Bitgood](https://informalscience.org/wp-content/uploads/2019/02/VSA-a0a1o0-a_5730.pdf)). The
words-plus-pictures condition is the supported one (Mayer's lab median for the multimedia principle is d = 1.35, a
secondary-source figure from short lab lessons [M]), so "wordless" should describe the hook only.

What can change is the kind of sentence. Most current captions either state a fact or name a control. The inquiry-games
research trained two moves, proposing an action and interpreting a result, and found them learnable in a randomised
comparison against two control conditions, with effect sizes of 0.3 to 0.7 depending on the measure and the
collaborative version doing better than the individual one [M, abstract]
([Gutwill and Allen 2010](https://informalscience.org/?p=61140)). A question on a label raised visitors' own questions
at one exhibit and did nothing at another, the difference being whether the exhibit could answer it [M]
([Hohenstein and Tran 2007](https://www.ssoar.info/ssoar/handle/document/13243)); so a question caption is worth its
slot only where the scene answers it when touched, which is exactly the prediction before a break-it. Since every script
awaits the human's rewrite anyway, these are notes for that rewrite and not a reason for agents to redraft 150 captions.

### Captions and counters should point at their referents

Signaling (highlighting the essential) has a pooled effect of **d = 0.38** [M, via search]
([Alpizar, Adesope and Wong 2020](https://rex.libraries.wsu.edu/esploro/outputs/journalArticle/A-meta-analysis-of-signaling-principle-in/99900601052901842)),
and interactive linking between text and figure significantly raised engagement in the 180-participant study cited above
[M]. Amit Patel's practice is to colour a word in the text like the thing it names in the diagram, with his own caution
that he "used too many colors" and would now colour only the one concept a step explains [T]
([Little Design Things](https://www.redblobgames.com/making-of/little-things/)). Cutaway's caption bar is one fixed line
of text (`packages/shell/src/captions.ts:13-51`) and its counters are numbers. Two additions follow: a caption that says
"red boxes" pulses the red boxes while it is current, and tapping a HUD counter briefly highlights what it counts.
Unity's Frame Debugger carries a "Batch cause" field that gives the reason a draw was not batched with the one before it
[S]
([Unity 2022.3 Frame Debugger](https://docs.unity3d.com/2022.3/Documentation/Manual/frame-debugger-window-event-information.html)),
a feature announced for Unity 5.6 [T, via search]
([Unity blog](https://blog.unity.com/en/technology/how-to-see-why-your-draw-calls-are-not-batched-in-5-6)), and forum
threads show learners asking whether a technique is working more than what it is [M, anecdotal]; a counter that can say
"3: trunks, leaves, ground" answers that. D14 keeps world labels as DOM elements suited to tens and not thousands, which
bounds how far this goes.

The sources disagree on where caption text belongs, and the disagreement is worth stating. Mayer's spatial-contiguity
results (lab median d = 0.82, secondary figure [M]) favour words next to the thing described; the museum researcher's
inference is that text over a moving 3D scene needs a fixed position and a solid scrim [I]. The reconciliation that
respects D34 is to leave the bar where it is and move the highlight, not the words.

### The legend is in the docs and not in the exhibit

The shared visual language is the project's signaling system and the gallery's legend line calls it "one visual
language, in every exhibit", yet an exhibit shows none of its 21 rows. Unreal documents a nine-step colour key for its
Shader Complexity view, labelled from "Ideal" to "Very Expensive" [S]
([Epic, viewport modes](https://dev.epicgames.com/documentation/en-us/unreal-engine/viewport-modes-in-unreal-engine)),
and by the wording of an Epic bug report draws that scale at the bottom of the viewport [S, summary]; another Epic bug
report records that the engine's own comments describing its LOD colours were wrong in 4.13 and 4.14 [S, summary]
([UE-40196](https://issues.unrealengine.com/issue/UE-40196)); forum users ask what the colours mean [M, anecdotal]
([thread](https://forums.unrealengine.com/t/issue-with-foliage-shader-complexity/456129)). PhET has one small data point
on the remedy: after a legend with a labelled thumbnail was added to a simulation's control panel, students used the
correct terms [M, interviews]
([Adams et al. 2008](https://phet.colorado.edu/publications/archive/PhET%20interview%20Paper%20Part%20I.htm)). A small
key on the Lens itself, listing only the rows the current exhibit uses, is the cheapest presentation change in this
report. It is a key to the world and not a lesson beside it, which is how it differs from the plot widget D34 rejected.

### Onboarding: no tutorial, one hint, and a hook that shows it can be touched

A 70-user study of four mobile apps found that users who read an upfront tutorial were no more successful (**91% against
94%**, not a significant difference) and no faster, and rated the tasks harder (4.92 against 5.49 on a 7-point ease
scale, p = 0.047) [M, industry research] ([NN/g](https://www.nngroup.com/articles/mobile-tutorials/)). E00 as an exhibit
that teaches the tools by use is the right form, and an intro carousel is recommended against. But most phone arrivals
will be a shared link to some other exhibit [I], and a wordless hook is not the same as an apprehendable one:
"interaction blindness", visitors not noticing a display is interactive, is a named finding [M, secondary]
([Roberts et al.](https://tidal.northwestern.edu/media/files/pubs/pn4758-robertsA.pdf)). Museum practice for an idle
state is that it must make its interactivity obvious [T]
([Te Papa](https://dls.tepapa.govt.nz/_pages/principles/screensaver/)), and one museum's testers mistook animated
gesture instructions for a menu [T]
([Walker Art Center](https://walkerart.org/magazine/multitouch-kiosks-highlight-collection)), so a hint should look like
a ghost of the gesture and not like a button. E00 already opens with the Lens as a circle
(`exhibits/00-hello-xray/src/index.ts:235`). The recommendation is that an untouched exhibit performs its own reveal
after about the length of the hook and yields on first touch; the threshold is a guess to tune, and no study of this
pattern was found. PhET's finding that "the educational value of animations without interactivity is quite limited" is
the caution here: a reveal that plays itself is a hook that invites the first touch, and it teaches little if that touch
never comes [I]. Archie Tse's first rule is "If you make the reader click or do anything other than scroll, something
spectacular has to happen" [T]
([Tse's slides](https://github.com/archietse/malofiej-2016/blob/master/tse-malofiej-2016-slides.pdf)); the break-it has
to be that.

### Phone layout: the sources mostly confirm what is built

Street observation of 1,333 phone users, 780 of them touching the screen, found that of those 49% used one hand, 36%
cradled the phone in two hands and 15% used both thumbs [M]
([Hoober](https://www.uxmatters.com/mt/archives/2013/02/how-do-users-really-hold-mobile-devices.php)), which supports
controls at the bottom and numbers at the top, and says that one-thumb operation serves about half of visitors and not
all. The 44-pixel target that the exhibit skill requires is WCAG's AAA figure; 24 pixels is the AA minimum [S]
([SC 2.5.8](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum),
[SC 2.5.5](https://www.w3.org/WAI/WCAG22/Understanding/target-size-enhanced)). The known trap of a draggable canvas
inside a scrolling page, where a reader scrolling quickly gets caught on a diagram [T]
([Patel, Little Design Things](https://www.redblobgames.com/making-of/little-things/); mechanics in
[Draggable objects](https://www.redblobgames.com/making-of/draggable/)), is avoided by construction, since an exhibit
view does not scroll and the gallery hosts no draggable canvas, and the stylesheet already sets `touch-action: none`
(`packages/shell/src/style.css:76`); one issue-tracker report says `touch-action` has had only partial iOS support [T]
([Leaflet issue](https://www.github.com/Leaflet/Leaflet/issues/5425)), which is a device-pass item. The unresolved
question is the one no source answers: Lens drag and camera orbit compete for one finger. The researchers suggest modes
or start zones [I]; the roadmap already records touch feel as unconfirmed (`docs/ROADMAP.md:120-122`), and this is a
thing only a hand on a phone settles.

### Accessibility: three gaps that standards name directly

`prefers-reduced-motion` removes CSS animation and never reaches the canvas, so the hero, the autopilots and the tour's
flight ignore it. Two criteria name these, at different levels. Motion the page starts by itself, which is the hero and
the autopilots, falls under SC 2.2.2 Pause, Stop, Hide (Level A). Motion a tap triggers, which is the tour's flight,
falls under SC 2.3.3, a Level AAA criterion: it asks that motion triggered by interaction can be disabled unless
essential, and lists `prefers-reduced-motion` as a sufficient way to meet it [S]
([SC 2.3.3](https://www.w3.org/WAI/WCAG22/Understanding/animation-from-interactions)). The reveal is essential and the
flight is not, so a cut or cross-fade to the observer view is the reduced variant. WCAG 2.2 SC 2.5.7 (Level AA) requires
that anything operated by dragging can also be done with a single pointer without dragging, unless dragging is essential
or the behaviour is the browser's own [S] ([SC 2.5.7](https://www.w3.org/WAI/WCAG22/Understanding/dragging-movements),
[What's New in WCAG 2.2](https://www.w3.org/WAI/standards-guidelines/wcag/new-in-22/)). Controls are native inputs, so
two gaps remain. One is the Lens when a held finger moves it (a Lens that follows a hovering mouse is not a drag by the
criterion's definition), which tap-to-place closes. The other is camera orbit by drag, which is in scope unless it is
judged essential or is given button or key alternatives. And a live scene cannot have static alternative text; the
practical equivalent is a visually hidden live region fed by the HUD on state change ("412 of 20,000 drawn; culling
off"), which is the researchers' inference and not a tested practice [I]. Whether the canvas has any text alternative
today was not checked by the audit. Any self-playing reveal from recommendation 6 has to respect the same motion
setting.

### Gallery: a default for newcomers, the full index for everyone else

Serrell's database of tracking studies of 110 exhibitions put the average visit to a whole exhibition at about 20
minutes, whatever its size [M] ([Serrell](https://informalscience.org/paying-more-attention-paying-attention/)). At a
minute or two each, a visitor opens a handful of the thirty or so exhibits, so the first screen decides which. Choice
overload is close to zero on average and appears under complexity and preference uncertainty, the newcomer's condition,
though that literature is contested [M]
([Scheibehenne et al. 2010](https://abcwest.cogs.indiana.edu/pmwiki/pdf/scheibehenne.options.2010.pdf),
[Chernev et al. 2015](https://www.kellogg.northwestern.edu/faculty/research/detail/2015/when-product-assortment-leads-to-choice-overload-a-conceptual)).
The hero already acts as a default, and the search already serves the visitor who knows what "LOD" means. What is
missing is cheap: a short path of five or six that falls out of the "next" field, with the exhibit a visitor arrived on
counted as the first (the endowed-progress effect [M],
[Nunes and Drèze 2006](https://ideas.repec.org/a/oup/jconrs/v32y2006i4p504-512.html)), and a cost cue on each card.
Bitgood's attention-value model holds that visitors choose by benefit over perceived cost [T/M]
([Bitgood](https://www.aam-us.org/wp-content/uploads/2024/04/4EXHSP14Bitgood_ExhibitionDesignthatprovidesHighValues.pdf)),
and The Evolution of Trust states its playing time up front [T] ([words file](https://ncase.me/trust/words.html)). The
notes also suggest moving thumbnails; pull request 27 builds them, as a captured clip on every card (D60), and the
gallery correctly renders only the hero live. The eight exhibits catalogued `full` (five of them live at the audited
head, by a count of `packages/kit/src/catalogue.ts`, and seven with pull request 27; the audit's own sentence on this
miscounts) show a capability card on a `basic` phone, so a default path should be built from `basic` exhibits.

## Decisions for the owner: where the house palette meets engine habit and daylight

These are open conflicts, not settled changes. Each has evidence on more than one side. The engine conventions were
later read in the engines' own documentation, except where a row says otherwise.

| Question                                                             | Cutaway today                                                                                                               | What the notes found                                                                                                                                                                                                                                                                                                                                                                                                                         | Evidence quality                                                                                                                 | The trade                                                                                                                                                                                                                                                                                                                                                                                                                   |
| -------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Does red at the coarse end of the LOD and mip ramp read as an alarm? | White (finest) to deep red (coarsest)                                                                                       | Unreal's Shader Complexity ramp runs green to red in a straight line, then jumps to pink and white for "very expensive" [S]. Unreal's LOD colours are a list and not a ramp: LOD 0 white, then red, green, blue, yellow, magenta, cyan, purple [S]. Unreal's texture streaming views use white for good data and red for missing mips [S]. An Epic bug report said the engine's LOD colour comments were wrong in 4.13 and 4.14 [S, summary] | Epic's docs read; the bug report seen in a summary; no cross-engine LOD standard exists                                          | Keep the ramp and label its ends "fine" and "coarse" on the Lens, or end it in a cool or dark colour. An Unreal user has learned red as LOD 1, close to full detail, and red as "missing mips" in the streaming views, so the risk is a misreading of which end is which, and a label on the ends answers both. The ramp is monotonic in lightness, which should survive colour deficiency [I]; a hue change must keep that |
| Green for drawn, orange for occluded                                 | As stated                                                                                                                   | Unreal draws a green bounding box round any occluded actor [S]                                                                                                                                                                                                                                                                                                                                                                               | Read in Epic's docs                                                                                                              | The researchers judge Cutaway's polarity the more consistent and Unreal's the oddity; no change argued, but an arriving Unreal user will misread E05 without a legend                                                                                                                                                                                                                                                       |
| Hatching as an ordinary second channel                               | Hatching carries borders (E58), "wanted sharper" (E11), unreachable outlines and, in pull request 27, E07's culled clusters | Unity's diagonal stripes mark textures whose requested mip overrides streaming, and Unreal's checkerboard marks surfaces whose debug shader could not be built: both exceptions [S]. Unreal also uses that checkerboard to show two readings on one surface, and draws a texel grid on every surface in Lightmap Density [S]                                                                                                                 | Unity's HDRP reference and Epic's docs read                                                                                      | The notes recommend reserving patterns for exceptions, but the engine precedent for that is weaker than the notes claimed, since Unreal also uses pattern for ordinary information. The recommendation conflicts with "colour is never the only signal", which the colour-vision findings make load-bearing. One of the two has to give, per exhibit                                                                        |
| Colours for pieces and for ordered slices                            | A fixed status palette                                                                                                      | A random colour per tile (Cesium Colorize [S]); a colour per cluster and per instance in Nanite's views [S]; red, green, blue, yellow for shadow splits closest to furthest (Godot [S])                                                                                                                                                                                                                                                      | Read in each engine's docs                                                                                                       | E07's brief already colours clusters individually. A cascades exhibit that copied Godot would spend red and green on slice order when they mean rejected and drawn everywhere else [I]                                                                                                                                                                                                                                      |
| Overdraw as brightness or as heat                                    | Not yet drawn                                                                                                               | Additive brightness in Godot [S]; accumulating transparent silhouettes in Unity [S]; brighter for more overdraw in Nanite [S]; RenderDoc has a quad overdraw overlay whose colours its docs do not describe                                                                                                                                                                                                                                  | Godot's, Unity's (2022.3) and Epic's docs read; no engine heat map was confirmed                                                 | Decide once, before an overdraw exhibit. The three engines that were read all use brightness; the candidate table below was written assuming a heat map                                                                                                                                                                                                                                                                     |
| A "wanted against loaded" view for E11                               | White to red ramp, hatching for "wanted sharper"                                                                            | Unity's Mipmaps view: red where the texture is larger than needed, blue where it could be larger [S]. Unreal's texture streaming accuracy views run the other way: red for two or more mips missing, yellow for one, white for good, cyan for one extra, green for two or more extra [S]. Unreal's Lightmap Density has three tiers whose colours could not be opened; forum summaries give blue, green, red [M, anecdotal]                  | Unity 2022.3 and Epic docs read; Lightmap Density colours unverified                                                             | The two engines disagree on which colour means too little, so there is no habit to copy. Unreal's white for good and red for missing mips agrees with Cutaway's existing ramp; choose on legibility and put the key on the Lens                                                                                                                                                                                             |
| Are the status hues safe for colour-deficient viewers?               | Nine status hues, each with a line style                                                                                    | Okabe-Ito has eight colours including black and Tol's bright scheme seven [M, via package docs]; the suggested mapping is drawn to #009E73 and rejected to #D55E00                                                                                                                                                                                                                                                                           | Palettes seen via secondary references; **no simulation of Cutaway's palette was run**; not rechecked by the verification passes | The confusion list (green, red, orange, yellow, lime; the hierarchy trio that shares one shape) is reasoning. Run the simulated captures of recommendation 10 before changing a hue                                                                                                                                                                                                                                         |
| Does the X-ray look survive daylight?                                | Thin bright lines on darkened geometry; "readable in daylight" is a stated requirement                                      | One 2026 study: discrimination thresholds for very light colours rose about 60% from a 35 to a 2000 cd/m2 surround [M] ([paper](https://cs.uwaterloo.ca/~dvogel/gi2026/papers/1075b.pdf)); an old patent's sun-contrast figure [weak]                                                                                                                                                                                                        | One study seen in summary; one weak source; not rechecked by the verification passes                                             | The white-to-yellow end of the heat ramp and yellow against lime are the pairs most at risk [I]. A minimum line width in device pixels and opaque HUD plates are the suggested defences; only a phone outdoors can confirm any of it                                                                                                                                                                                        |

The daylight row interacts with the first: the light end of the ramp is the part daylight degrades and the red end is
the part an engine user may misread, so the two findings pull the ramp in different directions and should be decided
together. Verification adds a point on the ramp's side: Unreal's texture streaming legend puts white at "good" and red
at "missing mips", so the red end has an engine precedent as well as an engine misreading.

## Future exhibits: reuse the instruments first, then open a simulation wing

### The case for new exhibits, and the case for waiting

Two independent arguments point at the same additions. The survey of teaching resources found interactive coverage dense
for 2D algorithms and per-pixel shading and thin for anything with a camera, a budget or a clock; this is a negative
finding from about two dozen searches and the researcher's knowledge, not proof [I]. Separately, the standard references
treat as core several topics Cutaway does not touch (shadows, the game loop and fixed timestep, collision broadphase,
temporal methods, deferred shading), by the chapter lists of _Real-Time Rendering_ and _Game Engine Architecture_ as
recalled [R]. Community roadmaps set the beginner's goal at one lit, shadowed, animated scene and then say "you'll know
how to proceed forward on your own" [T]
([wiki mirror](https://cody-duncan.github.io/r-graphicsprogramming-wiki/start_here.html)); Cutaway is the rung after
that.

The counter-argument is in the audit. All 30 exhibits live at the audited head have first-draft captions, empty
Prediction and Explanation sections and no worked device checklist; one phone has measured them; and a visitor opens a
handful. Distill went on hiatus in 2021 citing volunteer burnout and the friction of running as a journal; its editors
wrote that on early articles they would often spend 50 or more hours improving a single submission, which "wasn't
sustainable" [T] ([Distill hiatus](https://distill.pub/2021/distill-hiatus/)), and the form's best practitioners take
one to three months a piece [T] ([Sam Rose](https://samwho.dev/)). The fixed template is what makes 30 exhibits
plausible, and the same reasoning says the next exhibit teaches less than recommendations 1 to 5 applied to those
already built. The sequence below is therefore a plan to hold, not a queue to start.

### A proposed order, with prerequisites and wings

Every row is a proposal inferred from the project's constraints. None was prototyped, none was checked against three
r187 as hard rule 3 requires before design, and phone cost for the full-screen candidates is extrapolated from one data
point (E30's half-resolution bloom at 1.9 ms on one high-end iPhone). References marked [R] were not opened; the WebGPU
Fundamentals, Fix Your Timestep and Forsyth references were read from their authors' source repositories, because the
sites are blocked.

| Order | Exhibit                                            | The one idea                                                     | Break it, and the number                                                           | Builds on                                                             | Wing                                      | Open risks and decisions                                                                                                    | Best reference                                                                                                                                                                                                                           |
| ----- | -------------------------------------------------- | ---------------------------------------------------------------- | ---------------------------------------------------------------------------------- | --------------------------------------------------------------------- | ----------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1     | Shadow maps: bias                                  | A shadow is a depth test against a picture taken from the light  | Bias to zero gives acne, too high detaches shadows; screen pixels per shadow texel | E30 (its hand-written shadow pass), E02 (a frustum seen from outside) | Light and pixels (new), or The frame      | Meets D23's reopen condition ("a real shadow technique arrives"); needs that decision revisited                             | [Microsoft, common techniques](https://learn.microsoft.com/en-us/windows/win32/dxtecharts/common-techniques-to-improve-shadow-depth-maps)                                                                                                |
| 2     | Mipmapping and aliasing                            | Sample a texture at the scale it appears on screen               | Mips off and a checkerboard road shimmers; texels under one pixel                  | E11 (the mip tint ramp)                                               | Light and pixels, or Streaming beside E11 | Cheapest of all to build; three's own mip selection must not be the thing shown (hard rule 4)                               | [WebGPU Fundamentals](https://webgpufundamentals.org/webgpu/lessons/webgpu-textures.html)                                                                                                                                                |
| 3     | Overdraw and draw order                            | A pixel shaded and then covered was paid for twice               | Draw back to front; screens of pixels shaded                                       | E32 (cost is pixels), E30, E01                                        | The frame                                 | Brightness or heat map (see decisions)                                                                                      | [Giesen, pipeline part 7](https://fgiesen.wordpress.com/2011/07/08/a-trip-through-the-graphics-pipeline-2011-part-7/) [R]                                                                                                                |
| 4     | Depth precision and z-fighting                     | Depth steps are tiny near you and huge far away                  | Near plane to a centimetre and far walls flicker; depth step at a kilometre        | E02 (near and far sliders exist), E05 (depth as data)                 | Light and pixels, or Foundations          | The fix, reversed-Z, is a renderer setting; whether r187 exposes it on both backends is unchecked and may be a stop-and-ask | [Depth Precision Visualized](https://developer.nvidia.com/content/depth-precision-visualized)                                                                                                                                            |
| 5     | Shadow cascades                                    | Spend shadow texels where the camera is, in slices               | One cascade gives blocky near shadows; texels per metre near and far               | Order 1, E02 (freeze shows the slices), E06                           | Light and pixels                          | Three or four extra depth passes against the 150-draw budget; slice colours (see decisions)                                 | [NVIDIA cascaded shadow maps](https://developer.download.nvidia.com/SDK/10/opengl/src/cascaded_shadow_maps/doc/cascaded_shadow_maps.pdf)                                                                                                 |
| 6     | Transparency sorting                               | Blending depends on order; depth testing does not save you       | Sort off; pixels wrong, which `samePixelsAs` can count                             | E32 (blended sheets), E53                                             | Light and pixels                          | Small                                                                                                                       | [LearnOpenGL, Blending](https://learnopengl.com/Advanced-OpenGL/Blending) [R]                                                                                                                                                            |
| 7     | Fixed timestep and interpolation                   | Simulate in fixed ticks; draw in between                         | Step by frame time and replays diverge; "matches replay" falling from 100%         | E24, the kit's time controls, E50's replay device                     | Simulation (new)                          | New wing: a scope decision of the kind D17 records                                                                          | [Fix Your Timestep](https://gafferongames.com/post/fix_your_timestep/)                                                                                                                                                                   |
| 8     | Netcode: prediction and reconciliation             | Act now, let the server correct you later                        | Prediction off and input lags by the ping; felt delay at 200 ms ping               | Order 7, E12 (simulated latency), E41                                 | Simulation                                | Fully headless and seeded; has the best external reference of any candidate                                                 | [Gambetta, part II](https://gabrielgambetta.com/client-side-prediction-server-reconciliation.html)                                                                                                                                       |
| 9     | Netcode: interpolation, lag compensation, rollback | You see others in the past; the server rewinds to check          | Lag compensation off and good shots miss; frames re-simulated                      | Order 8, D9's determinism                                             | Simulation                                | Possibly two exhibits; one idea each                                                                                        | [Gambetta, part III](https://gabrielgambetta.com/entity-interpolation.html) and [Gambetta, part IV](https://gabrielgambetta.com/lag-compensation.html); rollback is not covered there, and the live demo has no lag-compensation control |
| 10    | Hierarchical pathfinding                           | Search a small graph of regions, then only the regions you cross | Flat A\* floods the map; nodes opened                                              | E21 (A\* as the slow path), E54 (rooms are a graph), E03              | Scale, or Worlds beside E54 and E55       | Both halves already exist in `sim` and `core`                                                                               | [Red Blob Games, A\*](https://www.redblobgames.com/pathfinding/a-star/introduction.html)                                                                                                                                                 |
| 11    | Floating origin                                    | 32-bit floats run out far from zero, so move zero                | Origin fixed and the town shakes apart at distance; smallest step here             | E15 (origin frame), E50                                               | Beside E15                                | D29 rejected rebasing for E15 itself; this exhibit would show the documented failure, which reopens that discussion         | [Forsyth, A matter of precision](https://tomforsyth1000.github.io/blog.wiki.html#%5B%5BA%20matter%20of%20precision%5D%5D) (the failure; his fix is fixed point, not rebasing)                                                            |
| 12    | Temporal anti-aliasing and upscaling               | Jitter the camera and add up frames                              | History clamp off gives ghost trails; samples per pixel against drawn              | E32 (scaled frame), E30, E05 (stale data has consequences)            | The frame                                 | Highest phone risk of the twelve; wait for the second, slower reference phone                                               | [Yang et al. survey](https://research.nvidia.com/labs/rtr/publication/yang2020survey)                                                                                                                                                    |

The order runs from most reuse and least risk to least reuse and most risk. Orders 1 to 6 each borrow an instrument that
is built and run on the `basic` tier, which still matters in late 2026: WebGPU is on by default in Safari from iOS 26
and in Chrome on Android 12 and later for Qualcomm and ARM GPUs, with Samsung Xclipse GPUs and Firefox for Android still
without it [S] ([gpuweb implementation status](https://github.com/gpuweb/gpuweb/wiki/Implementation-Status)). Orders 7
to 11 are headless-first, the project's cheapest and best-tested ring. Order 12 waits for a phone that can tell you what
two full-screen passes cost. The prerequisite chains are 1 then 5; 7 then 8 then 9; and E32 before 3, 6 and 12; the
"builds on" field of recommendation 4 is where they would live.

### Wings

Seven additions would take The frame from three exhibits to ten. The audit notes' proposal is to split it: **The frame**
keeps cost (E30, E32, overdraw, temporal anti-aliasing) and a new **Light and pixels** wing takes shadows, cascades,
depth precision, mips, transparency and E31 Many Lights (built in pull request 27), which keeps each near the size of
Culling. Orders 7 to 9 fit no existing blurb and need a new **Simulation** wing; D17 widened the scope to game
techniques provided the five beats, a break-it, a number, determinism and headless tests are kept, so the wing is
allowed and is still a decision. Exhibit numbers 60 to 79 are unused (D64, on pull request 27, proposes E60 for a
raw-WebGPU exhibit), and `WINGS` in `packages/kit/src/catalogue.ts:21-33` is the only place a wing is defined.

### Where the unbuilt exhibits and the runners-up sit

Four exhibits were planned and unbuilt at the audited head: E07, E16, E23 and E31. Pull request 27 builds E07 and E31,
which leaves E16 and E23. The notes give no evidence for ranking any of them against the new candidates. This report's
judgement [I] is that `basic`-tier exhibits come before `full`-tier stretch ones while one high-end phone is the only
measurement, with one exception worth weighing: E23 bears on Scale's done-when, which the roadmap records as not yet met
(`docs/ROADMAP.md:308-310`). E31 belongs with a Light and pixels wing once shadows exist. E07's brief uses the
convention that Nanite's Clusters view documents, a colour for each cluster [S].

Four cheap, headless runners-up extend Worlds: marching cubes after E57, save-as-delta after E50 and E52, Poisson-disk
scattering after E50, and L-systems, which would give the kit the tree it lacks. One further candidate comes from the
capture-tool survey rather than the candidate table: a frame scrubbed draw by draw, with the canvas showing the image so
far. Draw-by-draw scrubbing is the view every frame-breakdown article is built from [I, from how authors reuse it],
RenderDoc and Unity's Frame Debugger both centre on it [S]
([RenderDoc](https://renderdoc.org/docs/getting_started/features.html), not rechecked;
[Unity's event scrubber](https://docs.unity3d.com/2022.3/Documentation/Manual/frame-debugger-window.html), read), and
with batching off it would make E01's 20,000 calls a slider 20,000 steps long. Whether three can stop a frame after N
draws without reaching for the raw device is unchecked, and that is a stop-and-ask condition; it needs a spike before a
brief. The roadmap now files this candidate under D64's direction A, where a raw command encoder can stop after any
draw.

Several candidates should not be scheduled on this evidence. Physics broadphase, terrain CDLOD, virtual texturing and
audio voices are parking-lot topics that need a decision each (`docs/ROADMAP.md:410-420`); the graphics survey proposes
broadphase and virtual texturing without noting that. D64, on pull request 27, is such a decision in draft: it proposes
clipmaps and virtual texturing as its direction C and says no, for now, to audio and to physics beyond need.
Texture-compression blocks runs into D40, which has no encoder in the allowed toolchain. Runtime impostors would
sidestep D35's objection, since the atlas would render at load and not at bake, and that makes them a legitimate
reopening of D35 and not a new idea. D58 already records that E30's bloom on the phone meets its own condition for "a
lesson of its own", left for the owner. PBR lobes, ECS layout, behaviour trees, frame pacing and garbage-collection
hitches are weak fits by the project's own test, because their number is a time or their lesson is not in the scene; SDF
raymarching and shader play are saturated elsewhere.

## Pull request 27 changes which recommendations are still open

The report was drafted against head `9c440e3`. Pull request 27 (branch `claude/site-polish-stretches-gtcwae`) is open
and not merged as this is revised; its decisions D60 to D64 were read on that branch. If it lands as it stands, it
overtakes four statements here and leaves the teaching recommendations where they were.

- **E07 Meshlets and E31 Many Lights are built** (D62, D63), so 32 exhibits are live and only E16 and E23 remain
  unbuilt. E31 is the one exhibit that instruments three's own implementation and does not replace it, which its
  catalogue entry allows.
- **Moving thumbnails are done.** A clip of every exhibit, filmed by the capture harness at a fixed step, plays on its
  gallery card (D60); a landing page opens each wing with a clip (D61); and a written piece for each wing sits at
  `?read=<wing>`. That is the roadmap's Polish line. The onward path of recommendation 4 is still open: the landing page
  is ordered by wing and offers no route from one exhibit to the next.
- **Clips respect reduced motion; the canvas still does not.** Nothing on a card plays by itself under
  `prefers-reduced-motion` or Save-Data (D60). The hero, the autopilots and the tour's flight are unchanged, so
  recommendation 7 stands as written.
- **Hatching has one more ordinary use.** E07 draws its culled clusters as blue hatched ghosts, chosen because wire at
  that density read as solid colour (D62). That is hatching as a regular channel and not as an exception, which weighs
  on the "ordinary channel" side of the hatching row in the decisions table. E31 also puts the heat ramp under its Lens
  the other way round, deep red for one light and white for many (`docs/EXHIBITS.md` on that branch); two readings of
  one ramp are a further reason to label its ends [I].

The audit was not redone. Its counts (the break-it gated on the last step in 19 of 30 scripts, 150 captions, 30 exhibits
with a `NOTES.md` whose Prediction and Explanation are empty, 21 colour rows) describe the tree at `9c440e3` and exclude
E07 and E31. Whether those two gate their break-it on the last step was not checked. The clips' fixed-step filming (D60)
already drives each exhibit through named states, which is a fourth user for the staged steps described under
Infrastructure.

D64 on that branch is a proposal, not yet chosen, of three directions for the next roadmap: raw WebGPU (A), light probes
(B), and clipmaps with virtual texturing (C). It also records what the first device pass found. The GPU has room and the
main thread does not. Full-screen passes are the expensive GPU work: E30's bloom costs three times its scene, and E32's
fog scene is the largest single pass, at 6.4 ms. Compute, indirect draws and timestamp queries all work on iOS. These
findings fit the order this report argues for. The teaching changes of recommendations 1 to 4 cost little script, which
is the budget the phone is shortest of, and `docs/ROADMAP.md` on the current branch proposes them as Phase 9, "The
visitor's loop", ahead of any direction, on the reasoning that an exhibit added first would be built to the watch-only
template and reworked afterwards. The roadmap holds the plan, under that heading and under "What the research says about
D64's directions". This report does not choose a direction. It bears on each as follows.

- **B, light that bounces.** Shadows are the largest topic the standard references treat as core [R] and Cutaway does
  not teach, and B would teach indirect light before direct shadow. If B is chosen, shadow-map bias (order 1 in the
  candidate table) opens its wing, then E31, then D64's E33; and the fill-rate finding argues for one cascade before
  four.
- **A, without the engine.** The frame scrubbed draw by draw fits as A's second exhibit, since a raw command encoder can
  stop after N draws and whether three can is unchecked.
- **C, detail without limit.** Mip aliasing (order 2) is the idea virtual texturing rests on, and belongs before D64's
  E17. Sixteen kilometres of terrain also meets the float precision that the floating-origin candidate (order 11) would
  show. C puts the most code in script, which D64 itself notes.
- **None of the three.** The fill-rate finding makes overdraw (order 3) the lesson the measured phone most wants; it
  needs no direction chosen and runs on `basic`. The same finding adds a second measurement to this report's single data
  point for full-screen cost, and temporal anti-aliasing (order 12) still waits for the second phone, as D64's budgets
  do.

## Limits of this research

The first draft was written without one primary page read in full: network policy then allowed web search and, for one
researcher, `github.com`. After that draft the allowlist was widened, and three verification passes read primary pages
for the claims they list. Their records, with a verdict and the quoted source text for each claim, are
`verification_learning_science.md`, `verification_explorables_and_museum.md` and
`verification_engines_and_references.md` in `research_notes/Teaching tools for Cutaway exhibits/`. They checked the
claims this report leans on hardest and not every claim in it; a claim they do not name stands as first drafted, on a
summary or an abstract.

| Area                          | Read from a primary page                                                                                                                                            | Still blocked, or not tried                                                                                                                                                                                                                                                                                             | What that leaves                                                                                                                                               |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Learning science              | `arxiv.org`, `phet.colorado.edu`, `www.w3.org`; abstracts on `idl.uw.edu`                                                                                           | `idl.cs.washington.edu` and three mirrors blocked; `materials.physics.swarthmore.edu` not tried                                                                                                                                                                                                                         | No effect sizes for Kim et al., no interaction rates for Conlen et al., Crouch's slides unread; meta-analytic effect sizes matched to quoted abstracts only    |
| Explorable explanations       | `blog.ncase.me`, `distill.pub`, `numinous.productions`, `notes.andymatuschak.org`; Tse's slides on GitHub                                                           | `www.vis4.net`, `www.niemanlab.org` blocked; `worrydream.com` not tried                                                                                                                                                                                                                                                 | Aisch's figure rests on a search excerpt; Victor's wording unread                                                                                              |
| Museum and mobile             | `informalscience.org` (the live host), `www.uxmatters.com`, `www.nngroup.com`, `web.stanford.edu`                                                                   | `archive.informalscience.org` still resets; `eepro.naaee.org`, `www.exploratorium.edu` blocked                                                                                                                                                                                                                          | The 13% to 43% label result and the full text of the inquiry-games paper unread                                                                                |
| Graphics teaching and engines | `dev.epicgames.com` (text only), `docs.unity3d.com` (2022.3 and package pages), `docs.godotengine.org`, `cesium.com`, `www.redblobgames.com`, `gabrielgambetta.com` | `docs.unity.com`, Epic's image hosts, `issues.unrealengine.com`, `webgpufundamentals.org`, `fgiesen.wordpress.com`, `learnopengl.com`, `gafferongames.com`, `tomforsyth1000.github.io` blocked; `blog.unity.com`, `0fps.net`, `oskarstalberg.com`, `renderdoc.org`, `forums.unrealengine.com`, `caniuse.com` not opened | Unity's current manual, Epic's colour swatches and both Epic bug reports unread; three references read from source repositories; no global WebGPU usage figure |
| Games and candidates          | None                                                                                                                                                                | `typeset.io`, `gamedeveloper.com`, `softwareengineeringdaily.com`, `academia.edu` were blocked for the first draft and not retried                                                                                                                                                                                      | Zachtronics designer testimony on histograms unconfirmed                                                                                                       |

What remains unverified is narrower than it was, and this report has tried not to lean on it. Every effect size tagged
"via search" was matched to an abstract quoted by a search engine, not to a page that was opened. Effect sizes for Kim
et al. and Zhi et al. were not seen, nor were Conlen et al.'s interaction rates. Of Crouch's figures, the 82% for
discussion and the explanation rates behind "about 30%" and "explained it no better" could not be re-found. Allen's
"about a minute" was seen only as a search quotation of a third-party copy. The 13% to 43% label result, Aisch's post,
the training time and sample sizes of the inquiry-games study, and the page behind the title that carries Quantum
Country's 29% were not read. Mayer's medians come from a university handout, not his text. The attribution of the d =
0.49 guidance-in-simulations figure is doubtful, and it is not used above. Allen's definition of immediate
apprehendability, the Naps engagement taxonomy's level names, Kapur's design conditions and the concreteness-fading
evidence are all recall and were left out or marked. PhET's finding that step-by-step guidance reduces exploration was
on that list in the first draft and was confirmed afterwards: with "cookbook" directions students used the simulation
"only enough to find the answer", and "minimal but nonzero guidance" gave the most engaged exploration [M, interview
study, about 250 interviews]
([Adams, Paulson and Wieman 2008](https://phet.colorado.edu/web-pages/publications/PERC_Interview_Guidance.pdf)).

The engine conventions were later checked against the engines' docs; the colours of Unreal's Lightmap Density and the
look of its on-screen Shader Complexity scale were not seen, RenderDoc's docs do not describe its overdraw colours, and
the two Epic bug reports were seen as summaries. In the candidate table the Giesen and LearnOpenGL links were not
opened, and 0 FPS, Stålberg's demo and the textbook chapter lists remain recall. The WebGPU default limits and the
absence of multi-draw-indirect are recall. The colour-deficiency and daylight rows of the decisions table were outside
all three passes. The "poorly served" list of techniques is absence of evidence from a limited search.

Three limits are about fit and not about access. Almost all the learning evidence comes from students in supervised
settings on verbal or diagram material; none is from unsupervised adults on phones in a 3D exhibit, and no study of
single-visit web explorables with a delayed test was found, so directions are defensible and sizes are not. No validated
concept inventory or misconception study exists for rendering performance, so which wrong beliefs each prediction should
target is unknown; the human's own Predictions, once written, are the nearest thing to that data. And the audit read
about forty of the decisions by title only, so a rejected alternative relevant to presentation could sit in one of them;
recommendations here were checked against D1, D6, D9, D14, D17, D19, D23, D29, D33, D34, D35, D40, D41, D58 and D59, and
D60 to D64 were read on pull request 27's branch.

## Conclusion

The research changes the reading of what Cutaway is. Its machinery was built to make a technique visible, and by the
standards of the field it does that better than anything the researchers could find for engine-scale techniques. But
watching is the part of teaching with the weakest measured return: in the one direct study a demonstration that was only
watched gave little or no gain in understanding (a slightly better guess at the outcome than no demonstration, and no
better explanation), where a predicted one gave more. The parts with the strongest return (a guess committed before the
reveal, a single-difference contrast seen early, a goal in the sandbox) are a set of small additions to an engine that
is one unused `enter` hook away from staging them. The project already believes this: its own learning loop is predict,
measure, explain. The finding is that the loop should be offered to the visitor as well as kept by the author.

The second shift is about what counts as done. The thirty exhibits audited hold 60 fps on a phone, pull request 27 adds
two more and films all of them, and none has yet been watched by a stranger, read back by one, or explained in the
human's own words. The evidence says those three acts, each costing minutes, will move understanding more than the next
exhibit will, and that when the next exhibit does come it should be the one that reuses the most: a shadow is E02's
frustum seen from the sun.
