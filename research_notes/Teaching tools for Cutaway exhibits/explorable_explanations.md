# Explorable explanations and interactive web articles as a craft

Researched 2 December 2026. Method note for the report writer: in this session direct page fetches were blocked for most
primary hosts (blog.ncase.me, distill.pub, numinous.productions, andymatuschak.org all failed to resolve), so every
finding below rests on web-search excerpts of the linked page or on a named secondary source. Nothing was read in full.
Tags used on each finding:

- **[E]** measured evidence (a study, a logged number). **[T]** testimony (an author's stated opinion or practice).
- **(excerpt)** wording seen in a search excerpt of the primary page. **(secondary)** reported by someone else.
- **(recalled)** widely known item cited to its canonical URL but not re-checked this session; verify before quoting.

Every finding ends with an "Implication for Cutaway" line, as the brief requires.

## What design principles have the leading authors stated explicitly?

### Takeaway

The authors converge on a short list: make the reader curious before explaining, let them act on the real system rather
than a picture of it, keep text and figure tightly bound, never hide essential content behind an interaction, and end
with open play. Almost all of this is testimony from practitioners, not measured evidence.

### Cited Findings

Bret Victor

- [T] (secondary) "Explorable Explanations" (10 March 2011) proposes documents whose readers manipulate the parameters
  of an argument and see consequences in real time; it is framed as encouraging active reading. —
  [Interface Lineage](https://interfacelineage.com/bret-victor-explorable-explanations); date from the
  [explorables list](https://github.com/explorableexplanations/explorableexplanations.github.io/wiki/List-of-Explorable-Explanations);
  primary: [worrydream.com/ExplorableExplanations](https://worrydream.com/ExplorableExplanations/). Implication for
  Cutaway: the slider plus live HUD number is the canonical form; keep the number beside the finger.
- [T] (secondary) The same essay warns that explorables will not catch on if they are hard to author. —
  [search summary of the essay and commentary](https://medium.com/@Max_Goldstein/exploring-explorable-explanations-92f865c8d6ba).
  Implication for Cutaway: the `kit` API is the product as much as any exhibit; exhibit 30 must cost less than 3.
- [T] (excerpt) "Up and Down the Ladder of Abstraction" (October 2011) presents moving deliberately between one concrete
  run of a system and the pattern across all runs; the handout names the moves "step down from the abstraction" and
  "abstract over the parameter". —
  [Victor handout, 2014](https://worrydream.com/2014-05-06/2014-05-06-bret-victor-handout.pdf); primary:
  [worrydream.com/LadderOfAbstraction](https://worrydream.com/LadderOfAbstraction/). Implication for Cutaway: E01's plot
  of CPU time against draw calls is "abstracting over the parameter"; do the same elsewhere: the live scene is one rung,
  a small plot that the slider sweeps is the rung above.
- [T] (excerpt) "Learnable Programming" (September 2012): the environment should let the learner read the vocabulary,
  follow the flow, see the state, and create by reacting and by abstracting; a learner who cannot see what a program is
  doing cannot understand it. — [Learnable Programming](https://worrydream.com/LearnableProgramming/). Implication for
  Cutaway: the X-ray Lens is "see the state"; the shared visual-language table is "read the vocabulary", so E00 should
  teach that vocabulary by use, and a legend should be one tap away in every exhibit.
- [T] (excerpt) "Media for Thinking the Unthinkable" (2013): our representations of a system are how we understand it;
  notes on the talk map Bruner's enactive, iconic and symbolic modes to interactive, visual and symbolic representations
  used together. — [talk page](https://worrydream.com/MediaForThinkingTheUnthinkable/);
  [notes](https://hive.blog/tech/@febuiles/notes-on-media-for-thinking-the-unthinkable). Implication for Cutaway: each
  exhibit already has all three (drag, Lens, counter); link them so touching one highlights the same thing in the other
  two.

Nicky Case

- [T] (excerpt) "How I Make Explorable Explanations" (September 2017) is billed as a three-step guide to teaching
  anything in any medium; step one is to start with a question and make the reader curious enough to care about it. —
  [post](https://blog.ncase.me/how-i-make-an-explorable-explanation/);
  [Patreon copy](https://www.patreon.com/ncase/posts/how-i-make-14469469). Implication for Cutaway: the hook should pose
  a question without text ("how is this running on a phone?"); the reveal answers it.
- [T] (secondary) Case's 2014 "Explorable Explanations" post uses a "Do & Show & Tell" framing and argues that
  withholding an explanation can make the explorable more effective; pick a first experience that everything later
  builds on. — [Case 2014](https://blog.ncase.me/explorable-explanations/);
  [summary](https://stefy.substack.com/p/explorable-explanations). Implication for Cutaway: this is direct support for
  the beat order Hook, Reveal, Break it, Play, Explain, with captions last.
- [T] (excerpt and secondary) "Explorable Explanations: 4 More Design Patterns" (20 June 2018) names Puzzle It Out
  (example: SineRider), Bets (risk, sets up a counterintuitive twist; used in The Evolution of Trust), Role Playing (for
  humanities topics) and Sandbox (a big simulation with little guidance, best placed at the end). —
  [post](https://blog.ncase.me/explorable-explanations-4-more-design-patterns/); pattern names 2 to 4 confirmed only
  through [a translation](https://www.gcores.com/articles/155428). Implication for Cutaway: "Bets" maps onto the human's
  Prediction in `NOTES.md`; consider a one-tap viewer bet before the break-it switch ("how many draw calls without
  instancing?").
- [T] (excerpt) The Evolution of Trust (July 2017) states its length up front: "playing time: 30 min". It has no timer
  and no fail state, and ends in a sandbox. — [words file](https://ncase.me/trust/words.html);
  [review](https://boringwebsites.blog/posts/the-evolution-of-trust-the-website-that-teaches-the-game-theory-of-trust-by-letting-you-play-it).
  Implication for Cutaway: show an honest duration on each gallery card ("2 min"); never punish a wrong move.

Amit Patel, Red Blob Games

- [T] (excerpt) "Little Design Things": colours in a diagram match the colours of the words and code that refer to them;
  controls are coloured to match what they control; direct manipulation of the thing itself is usually better than a
  slider; ideally controls are designed so bad states cannot be reached. —
  [Little Design Things](https://www.redblobgames.com/making-of/little-things/). Implication for Cutaway: caption words
  such as "rejected" take the ghost's red; slider limits are clamped so no setting can hang a phone (E01 already caps
  its worst case).
- [T] (excerpt) Same page: as mobile reading grew he moved to one-column layouts; capturing touch-drag stops scrolling
  but can trap a fast-scrolling reader on a diagram, and he says he has no good fix. —
  [Little Design Things](https://www.redblobgames.com/making-of/little-things/). Implication for Cutaway: a full-screen
  exhibit with no page scroll sidesteps the trap; the gallery list must never host live draggable canvases.
- [T] (excerpt) Tutorials work best when he needed the technique for a real project; writing "making of" pages exposed
  inconsistencies that he then fixed across old pages. —
  [Five Year Mission, 2016](https://simblob.blogspot.com/2016/12/five-year-mission.html);
  [What I did in 2023](https://simblob.blogspot.com/2023/12/what-i-did-in-2023.html). Implication for Cutaway: the
  per-exhibit `NOTES.md` plays the "making of" role; keep it.

Bartosz Ciechanowski

- [T] (secondary; no interview found) Readers who inspected the pages report hand-written, unminified JavaScript and
  WebGL with no dependencies (one article counted at 6,493 lines), real-time simulation rather than video, and parity
  between phone and desktop. — [HN on Sound](https://news.ycombinator.com/item?id=33249215);
  [note](https://mkalvas.com/notes/202412181227). Implication for Cutaway: the strongest exemplar in the field uses the
  same dependency-light approach; it is viable.
- [T] (secondary, low confidence) Each article is said to take months, by one account up to a year, because he learns
  the subject to the level where he can model it. —
  [archive note](https://ryanorban.com/notes/bartosz-ciechanowski-blog/);
  [profile](https://www.coolpeoplestories.com/bartosz-ciechanowski-interactive). Implication for Cutaway: thirty
  exhibits at that depth is not realistic; the fixed five-beat template and shared kit are what make the scope
  plausible.

Distill

- [T] (excerpt) "Communicating with Interactive Articles" (Hohman, Conlen, Heer, Chau; Distill, 11 September 2020) names
  five affordances: connecting people and data, making systems playful, prompting self-reflection, personalising
  reading, and reducing cognitive load. — [article](https://distill.pub/2020/communicating-with-interactive-articles/);
  [abstract record](https://mlanthology.org/distill/2020/hohman2020distill-communicating/). Implication for Cutaway:
  exhibits use "playful systems" and "reduce cognitive load"; "personalising" is cheap to add (the HUD already shows
  this device's own numbers; say so).

Matuschak and Nielsen

- [T] (secondary) "Why books don't work" (May 2019): books and lectures rest on "transmissionism", have no explicit
  theory of how people learn, and push the work onto the reader's metacognition; the answer is media built around how
  people learn, not better prose. — [essay](https://andymatuschak.org/books/);
  [summary](https://www.masterhowtolearn.com/2021-01-30-why-books-dont-work-constructivism-over-transmissionism/).
  Implication for Cutaway: watching a pretty demo is transmission too; break-it and a bet make the viewer do the
  thinking.

Josh Comeau

- [T] (excerpt) Blog and course platform share one MDX stack; widgets are not from a widget library but ordinary web
  code, with one reusable component for the shell and controls composed per widget. The course has about 170 videos,
  225,000 words and over 500 widgets and exercises. He warns MDX is overkill for an ordinary blog. —
  [How I Built My Blog, 2024](https://www.joshwcomeau.com/blog/how-i-built-my-blog-v2/). Implication for Cutaway: one
  shared control shell, many small bespoke figures, is the same split as `shell` and `kit` versus exhibits.
- [T] (secondary) He frames good lessons as giving learners a chance to struggle first. —
  [podcast](https://badass.dev/podcast/course_builders/engaging-learners-with-a-chance-to-struggle-with-josh-w.-comeau).
  Implication for Cutaway: supports break-it before explain.

Sam Rose

- [T] (excerpt) Posts take one to three months, go bottom-up from the simplest case, and every figure is a full
  simulation, not a GIF or video. He uses a palette that survives several colour deficiencies and includes colour-blind
  readers in pre-publish review. He defends small details as memorable moments. — [samwho.dev](https://samwho.dev/);
  [podcast](https://www.fafo.fm/animating-the-stack-with-sam-rose/);
  [thread, June 2024](https://x.com/samwhoo/status/1799198325104906465). Implication for Cutaway: matches the "colour is
  never the only signal" rule; add a colour-blind reviewer to the device pass.

Brilliant, Mathigon, 3Blue1Brown, The Pudding

- [T] (excerpt) Brilliant pretests: the learner tries to find a solution before learning the procedure; problem solving
  is the centre of the lesson; hints never hand over the answer. Its "6x more effective" figure is the company's own
  claim with no independent source found. — [About](https://brilliant.org/about/);
  [How Brilliant teaches math](https://brilliant.org/resources/choosing-brilliant/how-brilliant-teaches-math/);
  [FAQ](https://brilliant.org/faq/). Implication for Cutaway: one prediction prompt per exhibit is the cheapest version
  of pretesting.
- [T] (excerpt) Mathigon aims to be "more active, personalised and fun", gives every course a narrative, and describes a
  format combining textbooks, videos, manipulatives and interactive software. — [About](https://nl.mathigon.org/about);
  [whitepaper](https://static.mathigon.org/whitepaper.pdf). Implication for Cutaway: a thread through the gallery (same
  island, same town) is the narrative.
- [T] (excerpt) Grant Sanderson calls his videos a "supplemental intuition builder", not a replacement for doing; in
  2021 many videos gained written, interactive versions. —
  [Dropbox interview](https://blog.dropbox.com/topics/work-culture/grant-sanderson-channels-his-passion-for-math-into-marvelously-i);
  [announcement](https://x.com/3blue1brown/status/1423042442207531011). Implication for Cutaway: the hook is the
  video-like part; do not expect it alone to teach.
- [T] (excerpt) The Pudding (Russell Goldenberg, April 2017): design for mobile first because it forces you to pare the
  piece down. — [Responsive scrollytelling best practices](https://pudding.cool/process/responsive-scrollytelling/).
  Implication for Cutaway: design each exhibit in portrait first, then spend desktop space on the observer view.

### Inferences

- Cutaway's five beats are close to a synthesis of Case (question, withhold, sandbox), Brilliant (attempt first) and
  Victor (see the state). The one thing those authors do that Cutaway does not yet do is ask the viewer to commit to a
  guess.
- Every exemplar that reads well on phones (Ciechanowski, Rose, Patel) is single-column with self-contained figures and
  no hover; none depends on a framework for the figures themselves.

### Gaps

- The remaining steps of Case's three-step guide, and Case's first "design patterns" list, were not retrieved.
- No first-person account of Ciechanowski's process was found; everything about it is second-hand.
- No design statements were found for Seeing Theory, Setosa or Neal.fun, nor the list of Mathigon's nine principles.
- Victor's exact wording was not re-read; quote only after checking worrydream.com.

## Which recurring patterns work, with examples and evidence?

### Takeaway

Measured support exists for three things: prediction before reveal, linking text to figure, and discrete steps over free
vertical scroll for comprehension. The rest (scrubbing, sandbox last, progressive unlocking, autoplay with takeover) is
practitioner consensus without controlled evidence.

### Cited Findings

- **Predict, then reveal ("Bets", "You draw it").** [E] (excerpt) Kim, Reinecke and Hullman (CHI 2017, best paper):
  people prompted to predict data and explain the gap did better on recall and comprehension than controls, including
  people with little prior knowledge. — [Explaining the Gap](https://idl.uw.edu/papers/explaining-the-gap). [T] Case's
  "Bets" pattern, above. Implication for Cutaway: before the break-it switch, offer a three-choice guess of the counter;
  show the gap.
- **Linked text and figure.** [E] (excerpt) Zhi, Ottley and Metoyer (EuroVis 2019, 180 crowdsourced participants):
  interactive linking between text and visualisation significantly raised engagement, and participants preferred it. —
  [Linking and Layout](https://diglib.eg.org/handle/10.1111/cgf13719);
  [open copy](https://par.nsf.gov/servlets/purl/10334145). [T] Patel's colour-matched words, above. Implication for
  Cutaway: each caption should highlight its referent in the scene (pulse the ghost boxes, flash the counter) and
  tapping a HUD counter should highlight what it counts.
- **Stepper versus scroll.** [E] (excerpt) Same study: the slideshow layout gave better comprehension than vertical
  scroll, and better recall when combined with linking; participants preferred the slideshow. —
  [Linking and Layout](https://diglib.eg.org/handle/10.1111/cgf13719). Implication for Cutaway: the stepped lesson
  engine is the better-evidenced choice; do not move to scroll-driven captions.
- **Scrollytelling.** [E] (excerpt) Tjärnhage et al. (ECCE 2023): readers rated a scrollytelling version of one long
  article higher on perceived engagement than a static version; one article, younger readers, three participants
  negative. — [paper](https://dl.acm.org/doi/10.1145/3605655.3605683). [T] Goldenberg: whether scrollytelling improves
  comprehension "is up for debate, but it doesn't hide content"; keep it when transitions carry meaning, stack when
  steps stand alone; avoid `vh` units for step sizes because mobile toolbars resize. —
  [The Pudding](https://pudding.cool/process/responsive-scrollytelling/). Implication for Cutaway: use scroll only in
  the gallery; if the gallery animates on scroll, size by measured pixels, not `vh`.
- **Do not hide essentials behind interaction.** [E] and [T], see the critique section (Tse, Aisch). Implication for
  Cutaway: the reveal must also happen on its own if the viewer does nothing.
- **Play before explanation; withhold the explanation.** [T] Case (2014), Brilliant, Comeau, all above. No controlled
  study found for explorables specifically. Implication for Cutaway: keep captions as the fifth beat and keep them
  optional.
- **Sandbox at the end.** [T] Case (2018) recommends a full sandbox last; most of Case's pieces end with one. —
  [4 More Design Patterns](https://blog.ncase.me/explorable-explanations-4-more-design-patterns/). Implication for
  Cutaway: after the last caption, unlock every control and say so with one word, not a panel.
- **Guided challenge or goal ("Puzzle It Out").** [T] Case names SineRider; Brilliant centres lessons on problems.
  Implication for Cutaway: one optional goal per exhibit expressed as a counter target ("get draw calls under 10") fits
  the HUD without new UI.
- **Direct manipulation over sliders; scrubbable numbers.** [T] Patel prefers dragging the thing itself. Victor's Tangle
  library made numbers in prose draggable (recalled). —
  [Little Design Things](https://www.redblobgames.com/making-of/little-things/);
  [Tangle](https://worrydream.com/Tangle/). Implication for Cutaway: where the parameter is spatial (frustum angle, LOD
  distance), drag the frustum or ring in the observer view; keep the slider as the one-thumb fallback. The HUD number
  itself can be the scrub handle.
- **Small, constrained controls with safe ranges.** [T] Patel: make bad states unreachable. Implication for Cutaway:
  already a rule (two sliders, capped worst case); keep it.
- **Stated duration and no fail state.** [T] Case, The Evolution of Trust. Implication for Cutaway: duration on the
  gallery card; break-it is always reversible with the same switch.
- **Simulation, not video.** [T] Rose and Ciechanowski both render live. Implication for Cutaway: already the design; a
  recorded tour can cover the non-interacting majority (below).

### Inferences

- "Autoplay with takeover" is the pattern that reconciles the evidence that most readers do not interact with the
  testimony that interaction teaches: the exhibit performs its own hook and reveal, and any touch hands over control. No
  study of this pattern was found; it follows from Tse's rules plus Case's practice.
- Progressive unlocking of controls (Lens first, then break-it, then sliders) is implied by Case's "first experience as
  foundation" and Brilliant's one-idea-at-a-time sequencing, but no source names or measures it.
- Before/after wipes and small multiples have no source in this session; Cutaway's Lens wipe is a before/after wipe, and
  the desktop side-by-side observer view is a two-panel small multiple.

### Gaps

- No evidence or testimony was retrieved for: figure pinned while text scrolls (as distinct from scrollytelling in
  general), before/after wipes, small multiples, progressive unlocking, or autoplay with takeover.
- Effect sizes for Zhi et al. and Kim et al. were not seen; only abstracts.
- McKenna et al., "Visual Narrative Flow" (EuroVis 2017), is relevant to stepper versus scroller but its findings were
  not retrieved: [paper](https://miriah.github.io/publications/narrative-flow.pdf).

## What is the critique, and what fraction of readers actually interact?

### Takeaway

The best-known number is that about 15% of New York Times readers clicked a prominent button in two 2015 graphics. The
lesson its own source draws is narrower than "interactivity is dead": never put essential content behind a click, and
budget for the cost of every platform. The second critique is cost: Distill stopped because the format burned out its
volunteers.

### Cited Findings

- [T] (secondary, consistent across sources) Archie Tse, NYT deputy graphics editor, Malofiej, March 2016, "Why We Are
  Doing Fewer Interactives". Three rules: if you make the reader click or do anything other than scroll, something
  spectacular has to happen; if you make a tooltip or rollover, assume no one will ever see it; if you make something
  interactive, remember that getting it to work on all platforms is expensive. —
  [slides repo](https://github.com/archietse/malofiej-2016);
  [Baur, "The death of interactive infographics?"](https://medium.com/@dominikus/the-end-of-interactive-visualizations-52c585dcafcb);
  [Nieman Lab, March 2016](https://www.niemanlab.org/2016/03/at-the-malofiej-infographics-world-summit-the-best-form-of-storytelling-is-often-static/).
  Note: the brief attributes "The death of interactive infographics" to Tse; that title is Dominikus Baur's post about
  Tse's talk. Implication for Cutaway: break-it has to be spectacular (a visible stutter and a counter that jumps), and
  nothing may depend on hover.
- [E] (excerpt) Gregor Aisch, "In Defense of Interactive Graphics" (31 March 2017): the "85% ignore" claim came from his
  own measurement of the share of readers who clicked a prominent button in a couple of 2015 NYT graphics. The other
  readers still saw the graphic. "Not everything is crucial and 15% of readers isn't nobody." If something is crucial,
  do not make the user click or hover for it. —
  [vis4.net](https://www.vis4.net/blog/in-defense-of-interactive-graphics/). Implication for Cutaway: plan for roughly
  one viewer in seven touching a control unprompted; the hook and reveal must teach the idea to the other six.
- [T] (secondary) A Malofiej 2016 report quotes Tse that a graphic may need redesigning two or three times to work on
  desktop and mobile; a Knight Lab piece describes newsrooms simplifying graphics and removing tooltips and buttons on
  mobile. —
  [Knight Lab, June 2016](https://knightlab.northwestern.edu/2016/06/20/limited-connectivity-including-readers-whose-only-access-might-be-a-mobile-phone/).
  Implication for Cutaway: one layout system in `shell` for portrait, landscape and desktop, not per-exhibit CSS.
- [E] (excerpt) Conlen, Kale and Heer (EuroVis 2019) instrumented three Idyll articles in the wild and logged over
  50,000 sessions, comparing desktop with mobile and finding reading patterns common across articles; standard analytics
  are too coarse to see this. The specific rates were not retrieved. —
  [paper page](https://idl.uw.edu/papers/idyll-analytics);
  [dissertation](https://digital.lib.washington.edu/researchworks/items/5d615042-1f87-433e-9f04-1e2554a8bc97/full).
  Implication for Cutaway: the only way to know whether break-it gets pressed is to log it; see infrastructure.
- [T] (excerpt and secondary) Distill hiatus (2 July 2021): volunteer editors often spent 50 or more hours improving a
  single article; reasons given were burnout, structural friction, and doubt that journal publication changed how
  institutions value such work; the editors expect self-publication to be the future of the form. A commenter estimates
  50 to 200 hours of visualisation work per article. — [Distill Hiatus](https://distill.pub/2021/distill-hiatus/);
  [HN thread](https://news.ycombinator.com/item?id=27718054). Implication for Cutaway: cost per exhibit is the main risk
  to thirty of them; hold the template fixed.
- [T] (secondary) Matuschak, "Why books don't work": explanation alone, however vivid, assumes transmission. Matuschak
  also keeps a note titled "Interaction is a cost center in interface design"; its text was not retrieved. —
  [essay](https://andymatuschak.org/books/); [note](https://notes.andymatuschak.org/z179DabP631i5Mjf2DBMwoS).
  Implication for Cutaway: each control must earn its place; "one or two sliders" is the right ceiling.
- [T] (excerpt) Hohman et al. open their survey by synthesising education, journalism and visualisation research on the
  form; its challenges section was not retrieved. —
  [article](https://distill.pub/2020/communicating-with-interactive-articles/). Implication for Cutaway: none beyond the
  above until that section is read.

### Inferences

- The 15% figure measures clicks on a button inside a news article reached from a home page. A gallery whose visitors
  came to play should do better, but there is no number for that context in this research.
- Tse's third rule is the one that bites hardest for WebGPU: the explanation card for unsupported devices is part of the
  cost, and so is the WebGL 2 fallback.

### Gaps

- The rates of interaction, by device, from Conlen et al. were not obtained. The dissertation PDF is at
  [mathisonian.com](https://mathisonian.com/static/papers/authoring-and-publishing-interactive-articles.pdf).
- No source was found for which designs raise interaction rates, beyond the testimony above.
- Tse's slide wording was confirmed only through others' quotations.

## Phone-first: touch, portrait, scroll versus drag, thumb reach, performance

### Takeaway

Published guidance is thin and comes almost entirely from Amit Patel and The Pudding. The core problem is the conflict
between page scroll and canvas drag; the known fixes are `touch-action: none` on the whole figure, pointer events with
capture, and enlarged invisible hit areas.

### Cited Findings

- [T] (excerpt) Patel, "Implementing draggable objects" (2023): use pointer events, which unify mouse and touch; pointer
  capture replaces document-level listeners and is the default on touch; a one-finger drag scrolls the page unless
  `touch-action: none` is set, and setting it only on the small draggable handle behaved badly, so set it on the
  diagram. — [making-of/draggable](https://www.redblobgames.com/making-of/draggable/). Implication for Cutaway:
  `touch-action: none` on the exhibit canvas, pointer events only, set once in `kit`.
- [T] (excerpt) Patel: give small draggable things an invisible larger hit area, with `pointer-events: none` on the
  visible mark so touches reach the area beneath. —
  [draggable examples](https://www.redblobgames.com/making-of/draggable/examples.html). Implication for Cutaway: in the
  observer view, pick against inflated bounds, not the drawn line.
- [T] (excerpt) Patel: keep event handling separate from state handling so the same drag logic serves mouse, touch and
  constraints. — [draggable examples, 2024](https://www.redblobgames.com/blog/2024-04-17-draggable-examples/).
  Implication for Cutaway: fits the layers: `shell` turns pointers into intents, exhibits never see DOM events.
- [T] (excerpt) Patel: capturing drags can trap a reader who is scrolling fast; no good solution. —
  [Little Design Things](https://www.redblobgames.com/making-of/little-things/). Implication for Cutaway: the exhibit
  view should not scroll at all; exit is a button within thumb reach.
- [T] (excerpt) Goldenberg: start with mobile; do not size steps in `vh`; decide per piece between keeping the
  scroll-driven layout and stacking. — [The Pudding](https://pudding.cool/process/responsive-scrollytelling/).
  Implication for Cutaway: applies to the gallery page only.
- [T] (secondary) Readers report Ciechanowski's pieces work as well on phones as on desktop. —
  [HN on Mechanical Watch](https://news.ycombinator.com/item?id=31261533). Implication for Cutaway: parity is achievable
  with hand-written WebGL; it is the bar.
- [T] (excerpt) A general WebGL guide recommends pausing the render loop when the canvas is off screen or the tab is
  hidden. — [search summary](https://animatedwebs.com/academy/webgl-and-3d-heroes). Implication for Cutaway: gallery
  cards are still images or short clips; only the open exhibit renders.

### Inferences

- Camera orbit and Lens drag both want one finger. Since nobody publishes a fix, the least surprising rule is a mode:
  one finger moves whatever the current beat is about, and two fingers always orbit.
- Controls belong in the bottom third in portrait, since every source that discusses phones assumes one column and a
  thumb; no source measured thumb reach for explorables.

### Gaps

- No published guidance was found on thumb-reach zones, portrait layout of controls, or mobile GPU budgets for
  explorables specifically. Ciechanowski's handling of sliders and off-screen figures is undocumented by him.
- Mobile versus desktop interaction rates exist in Conlen et al. but were not retrieved.

## Authoring infrastructure, and which ideas suit a dependency-light project

### Takeaway

The tools differ, but the ideas that recur are few: one source compiled to several formats, instrumented reading, heavy
work moved to build time, a shared control shell, and reader-controlled motion. All can be copied as ideas without a
dependency.

### Cited Findings

- [E] (excerpt) Fidyll (Conlen and Heer, arXiv May 2022): after interviewing seven experts, a compiler that takes one
  narrative source plus parameterised graphics and emits several formats, including interactive articles, data videos
  and slideshows; it cut non-narrative markup by 80 to 90% against Idyll. —
  [arXiv 2205.09858](https://arxiv.org/abs/2205.09858). Implication for Cutaway: write a lesson as data (steps, each
  naming control values and a camera pose); the same data can drive the stepper, an autoplay tour, the capture shots and
  the share thumbnail.
- [E] (excerpt) Idyll analytics (2019): instrumentation was added by the markup language itself, so authors got
  per-widget logs free; an open plugin stores to Firebase. —
  [idyll-analytics](https://github.com/idyll-lang/idyll-analytics). Implication for Cutaway: the lesson engine and `kit`
  controls can count beats reached and controls touched; the existing device-report path (`.lab/device.ndjson`) is a
  place to send counts in development. A production collector would be a new service and needs a decision.
- [T] (excerpt) Observable Framework: a static-site generator whose data loaders run at build time in any language, so
  pages ship snapshots and stay fast; text and figure code live together. —
  [What is Framework?](https://observablehq.com/framework/what-is-framework);
  [Willison, March 2024](https://simonwillison.net/2024/Mar/3/interesting-ideas-in-observable-framework/). Implication
  for Cutaway: same idea as `tools/bake`; precompute anything a phone should not.
- [T] (excerpt) Comeau: MDX with a single reusable widget shell; not worth it for a plain blog. —
  [How I Built My Blog](https://www.joshwcomeau.com/blog/how-i-built-my-blog-v2/). Implication for Cutaway: no MDX;
  captions of twelve words do not need a document format.
- [T] (excerpt) Rose keeps all visualisation code in a separate open repository; Ciechanowski ships readable, unminified
  source. — [Rose interview](https://writethatblog.substack.com/p/sam-rose-on-technical-blogging);
  [HN on Sound](https://news.ycombinator.com/item?id=33249215). Implication for Cutaway: link each exhibit to its
  `technique.ts`; a learner-readable source file is part of the exhibit.
- [T] (excerpt) Reduced motion: `prefers-reduced-motion` can be read in CSS and JavaScript and changes live; the advice
  is a reduced variant, with instant transitions in place of scroll-driven or damped camera moves. —
  [web.dev](https://web.dev/articles/prefers-reduced-motion);
  [WCAG 2.3.3](https://www.w3.org/WAI/WCAG21/Understanding/animation-from-interactions);
  [Frontend Masters](https://frontendmasters.com/blog/virtual-scroll-driven-3d-scenes/). Implication for Cutaway: under
  reduced motion, the reveal fly-out becomes a cut and hooks stop swaying; captions and counters carry the lesson.
- [T] (excerpt) A whole scene in one canvas leaves nothing in the DOM for observers or assistive technology. —
  [Frontend Masters](https://frontendmasters.com/blog/virtual-scroll-driven-3d-scenes/). Implication for Cutaway: keep
  HUD counters, captions and controls as real DOM in `shell` with labels and live regions; the canvas gets a text
  alternative naming what the scene shows.
- (recalled) Other tools named in the brief, cited to their home pages and not re-checked: Tangle (draggable numbers in
  prose) [home page](https://worrydream.com/Tangle/); Scrollama (step enter and exit events from IntersectionObserver)
  [home page](https://github.com/russellsamora/scrollama); Mafs (React components for interactive maths)
  [home page](https://mafs.dev/); Motion Canvas (animations written as TypeScript generator functions, with a timeline
  editor) [home page](https://motioncanvas.io/); Theatre.js (a keyframe sequence editor whose state exports as JSON)
  [home page](https://www.theatrejs.com/); Manim Slides [home page](https://github.com/jeertmans/manim-slides); Living
  Papers [home page](https://idl.uw.edu/living-papers-paper/intro/index.pdf); Curvenote
  [home page](https://curvenote.com/). Implication for Cutaway: adopt none; the transferable ideas are a tour as a JSON
  list of keyframes (Theatre.js) and a lesson as a generator that yields between steps (Motion Canvas), both a few dozen
  lines without a library.

### Inferences

- Deep-linkable state is already a checklist item. Extending the same serialised state to "lesson step N" gives
  shareable links to a specific beat and makes a recorded tour just a list of such states with durations.
- A share card per exhibit can come from the existing capture run: the first phone shot is the thumbnail.
- Embeddable figures (an exhibit in an iframe with a `?embed` flag that hides the gallery chrome) follow from the
  URL-state rule at almost no cost, and are how explorables spread through other people's posts.

### Gaps

- No source was retrieved on deep-linked state, embeddable figures, replayable tours or share cards as practised by the
  named authors; the points above are inference.
- Canvas accessibility guidance (fallback content, ARIA on canvas) did not surface beyond the single-canvas problem; MDN
  and WAI-ARIA should be read directly.
- The entries tagged (recalled) are from memory, not from this session's sources.

## Spaced repetition and memory features embedded in explanations

### Takeaway

Quantum Country showed that readers who keep reviewing retain most answers for months at a cost of roughly a third to a
half more reading time, but most readers do not keep reviewing, the figures are self-graded lower bounds, and its
authors later concluded the original design does not transfer to most other reading.

### Cited Findings

- [E] (excerpt) "How can we develop transformative tools for thought?" (Matuschak and Nielsen, October 2019): six months
  after release, 195 users had demonstrated one full month of retention on at least 80% of the cards in the first essay;
  the essay has 112 questions; by the sixth review readers averaged about 54 days of demonstrated retention per
  question. — [essay](https://numinous.productions/ttft/);
  [working note](https://notes.andymatuschak.org/zt1TyUANyt84UkQVBJjWEGZ3JUd2HP92r65). Implication for Cutaway: the
  effect is real for committed readers of a dense technical primer; Cutaway's ten-second-hook audience is not that
  audience.
- [E] (excerpt) Funnel: in the first half of 2019, 29% of readers who finished the in-text level went on to finish the
  one-month level; by early 2020 "several hundred" readers had shown a month or more of retention. —
  [working note](https://notes.andymatuschak.org/zt1TyUANyt84UkQVBJjWEGZ3JUd2HP92r65). Implication for Cutaway: expect
  under a third of even the engaged to return; do not build accounts and schedules for that.
- [E] (excerpt) First delayed review, pooled: 86% remembered at one week (138 readers, 6,381 reviews) and 81% at two
  months (50 readers, 1,744 reviews). —
  [Patreon letter, 30 November 2021](https://notes.andymatuschak.org/zLMSaF4f9LoF9RR8HGxpyKN). Implication for Cutaway:
  note the shrinking N; these are survivors, not all readers.
- [E] (excerpt) Cost: the working notes put the overhead at 35 to 50% of reading time. Caveats from the authors:
  demonstrated retention is an approximate lower bound, and reviews are self-graded. —
  [working note](https://notes.andymatuschak.org/zt1TyUANyt84UkQVBJjWEGZ3JUd2HP92r65);
  [Patreon letter, 28 February 2022](https://notes.andymatuschak.org/z93QR51f6HAUPLVDxE6KT1T). Implication for Cutaway:
  a five-caption exhibit could carry at most one recall prompt at that ratio.
- [T] (excerpt) Later lessons: the mnemonic medium "won't work as originally designed in most other reading contexts";
  readers need control over which prompts they collect, and the original design was "implicitly authoritarian"; cloze
  prompts frustrated readers of non-technical texts; it can work for technical textbooks. —
  [lessons note](https://notes.andymatuschak.org/zG29usta2L9LLjkVbnvCzcV);
  [reader control](https://notes.andymatuschak.org/z3XqmAYKcD411jZgBik9oyXgcrarXycADWVeh);
  [letter, 14 October 2022](https://notes.andymatuschak.org/zFcmVJAwG2YaEvJVxDM6Emc). Implication for Cutaway: do not
  embed spaced repetition.
- [T] (excerpt) Brilliant ends a level with a 10 to 15 problem review mixing earlier material. —
  [How Brilliant teaches math](https://brilliant.org/resources/choosing-brilliant/how-brilliant-teaches-math/).
  Implication for Cutaway: the cheap version of retrieval practice is structural: a later exhibit opens by asking the
  viewer to recognise an earlier idea ("which ghosts are these?") in the shared visual language.

### Inferences

- The part of this work that transfers is retrieval, not scheduling. The shared visual language makes every later
  exhibit a recall test of the earlier ones at no cost; a predict-first prompt gives the testing effect in the moment
  (supported by Kim et al. above).
- A "wing recap" exhibit that mixes three earlier break-it switches would be the gallery's equivalent of Brilliant's
  level review, but under the YAGNI rule it should wait until a wing exists.

### Gaps

- No comparison group: Quantum Country's numbers describe self-selected readers who kept reviewing; no controlled result
  against plain reading was retrieved.
- No retrospective from 2023 to 2026 on Orbit or the mnemonic medium was found.
- The essay's own wording on time cost and on the limits of explorable explanations was not read directly.
