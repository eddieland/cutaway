# Learning-science evidence for short, interactive, self-guided technical lessons

Notes on method and evidence strength, for the report writer:

- Findings are drawn from search results and abstracts retrieved on 2026-12-02. Two hosts that hold key primary
  sources, `arxiv.org` and `phet.colorado.edu`, were not reachable from this session, so the PhET papers were read only
  through abstracts, tables of contents and secondary summaries. Anything I could not confirm against a retrieved source
  is in a Gaps list, marked "from background knowledge, unverified".
- Almost all of this evidence comes from school and university students in supervised or lab settings, on verbal or
  diagram materials, with tests minutes to days later. None of it is from adults on phones using a 3D exhibit for three
  minutes. Every implication is therefore an extrapolation; the direction is usually defensible, the size is not.
- Effect sizes are Cohen's d or Hedges' g as reported. Rough reading: 0.2 small, 0.5 medium, 0.8 large. Lab medians
  (Mayer's) run much higher than broad meta-analyses of the same principle; where both exist, both are given.
- Each finding ends with "Implication for exhibits".

## 1. Prediction prompts, Predict-Observe-Explain and pretesting

### Takeaway

Asking for a committed prediction before a reveal is one of the better-supported cheap interventions: watching a
demonstration without predicting produced no measurable conceptual gain in the best-known classroom study, and
prequestions give a medium benefit, but only for the specific thing asked about. The benefit depends on the learner then
seeing clear feedback that confirms or violates the prediction.

### Cited Findings

- Crouch, Fagen, Callan and Mazur (2004, Am. J. Phys.) compared physics demonstrations shown in three modes (observe,
  predict, discuss) against no demonstration. Students who only watched understood the underlying concept no better than
  students who never saw the demonstration; students who predicted first showed significantly greater understanding.
  Rates of correct outcome on a later test: 61% no demo, 70% observe, 77% predict, 82% discuss (N = 179 for predict, p <
  .001); full correct explanations were 22%, 24%, 30%, 32%. Predicting added about two minutes per demonstration.
  — [Group slides with the figures](https://materials.physics.swarthmore.edu/wp-content/uploads/2012/07/BCCEAug06final.pdf);
  [SERC summary of the prediction step](https://serc.carleton.edu/sp/library/demonstrations/predict.html).
  Implication for exhibits: the Hook-then-Reveal pair is an "observe" demo unless the learner commits to a guess first;
  one tap-to-predict before the Reveal is the cheapest upgrade available.
- The same result set shows the ceiling: even with prediction, only about 30% gave a fully correct explanation, and
  discussion added a little more. — [Group slides](https://materials.physics.swarthmore.edu/wp-content/uploads/2012/07/BCCEAug06final.pdf).
  Implication for exhibits: prediction improves recall of what happens more than why it happens; the "why" still needs
  the Explain beat or a self-explanation prompt.
- A partial replication with 116 astronomy students and video demonstrations found significant differences only on some
  knowledge questions (convection) and no general engagement difference. — reported in the search summary of
  [Swarthmore record of the replication literature](https://works.swarthmore.edu/fac-physics/203); treat as
  secondary, not read in full.
  Implication for exhibits: expect the prediction benefit to be topic-dependent and smaller on a screen than in a
  lecture hall; do not promise it for every exhibit.
- A preregistered meta-analysis of prequestions (Psychonomic Bulletin & Review, published 2023/2024) found a moderate
  benefit on the material the prequestions targeted (g = 0.54, k = 97) and essentially none on other material from the
  same lesson (g = 0.04, k = 91). — [St. Hilaire, Chan and Ahn, PB&R](https://doi.org/10.3758/s13423-023-02353-8).
  Implication for exhibits: ask the prediction about the single idea the exhibit teaches (the absurd number, the thing
  the break-it switch changes), because the benefit will not spread to anything else on screen.
- Pan and Sana (2021, JEP: Applied) compared pretesting (guessing before study) with retrieval practice (testing after)
  across experiments; the search summary reports a small-to-medium memory advantage for pretesting over post-study
  retrieval (d = 0.30), against a baseline testing effect of g = 0.50 (95% CI [0.42, 0.58], Rowland 2014).
  — [Pan and Sana 2021 PDF](https://sc-pan.github.io/pdf/PS_2021.pdf);
  [PubMed record](https://pubmed.ncbi.nlm.nih.gov/33793291/).
  Implication for exhibits: if there is room for only one question, a question before the Reveal is at least as
  defensible as a quiz after it.
- Pretesting benefits persist when the learner's guess is wrong, and many pretesting studies analyse only wrong guesses.
  — [Psychological Research 2024](https://link.springer.com/article/10.1007/s00426-024-02042-8).
  Implication for exhibits: do not gate or score the prediction; a wrong guess is the useful case, so never punish it.
- Brod (2021, PB&R) reviews predicting as a learning strategy distinct from guessing and testing: its benefit depends on
  how the following feedback is processed. Predicting raises surprise at an unexpected answer, which increases attention
  to and encoding of the correct answer. The review covers only simple declarative learning and explicitly excludes
  conceptual change. — [Brod 2021, open access](https://www.ncbi.nlm.nih.gov/pmc/articles/PMC8642250/).
  Implication for exhibits: the reveal must answer the prediction directly and visibly, in the same units the learner
  guessed in ("you said 5,000; it drew 312"), within seconds, or the surprise is wasted.
- A follow-up (Brod and colleagues 2022, PB&R 29, 2192-2201) found that explicitly predicting outcomes enhances learning
  of expectancy-violating information.
  — [Record of the 2022 paper](https://www.deutsche-digitale-bibliothek.de/item/J2OSLMPFZT4RYAP4JQ6HI2HP4UE3JF2H?lang=en).
  Implication for exhibits: prediction pays most where the truth is counter-intuitive (occlusion culling costing more
  than it saves, draw calls mattering more than triangles), so pick the prompt where naive intuition is wrong.
- Terminology warning: pretesting, prequestioning, errorful generation and test-potentiated learning are overlapping
  labels, which makes pooled effect sizes hard to compare, and no single meta-analysis pooling "pretesting" was found.
  — [Educational Psychology Review 2023](https://link.springer.com/10.1007/s10648-023-09814-5).
  Implication for exhibits: cite the prequestion g = 0.54 as "medium, narrow" and not as a general guarantee.

### Inferences

- Design of a prediction prompt for a few-minute self-guided interactive, combining the above: (a) one question, about
  the exhibit's one idea; (b) asked after the wordless Hook has made the situation concrete and before the Reveal; (c)
  answered by a gesture not typing (drag a number, tap one of three, paint what you think is drawn), because a phone
  session will not survive a text box; (d) the learner's answer stays on screen next to the measured value; (e) no
  score, no gate, skippable.
- The author's own written Prediction in `NOTES.md` is the same mechanism applied to the author. Showing the author's
  prediction and the measurement beside the learner's guess would turn it into a worked example of being wrong, which
  matches the "wrong guesses still help" finding.
- A numeric estimate is a better prediction target than a yes/no, because the size of the miss is itself the surprise
  the mechanism runs on.

### Gaps

- No study was found of prediction prompts inside unsupervised mobile interactives or museum-style digital exhibits.
- Miller, Lasry, Chu and Mazur (2013, "Role of physics lecture demonstrations in conceptual learning") was searched for
  and not retrieved. From background knowledge, unverified: it reports that a sizeable minority of students misremember
  a demonstration's outcome in line with their wrong prediction, which would argue for making the outcome unmissable.
- The classic POE sources (White and Gunstone 1992) and conceptual-change work on prediction (Brod's own exclusions)
  were not retrieved; evidence that prediction changes deep misconceptions, as opposed to recall, is weaker than the
  recall evidence.

## 2. Productive failure, contrasting cases and "break it"

### Takeaway

Letting learners struggle with or contrast cases before the explanation reliably beats explaining first for conceptual
understanding and transfer (g about 0.36 overall, d about 0.50 for case comparison), but the effect needs the
explanation to follow and to build on what the learner just saw. A break-it switch is a contrasting case; on its own it
is half of the design.

### Cited Findings

- Sinha and Kapur (2021, Review of Educational Research 91(5)) pooled 53 studies and 166 comparisons of problem solving
  followed by instruction (PS-I) against instruction first. Overall g = 0.36 (95% CI [0.20, 0.51]) in favour of PS-I;
  g between 0.37 and 0.58 when the design followed Productive Failure principles with high fidelity. Instruction-first
  was better for second to fifth graders and for domain-general skills. The publication-bias-corrected estimate was
  larger (g = 0.87), which is unusual and should be treated with caution.
  — [Record and abstract](https://ouci.dntb.gov.ua/works/4KnMgZq7).
  Implication for exhibits: the order Hook, Reveal, Break it, Play, then Explain (explanation last) is the order the
  evidence favours for adults; do not move the captions to the front.
- A companion comparative meta-analysis from the same group found no significant difference between unscaffolded PS-I
  and scaffolded problem solving followed by instruction (g = -0.08, 95% CI [-0.20, 0.04]).
  — [ETH research collection](https://www.research-collection.ethz.ch/entities/publication/087241d3-ca0e-469e-a7f3-df9c122e2585).
  Implication for exhibits: the exploration phase does not have to be unguided to work; light scaffolding in the Play
  beat (a goal, a constrained slider) costs nothing in learning.
- Schwartz, Chase, Oppezzo and Chin (2011, J. Educ. Psychol. 103(4)): students who invented with contrasting cases
  before being told the principle (N = 128 and N = 120) transferred the underlying structure to unrelated topics more
  often than tell-and-practice students, with equal proficiency on routine word problems; both low and high achievers
  benefited. — [Paper PDF](https://ece.northeastern.edu/edsnu/mcgruer/USC/PracticingVersusInventing2011-edu-103-4-759.pdf);
  [summary](https://www.cadrek12.org/resources/practicing-versus-inventing-contrasting-cases-effects-telling-first-learning-and-transfer).
  Implication for exhibits: telling first makes people attend to the procedure and miss the structure; let the learner
  find the on/off difference before any caption names it.
- Alfieri, Nokes-Malach and Schunn (2013, Educational Psychologist 48(2)) meta-analysed 57 experiments and 336 tests:
  comparing cases beat sequential, single-case and traditional instruction (d = 0.50, 95% CI [0.44, 0.56]). Reliable
  moderators were the objective of the comparison, whether a principle was presented, the content, and the lag before
  testing. — [Paper PDF](https://www.lrdc.pitt.edu/Schunn/papers/ContrastingCasesMeta-AlfieriEtAl2013.pdf).
  Implication for exhibits: show technique-on and technique-off so they can be compared directly (side by side on
  desktop, a held toggle or wipe on a phone), and follow the comparison with the principle in one caption.
- Contrasting cases are designed so that the cases differ in the one feature that matters; Schwartz's lab describes the
  purpose as helping learners notice what they would otherwise overlook.
  — [Stanford AAA Lab, contrasting cases](https://aaalab.stanford.edu/research/inventive-learning/contrasting-cases/).
  Implication for exhibits: the break-it switch must change exactly one thing; the camera, scene, lighting and load must
  stay identical, or the learner cannot attribute the cost.

### Inferences

- "Break it" is closer to a contrasting-case demonstration than to productive failure proper. In productive failure the
  learner generates failed solutions; here the system fails on the learner's behalf. The evidence that transfers most
  directly is the case-comparison meta-analysis (d = 0.50), not the Productive Failure estimate.
- To move Break it toward generation, ask the learner to do something that fails ("keep 20,000 trees above 30 fps with
  culling off") before the switch is available. That makes the failure the learner's own and sets up the explanation.
- The Alfieri moderator "principle presented after comparison" and the Sinha and Kapur fidelity result both say the same
  thing: the consolidation step matters. An exhibit that someone leaves after Break it has shown a contrast with no
  principle attached, so the first caption should arrive immediately after the first toggle, not after Play.
- Showing failure modes of the technique itself (pop-in, false positives) is a second contrast set: technique-good
  versus technique-wrong. The same one-difference rule applies.

### Gaps

- I found no study of "ablation" demonstrations (turn a working system's component off and watch it degrade) as a
  teaching device in software or graphics. The implication above rests on the analogy to contrasting cases.
- Kapur's four design conditions for productive failure (activating prior knowledge, attention to critical features,
  explanation and elaboration, then consolidation building on student solutions) are from background knowledge,
  unverified this session.
- Productive-failure studies run over class periods (45 minutes or more). Whether a 30-second struggle produces any of
  the effect is untested as far as I could find.

## 3. Mayer's multimedia principles and cognitive load for captions over a live 3D scene

### Takeaway

Signaling, spatial contiguity, temporal contiguity, coherence and segmenting all apply directly to captions over a
scene, and all have positive meta-analytic support, though broad meta-analyses give smaller effects (about 0.3 to 0.5)
than Mayer's lab medians (0.7 to 1.3). The modality and redundancy principles apply only if narration is added; with
text-only captions the main risk is split attention between caption and moving scene.

### Cited Findings

- Mayer's 2021 summary of his own programme, as reported in a university teaching handout: coherence (drop extraneous
  material) 18 of 19 tests positive, median d = 0.86; signaling (highlight the essential) 26 of 28, median d = 0.70;
  spatial contiguity (words next to the thing they describe) 9 of 9, median d = 0.82; temporal contiguity (words at the
  same moment as the event) 8 of 8, median d = 1.31; redundancy (do not add on-screen text to narrated graphics) 8 of
  12, median d = 0.10. These are secondary-source figures and are lab studies with short lessons and immediate tests.
  — [Mayer handout, UNH](https://www.unh.edu/teaching-learning-resource-hub/sites/default/files/media/2023-06/itow-research-based-principles-for-designing-multimedia-instruction-mayer.pdf).
  Implication for exhibits: anchor each caption to the object it is about (a leader line to the frustum, not a banner at
  the bottom) and fire it at the moment the thing happens.
- An independent meta-analysis of signaling in multimedia (Educational Technology Research and Development, 2020) found
  a smaller overall benefit, d = 0.38, varying from small to large across conditions.
  — [Record at WSU](https://rex.libraries.wsu.edu/esploro/outputs/journalArticle/A-meta-analysis-of-signaling-principle-in/99900601052901842).
  Schneider and colleagues (2018, Educational Research Review 23) is the other standard signaling meta-analysis; its
  effect size was not retrieved. — [DOI](https://www.doi.org/10.1007/S10648-018-9456-4) (this DOI was returned for the
  query; confirm it resolves to the right paper).
  Implication for exhibits: the shared visual language (green drawn, red ghost, hatched patterns) is signaling and is
  well supported; expect a modest gain, and keep the cue vocabulary small and identical across exhibits.
- Rey and colleagues (2019, Educational Psychology Review 31, 389-419) meta-analysed segmenting: 56 investigations, 88
  comparisons, small to medium positive effects on both retention and transfer. Mayer and Pilegard's earlier lab median
  was d = 0.79. — [Rey et al. record](https://is.mpg.de/publications/rey2018segmenting);
  [Mayer-group summary with the 0.79](https://par.nsf.gov/servlets/purl/10061485).
  Implication for exhibits: the lesson engine stepping one caption at a time under the learner's control is segmenting;
  keep it learner-paced (tap for next), never auto-advancing on a timer.
- Seductive details (interesting but irrelevant additions) reduce learning: a meta-analysis of 58 studies (Sundararajan
  and Adesope 2020, Educational Psychology Review 32(3)) found lower learning outcomes with them, with the harm larger
  on paper than in digital formats. — [WSU release](https://news.wsu.edu/2020/03/19/seductive-details-inhibit-learning/);
  [journal record](https://rex.libraries.wsu.edu/esploro/outputs/journalArticle/Keep-it-Coherent-A-Meta-Analysis-of/99900601155501842).
  Implication for exhibits: "one idea per exhibit" is the coherence principle; scenery motion in the Hook is fine, but
  anything moving during Explain that is not the technique competes with the caption.
- Mayer reports a median d = 1.35 for the multimedia principle itself (words plus pictures beat words alone).
  — [Mayer handout, UNH](https://www.unh.edu/teaching-learning-resource-hub/sites/default/files/media/2023-06/itow-research-based-principles-for-designing-multimedia-instruction-mayer.pdf).
  Implication for exhibits: pictures alone are not the supported condition; the five captions are doing real work and
  "wordless" should apply to the Hook only.

### Inferences

- Which principles apply to captions over a live scene: signaling (yes, the Lens and colour code), spatial contiguity
  (yes, world-anchored labels), temporal contiguity (yes, caption fires on the event), coherence (yes), segmenting
  (yes, stepped captions), pre-training (yes, E00 teaching the visual language before it is needed). Modality and
  redundancy (no, unless audio narration is added; phones are often muted, so text is the right default).
- Twelve words or fewer per caption is consistent with coherence and with avoiding split attention; it is a house rule,
  not a number from the literature.
- A live scene is transient information: what the caption refers to may have moved or gone by the time it is read.
  Pausing or slowing the simulation while a caption is up, or keeping the referent highlighted until the next step,
  follows from temporal contiguity and segmenting.
- Colour paired with pattern (already a rule for accessibility) also strengthens signaling under glare.

### Gaps

- Effect sizes for the modality principle and for Mayer's segmenting and pre-training medians in the 2021 edition were
  not retrieved. From background knowledge, unverified: modality is among the larger lab effects but shrinks or
  reverses for learner-paced material, which is this case.
- Schneider et al. 2018's pooled signaling effect was not retrieved.
- The pooled effect size for seductive details was not in the retrieved text.
- No retrieved study tests these principles on interactive real-time 3D; the studies use narrated animations, slides
  and diagrams. The expertise-reversal effect (guidance that helps novices can hinder experts) is from background
  knowledge, unverified, and is relevant because the audience mixes students and working developers.

## 4. Interactive simulations: PhET design research and how much guidance

### Takeaway

Unassisted discovery loses to explicit instruction (d = -0.38) while guided or "enhanced" discovery beats other
instruction (d = 0.30); PhET's answer for unsupervised use is to put the guidance into the design itself (implicit
scaffolding: affordances, constraints, feedback) so that the learner's own questions drive exploration. A sim needs
guidance, but it does not need to look like instructions.

### Cited Findings

- Alfieri, Brooks, Aldrich and Tenenbaum (2011, J. Educ. Psychol.) meta-analysed discovery learning: explicit
  instruction beat unassisted discovery (d = -0.38) and enhanced discovery (feedback, worked examples, scaffolding,
  elicited explanations) beat other forms of instruction (d = 0.30), both p < .001.
  — [Paper PDF](https://www.fisme.science.uu.nl/publicaties/literatuur/2011_alfieri_discovery_learning.pdf);
  [summary with the figures](https://texasldcenter.org/?p=364).
  Implication for exhibits: a sandbox with sliders and no goal is the losing condition; every Play beat needs a built-in
  target, feedback number or constraint.
- Lazonder and Harmsen (2016, Review of Educational Research 86(3)) synthesised 72 studies of guidance in inquiry
  learning and found guidance beneficial for learning activities, performance and outcomes; age did not moderate the
  effect of guidance on learning activities or outcomes.
  — [Twente record](https://research.utwente.nl/en/publications/supporting-inquiry-learning-a-meta-analysis/);
  [later paper reporting the age result](https://pmc.ncbi.nlm.nih.gov/articles/PMC6583889).
  Implication for exhibits: adults do not outgrow the need for guidance; "they are developers, they will explore" is
  not supported.
- Earlier simulation-specific work summarised inside that review: adding some form of learner guidance to a simulation
  had a modest positive effect on learning outcomes (d = 0.49) and inquiry skills (d = 0.41). The search summary
  attributed this to de Jong and van Joolingen (1998); the attribution is doubtful and should be checked.
  — [Lazonder and Harmsen full text copy](https://typeset.io/pdf/meta-analysis-of-inquiry-based-learning-effects-of-guidance-3qc3oxe7im.pdf).
  Implication for exhibits: guidance added to a sim is worth roughly half a standard deviation in the studies that
  exist, which is larger than most single multimedia tweaks.
- PhET defines implicit scaffolding as guidance delivered through affordances, constraints, feedback and cues built into
  the tool, in place of explicit prompts, questions or instructions. Its design strategies are grouped under: the
  general concept, students' framing of sim use, enabling sense making, and continued engagement. Scaffolding can be
  faded across a sim's tabs as the student progresses.
  — [Podolefsky, Moore and Perkins, arXiv 1306.6544](https://arxiv.org/abs/1306.6544).
  Implication for exhibits: limit what can be changed (one or two sliders), make the productive action the obvious one,
  and let later exhibits expose more controls than early ones.
- PhET's design research rests on over 200 think-aloud interviews with individual students, typically non-science
  majors, and its central finding (Adams et al. 2008, Part I) is that a sim can be highly engaging and effective, but
  only when the student's interaction is directed by the student's own questioning ("engaged exploration").
  — [Adams et al. Part I](https://phet.colorado.edu/publications/archive/PhET%20interview%20Paper%20Part%20I.htm);
  [National Academies summary](https://www.nationalacademies.org/read/13078/chapter/4).
  Implication for exhibits: the Hook has to raise a question in the learner's head ("how is this running on a phone?")
  because exploration driven by that question is what PhET found to produce learning.
- Part II of the same study gives empirically tested interface guidelines covering layout, tool use, help and
  representations, with a section on intuitive controls (click-and-drag, grabbable objects, sliders, radio buttons and
  checkboxes), derived from comparing several versions of the same sim. The interviews revealed distinct levels of
  usability, the lowest being interfaces that are hard to use even with instruction.
  — [Adams et al. Part II](https://phet.colorado.edu/publications/archive/PhET%20Interview%20Paper%20Part%20II.htm);
  [ComPADRE record](https://www.compadre.org/portal/items/detail.cfm?ID=12270).
  Implication for exhibits: direct manipulation of the thing itself (drag the camera, drag the frustum) beats abstract
  widgets; test each exhibit by watching one person use it cold, which is how PhET found its failures.
- Moore, Herzog and Perkins (2013) used a chemistry sim in a large class with no explicit instructions and found
  students could explore productively without frustration outweighing perceived value.
  — [Chem. Educ. Res. Pract.](https://pubs.rsc.org/en/content/articlehtml/2013/rp/c3rp20157k).
  Implication for exhibits: zero-instruction use is achievable when the scaffolding is in the design; "no text in the
  first ten seconds" is compatible with learning.
- Learner control over sequence and pace in computer-based instruction has almost no average effect on achievement
  (g = 0.05 across 18 studies, Karich, Burns and Maki 2014), with more influence on behavioural outcomes such as
  engagement than on learning; the 1996 Niemiec review found a similar near-zero, slightly negative average.
  — [Education Week report](https://edweek.org/leadership/review-casts-doubt-on-importance-of-learner-control-in-computerized-instruction/2014/05).
  Implication for exhibits: more controls will not teach more; add a control only when changing it shows the idea.

### Inferences

- The five beats map onto guided discovery: Hook and Reveal frame a question, Break it and Play are the constrained
  exploration, Explain is the instruction that follows. The weakest link under this evidence is Play, which as specified
  ("one or two sliders") has constraints but no goal.
- Implicit scaffolding candidates specific to these exhibits: slider ranges that start at the interesting value, a
  default camera path that already shows the effect, a HUD number that reacts to every touch within a frame, controls
  disabled until they matter, and a visible "reset" so exploration is safe.
- "Make it do X" challenges (PhET sims are usually paired with activity sheets that pose such goals; from background
  knowledge) are the least intrusive explicit guidance: one sentence, optional, checkable by the HUD counter.

### Gaps

- The PhET papers' detailed guideline lists and interview observations could not be read: `arxiv.org` and
  `phet.colorado.edu` were not reachable from this session. From background knowledge, unverified: PhET reports that
  explicit step-by-step ("cookbook") guidance reduced exploration and made students answer the question and stop;
  that animation without interaction did not produce the same sense-making; that students who believed they already
  understood a topic explored less; that anything that looks interactive will be clicked; and that game-like or
  irrelevant "fun" features distracted. These are important for the report and should be verified against Part I and
  Part II before being cited.
- Lazonder and Harmsen's own pooled effect sizes by outcome type were not confirmed (from background knowledge,
  unverified: about 0.66 for learning activities, 0.71 for performance success, 0.50 for learning outcomes).
- D'Angelo et al. (2014, SRI) meta-analysis of simulations in STEM, and de Jong and Lazonder's guidance typology
  (process constraints, prompts, heuristics, scaffolds, explanations), were not retrieved.

## 5. Engagement is not learning

### Takeaway

Animation and interactivity help only under specific conditions; the average advantage of animation over static
pictures is small, learners' sense of having learned is a poor and sometimes inverted guide to actual learning, and
hands-on manipulation without generating something is the weak "active" tier of the ICAP framework.

### Cited Findings

- Tversky, Morrison and Betrancourt (2002, Int. J. Human-Computer Studies 57) reviewed animation studies and found that
  apparent advantages of animation over static graphics mostly disappeared once the two conditions conveyed the same
  information; if animation helps, it should be for continuous change, and it must be perceivable and comprehensible.
  — [Paper PDF](https://faculty.washington.edu/aragon/classes/hcde411/w13/readings/Tversky_AnimationFacilitate_IJHCS02.pdf).
  Implication for exhibits: motion earns its place where the concept is itself a change over time (streaming, LOD
  transitions, flocking); for a static relationship (what is inside the frustum) freeze the scene.
- Meta-analyses since then find a positive but small-to-medium average advantage for animation: Hoffler and Leutner
  (2007) report d = 0.37; Berney and Betrancourt (2016) pooled 61 studies, 140 comparisons, N = 7,036 and found an
  overall positive effect with significant moderators.
  — [Hoffler and Leutner 2007](https://wikicap.ulb.be/images/e/ef/Hoffler_Leutner_2007.pdf);
  [Berney and Betrancourt summary](https://tecfa.unige.ch/perso/sandra/pdf/Earli2016_berney_betrancourt_FINAL.pdf).
  Implication for exhibits: do not expect the 3D scene alone to teach; the average gain from "it moves" is small and
  the design around it (cues, pauses, prompts) carries the learning.
- Deslauriers, McCarty, Miller, Callaghan and Kestin (2019, PNAS) randomly assigned physics students to active or
  passive instruction with identical content: students in active classes learned more but rated their learning lower,
  because the effort of active learning was read as a sign of poor learning. Explaining this to students improved their
  attitudes. — [PubMed record](https://pubmed.ncbi.nlm.nih.gov/31484770/);
  [author page](https://kellymiller.scholars.harvard.edu/publications/measuring-actual-learning-versus-feeling-learning-response-being-actively).
  Implication for exhibits: likes, dwell time and "that was cool" are not evidence an exhibit teaches; a smooth exhibit
  can feel more instructive than an effortful one and teach less.
- Chi and Wylie's ICAP framework (2014, Educational Psychologist) classifies overt engagement as passive (attending),
  active (manipulating), constructive (generating something beyond the given material) or interactive (co-constructing
  with a partner), and predicts learning in the order interactive > constructive > active > passive.
  — [Chi and Wylie 2014 PDF](https://chilab.asu.edu/sites/default/files/lcl/chiwylie2014icap_2.pdf).
  Implication for exhibits: dragging a slider is "active", one step above watching; a prediction, an explanation in
  the learner's words, or a self-set goal is what lifts a beat to "constructive".
- ICAP is contested: commentaries note it classifies by overt behaviour and not by cognition, and at least one study
  surfaced in the search found passive learners outperforming the other three modes, contrary to the predicted order.
  — [npj Science of Learning 2023](https://www.nature.com/articles/s41539-023-00197-4.pdf);
  [related study](https://pmc.ncbi.nlm.nih.gov/articles/PMC10652002/) (which of these two reports the reversed order
  was not confirmed).
  Implication for exhibits: use ICAP as a prompt to ask "what does the learner produce here?", not as a ranking that
  guarantees more interaction means more learning.
- Crouch et al. (2004) is also an engagement-is-not-learning result: demonstrations students enjoy produced no
  conceptual gain when merely watched.
  — [Group slides](https://materials.physics.swarthmore.edu/wp-content/uploads/2012/07/BCCEAug06final.pdf).
  Implication for exhibits: the Hook and Reveal as written are spectacle; treat them as motivation and set-up, and
  count learning only from the beats where the learner commits to something.

### Inferences

- The specific risk for these exhibits is fluency: a beautiful scene at 60 fps with a satisfying toggle produces a
  strong feeling of understanding. The cheapest counter is to ask for something the feeling cannot supply: a number, a
  direction of change, or "which of these would be culled?".
- Three conditions under which the literature says interactive visuals do help, restated for this project: the visual
  maps directly onto the concept's structure; the learner can control pace (pause, scrub, step); and attention is
  directed to the relevant change. The Lens, the observer view and freeze-and-fly-out meet all three by design.
- Whether exhibits teach can only be established by testing a learner afterwards (even one question with a delay), not
  by analytics; the device pass measures frames, and nothing in the present plan measures learning.

### Gaps

- Berney and Betrancourt's pooled effect was not confirmed in retrieved text (from background knowledge, unverified:
  g = 0.226, with larger effects when learners did not control pacing in the comparison and for iconic, 3D-like
  content). A later meta-analysis of dynamic versus static visualizations reporting g = 0.23 across 46 studies
  surfaced in search but its citation details could not be confirmed.
- Rozenblit and Keil (2002) on the illusion of explanatory depth was searched for and not retrieved. From background
  knowledge, unverified: people rate their understanding of mechanisms far higher before being asked to explain them
  than after, and the drop is largest for devices with visible parts, which is the situation an X-ray view creates.
- Evidence on fluency from polished video (learners rating fluent lecturers as more instructive without learning more)
  was not retrieved.

## 6. Retrieval practice, self-explanation, spacing and concreteness fading

### Takeaway

Retrieval practice (g about 0.5) and prompted self-explanation (g = 0.55) are the two strongest add-ons and both fit in
a short exhibit as one embedded question or one "why did that happen?" prompt; spacing has to come from the gallery
(later exhibits reusing earlier ideas), and concreteness fading is already the shape of scene-then-Lens-then-plot but
its evidence was not retrieved here.

### Cited Findings

- The testing effect is robust: Rowland's (2014) meta-analysis gives g = 0.50 (95% CI [0.42, 0.58]) for retrieval
  practice over restudy. — [cited in Pan and Sana 2021](https://sc-pan.github.io/pdf/PS_2021.pdf).
  Implication for exhibits: one retrieval question at the end ("what changed when you broke it?") is worth more than a
  sixth caption.
- Bisra, Liu, Nesbit, Salimi and Winne (2018, Educational Psychology Review) meta-analysed prompted self-explanation:
  g = 0.55 across 69 effect sizes from 64 reports, stable across contexts and prompt formats; most participants were
  undergraduates. — [Bisra et al. 2018](https://doi.org/10.1007/s10648-018-9434-x);
  [BPS summary](https://www.bps.org.uk/research-digest/self-explanation-powerful-learning-technique-according-meta-analysis-64-studies).
  Implication for exhibits: after Break it, ask "why did the counter jump?" before showing the caption that answers it;
  even an unanswered, untyped prompt held for a few seconds approximates the condition.
- Interpolated tests in online lectures reduced mind wandering, increased note taking and improved learning (Szpunar,
  Khan and Schacter 2013, PNAS 110(16)). — [Open access](https://pmc.ncbi.nlm.nih.gov/articles/PMC3631699).
  Implication for exhibits: a question between beats keeps attention on the next beat, which matters most for
  unsupervised phone use.
- That result is not uniformly replicated: later work found mixed effects of interpolated testing on mind wandering and
  describes its practical effect on mind wandering as limited.
  — [Cognitive Research: Principles and Implications 2022](https://cognitiveresearchjournal.springeropen.com/articles/10.1186/s41235-022-00372-y).
  Implication for exhibits: justify embedded questions by the retrieval benefit, not by a claim that they hold
  attention.
- Open-ended embedded questions without feedback increased the effectiveness of recorded online lectures, though few
  studies exist. — [J. Computing in Higher Education 2020](https://link.springer.com/article/10.1007/s12528-020-09263-x).
  Implication for exhibits: a question does not need an answer-checking backend to be worth including; the scene can
  be the feedback.
- A meta-analysis of brief quizzes reports comparable effects online (g = 0.69) and in the lab (g = 0.76), with the
  caution that only three included studies ran online.
  — [reported in a 2025 paper](https://pmc.ncbi.nlm.nih.gov/articles/PMC11965562).
  Implication for exhibits: the testing effect probably survives the move to an unsupervised web page, but the online
  evidence base is three studies.
- Prequestions (g = 0.54, specific only) are covered in section 1.
  — [PB&R meta-analysis](https://doi.org/10.3758/s13423-023-02353-8).
  Implication for exhibits: a prediction before and a retrieval question after can be the same question asked twice.

### Inferences

- Feasible inside one exhibit: a prediction (before), a self-explanation pause (after Break it), one retrieval question
  or "make it do X" challenge (end). Not feasible inside one exhibit: spacing, which needs days.
- Spacing and interleaving can be had across the gallery at no content cost: each exhibit's Hook can require recalling
  the previous exhibit's idea (E02 opens with the draw-call counter from E01 and asks what it will read), and the
  shared visual language is itself repeated retrieval of the colour code.
- "Make it do X" goals serve three functions at once: guidance (section 4), generation (ICAP constructive) and
  retrieval. Examples in this domain: "get draw calls under 50 without losing a visible tree", "find a camera angle
  where culling saves nothing", "make the pop-in visible".
- URL-encoded state means a challenge's solved state can be shared or revisited, which gives a route to spaced
  re-exposure without accounts.

### Gaps

- Dunlosky et al. (2013) rating practice testing and distributed practice as high-utility and self-explanation as
  moderate was not retrieved (from background knowledge, unverified), nor was a spacing meta-analysis (Cepeda et al.
  2006).
- Fyfe, McNeil, Son and Goldstone (2014) on concreteness fading was searched for and not retrieved. From background
  knowledge, unverified: it is a theoretical review arguing for a three-step concrete, iconic, abstract progression,
  with supporting experiments mostly in mathematics with children; later tests have been mixed. Evidence strength for
  adults learning software concepts is low.
- No retrieved study measures retention from single-visit web explorables (for example Explorable Explanations,
  Distill, Brilliant-style lessons) with delayed tests.

## 7. Misconceptions and concept inventories in computer graphics

### Takeaway

There is no validated concept inventory for computer graphics, rendering or real-time performance that I could find,
and very little empirical work on graphics misconceptions; the one clear study area is 3D transformations. The list of
misconceptions an exhibit should target will have to be built by the author, and the author's own wrong Predictions are
the best available source.

### Cited Findings

- A 2022 study of introductory graphics students (Suselo, Wunsche and Luxton-Reilly, CSEDU) reports common
  misconceptions about 3D transformations, links them to weak spatial reasoning (students struggle to interpret images
  of transformations and form mental models of their effect), and notes that little other research on student
  difficulties with 3D transformations exists.
  — [Teaching and Learning 3D Transformations in Introductory Computer Graphics](https://www.scitepress.org/Papers/2022/110031/110031.pdf).
  Implication for exhibits: the observer view (seeing your own camera as an object) is aimed at exactly the kind of
  spatial difficulty the literature documents; keep it in every exhibit where a space or a volume is the idea.
- A 2018 Eurographics education paper argues that when practical work uses GPUs and rendering APIs, low-level pipeline
  detail is hidden and students find the raster pipeline less relevant; it reports students learned rendering APIs more
  effectively after an API-free introduction to the pipeline.
  — [Eurographics Education Papers 2018](https://diglib7.eg.org/bitstream/handle/10.2312/eged20181007/047-050.pdf).
  Implication for exhibits: "three is the canvas, not the lesson" (implementing the technique visibly instead of
  calling the library's version) matches the one piece of graphics-teaching evidence found.
- The nearest formal instrument is in a neighbouring field: a 2026 arXiv paper introduces a concept inventory for
  visualization design, built from what instructors want students to learn, in multiple-choice form.
  — [What Do Visualization Instructors Want Students to Learn?](https://arxiv.org/pdf/2608.20090).
  Implication for exhibits: no off-the-shelf graphics question bank exists; if exhibits get embedded questions, they
  must be written and piloted here.
- The ACM curriculum's graphics knowledge area lists the pipeline and scene graphs as fundamentals without addressing
  misconceptions. — [CS2023 GIT knowledge area](https://csed.acm.org/?p=494).
  Implication for exhibits: curriculum documents give topic coverage for a knowledge map, not the wrong ideas to
  attack.

### Inferences

- In the absence of research, candidate misconceptions in this domain (author-generated, to be tested, not cited):
  triangles are the main cost and draw calls are free; the GPU "does not draw" what is off screen without help; culling
  is always a win; LOD is only about distance; a smooth frame rate means little work is being done; streaming latency
  is a network problem only. Each maps onto an existing exhibit's Break it.
- The Prediction-versus-measurement pairs in every `NOTES.md` are a small, real dataset of an informed adult's wrong
  expectations about performance. Collecting learners' prediction taps (section 1) would extend it and is the nearest
  this project can get to a misconception inventory.
- Misconception-targeted design is where prediction prompts pay most (section 1, expectancy violation), so the exhibits
  to prioritise for a prediction prompt are those where the common expectation is wrong.

### Gaps

- No computer graphics concept inventory, and no study of misconceptions about rendering performance, draw calls,
  culling, LOD or streaming, was found in the retrieved results. SIGCSE, ITiCSE, Eurographics Education and SIGGRAPH
  Education proceedings were searched only through general web search, not their own indexes, so absence here is
  suggestive, not conclusive.
- General CS misconception research (program state, notional machines, performance intuition among programmers) and
  physics-education refutation-based teaching were not searched; they may hold transferable method.

## 8. Sequencing, prerequisites, maps and progress across about 30 exhibits

### Takeaway

Evidence that showing learners a map or progress display improves learning is thin: learner control over sequence has
about zero average effect on achievement, and reviews of learner-facing dashboards find little evidence of learning
gains. A prerequisite order is better justified by pre-training and productive-failure logic than by any evidence for
maps themselves.

### Cited Findings

- Learner control of sequence, pace or content in computer-based instruction has a near-zero average effect on learning
  (g = 0.05, 18 studies, 1996 to 2012), varying by age, subject and outcome, with more effect on engagement-type
  outcomes than on achievement; an earlier review found a near-zero, slightly negative average.
  — [Education Week on Karich, Burns and Maki 2014](https://edweek.org/leadership/review-casts-doubt-on-importance-of-learner-control-in-computerized-instruction/2014/05).
  Implication for exhibits: a free-roam gallery neither helps nor hurts learning on average; offer a recommended path
  and let people ignore it.
- A systematic review of learning analytics dashboards (38 studies) found limited evidence of impact on learning
  outcomes, with the larger reported effects on engagement and participation; a separate review found too few
  comparable studies to meta-analyse dashboards at all, and notes that dashboards showing only activity or comparison
  data may not help self-regulation.
  — [Kaliisa et al., arXiv 2312.15042](https://arxiv.org/abs/2312.15042);
  [Int. J. Educ. Technol. High. Educ. 2021](https://link.springer.com/article/10.1186/s41239-021-00313-7).
  Implication for exhibits: a progress map may bring people back, but do not build it expecting it to improve
  understanding; keep it cheap (visited marks in the gallery index) until there is a reason for more.
- An older review of 55 dashboard papers found most were exploratory proofs of concept and called for studies comparing
  design options. — [Schwendimann et al., EPFL](https://infoscience.epfl.ch/record/216917).
  Implication for exhibits: there is no evidence-based dashboard design to copy.
- Mayer-style pre-training (teaching names and characteristics of key components before the main lesson) and PhET's
  fading of scaffolds across tabs both support a deliberate order in which early units teach the vocabulary later ones
  assume. — [Podolefsky, Moore and Perkins](https://arxiv.org/abs/1306.6544);
  [Mayer handout](https://www.unh.edu/teaching-learning-resource-hub/sites/default/files/media/2023-06/itow-research-based-principles-for-designing-multimedia-instruction-mayer.pdf).
  Implication for exhibits: E00 teaching the Lens, observer and HUD before any technique is pre-training; a learner who
  deep-links into E07 needs a ten-second version of it.
- Guidance needs do not fall with age (Lazonder and Harmsen 2016), and instruction-first beats problem-first for
  domain-general skills (Sinha and Kapur 2021).
  — [Age result](https://pmc.ncbi.nlm.nih.gov/articles/PMC6583889);
  [Sinha and Kapur](https://ouci.dntb.gov.ua/works/4KnMgZq7).
  Implication for exhibits: teach the tools (how to read the X-ray) directly and first; reserve discover-before-told
  for the technique itself.

### Inferences

- "One idea per exhibit; if a second idea is needed it gets its own exhibit earlier" is a prerequisite graph in all but
  name. Making it explicit as data (each exhibit lists what it assumes) serves deep-linked arrivals: the exhibit can
  say "this builds on E01" in one line. That is defensible from pre-training evidence even though map displays
  themselves lack support.
- Since most arrivals on a phone will be a single shared link, the gallery order matters less than each exhibit
  standing alone plus one clear "next" suggestion; the near-zero learner-control effect says a single recommended next
  step costs nothing.
- Spacing (section 6) is the strongest reason to care about sequence: order exhibits so that each one reuses a counter
  or view introduced one or two exhibits earlier.

### Gaps

- Searches did not retrieve evidence on knowledge maps or skill trees shown to learners (for example Khan Academy's
  knowledge map), on learning progressions research, on advance organizers or hypermedia overview maps, or on
  progress-bar and goal-gradient effects on completion. From background knowledge, unverified: graphical overviews in
  hypermedia tend to help low-prior-knowledge learners navigate and have mixed effects on learning; mastery learning
  shows medium positive effects in classroom meta-analyses but depends on gating and re-testing, which a public gallery
  will not do.
- No evidence was found on optimal ordering of many micro-lessons for self-directed adults, or on dropout between
  micro-lessons in web explorables.
- Learning styles: no retrieved source this session, but the brief asked for it to be flagged. From background
  knowledge, unverified: matching instruction to a preferred "style" (visual, auditory, kinaesthetic) has not been
  supported in controlled tests (Pashler et al. 2008), so "visual learners" is not a justification for exhibits; the
  multimedia principle (words plus pictures for everyone) is.
