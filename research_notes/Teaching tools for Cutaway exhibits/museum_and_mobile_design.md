# Museum exhibit research and phone-first interaction design, applied to Cutaway

Method note for the report writer. Everything below comes from web-search result summaries gathered on
2026-12-02. Direct page fetches failed in this session (archive.informalscience.org, web.stanford.edu and
uxmatters.com were outside the allowed network), so no paper was read in full text. Numbers are quoted as the
search summaries gave them; where a number is second-hand it is marked. Evidence type is tagged on each finding:
`[primary]` peer-reviewed study or original data, `[evaluation]` museum evaluation report, `[meta]` meta-analysis,
`[standard]` normative spec or vendor platform doc, `[company]` self-reported company data, `[secondary]` a summary
of someone else's work, `[opinion]` practitioner guidance without data. Things I recall but could not source in
this session are in the Gaps sections, labelled as unverified recollection, never in Cited Findings.

## Exploratorium research: APE, immediate apprehendability, multiple interactives, inquiry games

### Takeaway

Open-ended exhibits that let visitors drive held people about 2.6 times longer than conventional "planned
discovery" exhibits at the Exploratorium (132 s against 51 s), but adding more interactive features does not
add up: features of equal prominence, and secondary features that hide the main one, measurably damage the
experience. Cutaway's "one reveal, one break-it, one or two sliders" cap is the published remedy, provided the
controls also have a clear order of salience.

### Cited Findings

- `[evaluation]` In the Going APE Phase 1 summative evaluation, average holding time was 132.3 s at APE exhibits
  against 51.1 s at non-APE exhibits, and APE exhibits produced extended engagements more often. —
  [Going APE Phase 1 report](https://archive.informalscience.org/sites/default/files/report_153.pdf).
  Implication for Cutaway: [exhibit] ~50 s is the baseline dwell to beat; the Play beat (sliders with live
  numbers) is the part that buys the second minute, so it must be reachable without reading anything.
- `[evaluation]` A second-phase summative evaluation (Carey Tisdal, Selinda Research Associates, September 2004)
  examined visitor engagement at nine APE exhibits; its figures were not retrieved. —
  [Going APE Phase 2 report](https://archive.informalscience.org/sites/default/files/report_156.pdf).
  Implication for Cutaway: [exhibit] treat the 132 s figure as one evaluation at one museum, not a law.
- `[secondary]` Gutwill describes holding time as "a good proxy for engagement" that does not show what is
  happening in learners' minds and is inaccurate for some people. —
  [Josh Gutwill interview, informalscience.org](https://archive.informalscience.org/engagement/Josh-Gutwill).
  Implication for Cutaway: [gallery] log dwell, but pair it with an action signal (break-it toggled, slider
  moved) before calling an exhibit engaging.
- `[primary]` Allen (2004, Science Education 88, S17-S33) organises a decade of Exploratorium research around
  four issues: immediate apprehendability, physical interactivity, conceptual coherence and diversity of
  learners; she notes a single exhibit typically engages a visitor for about a minute. The search did not return
  her definition of immediate apprehendability (see Gaps). —
  [Stanford EDUC303x summary of Allen 2004](https://web.stanford.edu/class/educ303x/StudentPages.DesignsForLearningStudyingScienceMuseumExhibitsThatDoMoreThanEntertain.html).
  Implication for Cutaway: [exhibit] budget each exhibit for a one-minute visit; anything that needs minute
  three to make sense is in the wrong place.
- `[primary, abstract only]` Allen and Gutwill (2004, Curator), "Designing with multiple interactives: five
  common pitfalls": exhibits with many interactive features can hurt the visitor experience. The pitfalls are
  (1) multiple options with equal salience, (2) features that let several users interfere with one another,
  (3) options that encourage users to disrupt the phenomenon on display, (4) features that make the critical
  phenomenon hard to find, (5) secondary features that obscure the primary feature. A blog summary lists the
  proposed fixes as limiting functionality, segmenting functionality and creating a hierarchy of salience
  (unverified against the journal text). —
  [blog reproduction of the abstract](https://erjunwangblog.blogspot.com/2021/03/designing-with-multiple-interactives.html).
  Implication for Cutaway: [presentation] the reveal, break-it and sliders must not look equally important:
  one primary control visible at a time, the rest revealed by the lesson step that needs them.
- `[primary]` Sandifer (2003, J. Research in Science Teaching 40(2), 121-137) tracked 47 visitors across 61
  interactive exhibits; of four characteristics (technological novelty, user-centredness, sensory stimulation,
  open-endedness) only technological novelty and open-endedness explained variance in mean holding time. —
  [Sandifer 2003 PDF](https://tigerweb.towson.edu/csandife/jrst2003.pdf).
  Implication for Cutaway: [exhibit] "looks too heavy for a phone" is a legitimate novelty hook, and the slider
  should have more than one interesting setting (open-endedness), not just an on and an off.
- `[primary]` The Juicy Question / Inquiry Games work (Gutwill and Allen; NSF-funded 2004-2010; Routledge 2017)
  used a randomised comparison of two game versions against two control conditions. The games train two skills,
  proposing actions and interpreting results; Juicy Question came out best, with better inquiry that was
  learnable in about 20 minutes, and the result was replicated with school field-trip groups. Effect sizes were
  not retrieved. —
  [Group Inquiry at Science Museum Exhibits](https://informalscience.org/research/group-inquiry-science-museum-exhibits-getting-visitors-ask-juicy-questions/);
  [study slides](https://www.slideshare.net/slideshow/fostering-inquiry-in-science-museums/1551167).
  Implication for Cutaway: [presentation] the two trainable moves map onto two caption types: a "propose an
  action" caption ("Drag the slider to 1") and an "interpret the result" caption ("Why did draw calls jump?").
- `[secondary]` A 2013 SRCD talk (Evans and Phillips) cites Humphrey and Gutwill (2005) for the point that
  engagement times at exhibits are often short, with visitors moving quickly from one to the next. —
  [SRCD slides](https://lifeonearth.seas.harvard.edu/sites/projects.iq.harvard.edu/files/lifeonearth/files/srcd-informal-learn-evans-final.pdf).
  Implication for Cutaway: [gallery] make "next exhibit" one tap from inside an exhibit; hopping is the normal
  behaviour, not a failure.

### Inferences

- Cutaway's five beats mix both Exploratorium genres: Hook, Reveal and Break-it are "planned discovery" (one
  intended surprise), Play is APE (visitor-driven). The APE evidence says the longer dwell comes from Play, so an
  exhibit whose sliders are an afterthought will behave like a ~50 s planned-discovery exhibit.
- Pitfall 3 (options that invite disrupting the phenomenon) is what Cutaway's break-it switch does on purpose.
  The difference between a lesson and a pitfall is whether the cost of breaking is visible and reversible in one
  tap; a break-it that leaves the scene in a confusing state reproduces the pitfall.
- Pitfall 2 (multi-user interference) does not transfer to a single-user phone.

### Gaps

- Allen's own definition of "immediate apprehendability" was not retrieved. Unverified recollection: she defines
  it as a quality of a stimulus such that people introduced to it for the first time understand its purpose,
  scope and properties almost immediately and without conscious effort, and recommends user-centred design
  (Norman's natural mappings and affordances) and familiar activity schemas. Verify in Science Education 88(S1).
- Humphrey and Gutwill's book-level findings (who drives activity, question asking, role of labels in APE) were
  not retrieved; only the Phase 1 holding-time contrast was.
- No effect sizes or sample sizes for the Juicy Question randomised study were retrieved.

## Visitor-studies fundamentals: dwell time, Serrell, Falk, Bitgood, fatigue

### Takeaway

Across more than a hundred tracked exhibitions, visitors typically spend 20 minutes or less in a whole
exhibition, skip most elements, and choose by a benefit-to-cost ratio in which perceived effort (text length,
decoding time) weighs heavily. A web gallery of 30 tiles should be designed for a visitor who opens a handful,
not for one who completes it.

### Cited Findings

- `[primary, via secondary summaries]` Serrell's tracking-and-timing meta-analysis (Curator 1997; book 1998)
  pooled 110 exhibitions and 8,507 visitors; 20 minutes or less was the most common total time in an exhibition
  regardless of size or topic. A different summary of a 34-exhibition sample gives a 13-minute average, so the
  sources disagree on the central figure. —
  [Paying More Attention to Paying Attention](https://informalscience.org/paying-more-attention-paying-attention/);
  [Seeing, tracking and timing](https://informalscience.org/wp-content/uploads/2019/02/Seeing_tracking_and_timing.pdf).
  Implication for Cutaway: [gallery] plan the whole gallery visit as a 13-20 minute ceiling, which at about a
  minute or two each is under a third of 30 exhibits; the first screen must surface the best five.
- `[primary, via secondary]` Serrell's two comparison metrics: sweep rate index = exhibition floor area divided
  by mean total time (lower means slower, more engaged visitors), and percentage of diligent visitors = share of
  visitors who stop at more than half of the elements. Lower sweep rate went with more learning-related
  behaviour. —
  [Serrell and Adams 2016 update](https://informalscience.org/wp-content/uploads/2024/01/SA.PA2.FinalDforCAISE2016.pdf).
  Implication for Cutaway: [gallery] the web analogues are exhibits opened per session and share of sessions
  opening more than half; expect the second to be small and do not treat it as the success metric.
- `[primary]` Bitgood's attention-value model: attention moves through capture, focus and engagement, and choice
  is driven by value, defined as a benefit-to-cost ratio; a high-quality long text can lose to a
  medium-quality short one, and panels that take too much time and effort to decode are rarely engaged with. —
  [Bitgood, Exhibition Design that Provides High Value (AAM)](https://www.aam-us.org/wp-content/uploads/2024/04/4EXHSP14Bitgood_ExhibitionDesignthatprovidesHighValues.pdf);
  [Attention and Value (Routledge)](https://www.routledge.com/Attention-and-Value-Keys-to-Understanding-Museum-Visitors/Bitgood/p/book/9781611322637).
  Implication for Cutaway: [gallery] every tile must show its payoff and its low cost up front: a moving
  thumbnail of the hook and a "1 min" cue lower perceived cost more than a better description would.
- `[primary]` Falk's identity-related motivation model sorts visits into explorer, facilitator,
  professional/hobbyist, experience seeker and recharger (formerly spiritual pilgrim); at the California Science
  Center facilitators were 41% and explorers 34%. A published commentary notes identities shift within a visit,
  so they are not stable segments. —
  [Christidou commentary, Papers from the Institute of Archaeology](https://student-journals.ucl.ac.uk/pia/article/id/127/);
  [Falk 2006 visitor motivations](https://pacificsciencecenter.org/wp-content/uploads/2022/11/falk-2006-visitor-motivations.pdf).
  Implication for Cutaway: [gallery] serve three entrances, not one: Tour for explorers, a searchable technique
  index for professional/hobbyists, and a shareable single-exhibit link for experience seekers who came for one
  thing.
- `[primary]` Falk's framework has been applied to US museum websites (Wambold and Spellerberg 2017, J. Digital
  and Social Media Marketing 5(4)); results not retrieved. —
  [RePEc record](https://ideas.repec.org/a/aza/jdsmm0/y2017v5i4p353-369.html).
  Implication for Cutaway: [gallery] the identity lens is at least in use for web visitors, but treat it as a
  design prompt, not validated segmentation.
- `[primary, via secondary]` Davey (2005, Visitor Studies Today 8(3)) defines museum fatigue as "a collection of
  phenomena that present predictable decrease in visitor interest and selectivity", caused by both visitor
  attributes and the setting; object competition and limited attention capacity are eased by lower object
  density and fewer distractions. A blog citing Bitgood's reviews says interest plateaus for about 30-45 minutes
  before dropping (weak source). —
  [Museum fatigue (Wikipedia, citing Davey 2005)](https://en.wikipedia.org/wiki/Museum_fatigue);
  [Davey 2005 record](https://informalscience.org/?p=62003).
  Implication for Cutaway: [gallery] show one wing at a time rather than a 30-tile wall; density of competing
  tiles is itself a fatigue cause.
- `[secondary]` A CHI 2020 paper reports that museum visitors usually engage for two minutes or less even with a
  successful exhibit, and that "interaction blindness" limits how many visitors notice a display is
  interactive. —
  [Roberts et al., Northwestern TIDAL lab](https://tidal.northwestern.edu/media/files/pubs/pn4758-robertsA.pdf).
  Implication for Cutaway: [exhibit] two minutes is a good outcome; put the break-it switch inside the first
  minute, not at the end of the captions.

### Inferences

- Museum dwell figures probably overstate web dwell: a museum visitor has paid, travelled and has nothing else in
  hand, while a phone visitor arriving from a link has a notification one swipe away. The 51 s non-APE baseline
  is better read as an upper-middle expectation for an unsupervised web exhibit.
- Bitgood's cost term transfers directly to load time and download size on a phone: a tile that takes eight
  seconds to become interactive has spent most of its attention budget before the hook starts.
- Fatigue on a phone is also thermal and battery fatigue: the device, not only the visitor, tires after several
  GPU-heavy exhibits, which argues for the same "few, then rest" pacing.

### Gaps

- The "51% solution" could not be sourced. Unverified recollection: Serrell proposed that a thoroughly used
  exhibition has a sweep rate under 300 square feet per minute and at least 51% diligent visitors, and that most
  exhibitions in her sample missed both. Verify in Paying Attention (1998) before quoting.
- Serrell's per-element stop times and the share of elements skipped were not retrieved.
- Falk and Dierking's Contextual Model of Learning (personal, sociocultural, physical contexts over time) was
  not sourced in this session; no finding is cited for it.
- Rounds (2004) on curiosity-driven visitor strategies was not found.
- No study measuring dwell on unsupervised web explorables against museum exhibits was found.

## Label and caption craft

### Takeaway

Short labels get read and long ones do not (50 words is the common ceiling, and visitors rate 50-word labels as
more informative than longer ones); questions on labels change what people do and say, but the effect depends
on the exhibit. Cutaway's 60-word total budget is inside every published guideline; the open choice is what
kind of sentence each of the five captions is.

### Cited Findings

- `[evaluation, via AAM article]` An exhibition that capped labels at 50 words found visitors rated them easier
  to follow, more interesting and more informative than the longer labels of an earlier exhibition. —
  [The Hemingway Effect (AAM Exhibition)](https://aam-us.org/wp-content/uploads/2024/03/10_Exhibition_TheHemingwayEffect.pdf).
  Implication for Cutaway: [presentation] five 12-word captions is a 60-word label delivered in instalments;
  keep the cap and never add a "learn more" paragraph inside the exhibit.
- `[opinion, institutional guides]` Museum writing guides converge on a single "big idea" per exhibition as the
  basis for all content, and on body labels of about 50 words or fewer; visitor research is cited for higher
  reading of 50-75 word labels. —
  [Smithsonian Guide to Interpretive Writing](https://exhibits.si.edu/wp-content/uploads/2021/09/SI-Guide-to-Interpretive-Writing-for-Exhibitions.pdf);
  [Australian Museum, Writing Text and Labels](https://australian.museum/writing-text-and-labels).
  Implication for Cutaway: [exhibit] write each exhibit's big idea as one sentence in the brief before any
  caption; if a caption does not serve it, cut the caption.
- `[primary, via secondary]` Longer signs get less reading time per word: as word count rises, seconds spent per
  word fall. —
  [Visitor Studies Association archive paper](https://archive.informalscience.org/sites/default/files/VSA-a0a1o0-a_5730.pdf).
  Implication for Cutaway: [presentation] show one caption at a time; five captions visible together behave
  like one long label and each gets less attention.
- `[primary]` Hohenstein and Tran (2007, Int. J. Science Education) videotaped three Science Museum exhibits for
  about six hours per condition and coded 464 conversations: adding a guiding question to the label increased
  visitors' open-ended questions at one exhibit (a sectioned Mini) and had no effect at another (the Hiroshima
  bowl). Conclusion: the nature of the exhibit decides whether a question label works. —
  [Hohenstein and Tran 2007 (SSOAR)](https://www.ssoar.info/ssoar/handle/document/13243).
  Implication for Cutaway: [presentation] use a question caption only where the scene can answer it by being
  manipulated; a question the visitor cannot test on screen is dead weight.
- `[primary]` Gutwill and Dancstep (2017, Visitor Studies 20) tested 59 adult-adult and adult-teen dyads at an
  Exploratorium exhibit: share of time in metacognitive talk rose from 13% (baseline label) to 43% with an
  exhibit-specific open question and 42% with a real-world question. —
  [NAAEE research summary](https://eepro.naaee.org/research/eeresearch/using-open-ended-questions-exhibit-labels-enhance-visitor-metacognition).
  Implication for Cutaway: [presentation] spend one of the five captions on a prediction question placed just
  before the break-it switch ("What happens to draw calls?"); this is the best-evidenced single caption move.
- `[evaluation]` Gutwill (2006, Visitor Studies Today 9(1)), on labels for open-ended exhibits: interviews with 60
  visitors led evaluators to prefer labels combining a question with a suggestion, with the caveat that the
  phrasing did not always change behaviour. —
  [Labels for Open-ended Exhibits](https://informalscience.org/research/labels-open-ended-exhibits-using-questions-and-suggestions-motivate-physical-activity/).
  Implication for Cutaway: [presentation] pair question and suggestion in one caption when there is room:
  "How few draw calls can you reach? Drag left."
- `[evaluation]` Outdoor Exploratorium formative testing "challenged our assumptions about text and label
  design". —
  [Outdoor Exploratorium research and evaluation](https://annex.exploratorium.edu/outdoor/research-evaluation.html).
  Implication for Cutaway: [presentation] captions are the cheapest thing to test and the most likely to be
  wrong; watch one person read each before shipping.

### Inferences

- A defensible allocation of five captions, combining the inquiry-games skills with the label findings: (1) what
  to do, an imperative; (2) what to notice, pointing at one on-screen number or colour; (3) a prediction
  question before break-it; (4) what is going on, the one-sentence mechanism; (5) a "so what" or pointer to the
  next exhibit. Captions 1 and 2 should fire only if the visitor has not already done the thing.
- Twelve words is about three to five seconds of reading for an adult; a caption that auto-advances faster than
  that, or that stays on screen while the scene changes under it, will be skipped. Advance on the visitor's
  action, not on a timer.
- Because caption text sits over a moving 3D scene, the reading cost is higher than on a printed label; this
  argues for a fixed caption position and a solid scrim rather than text floating in the scene.

### Gaps

- The Exploratorium's "To do and notice / What's going on" label format is widely used, but no research report
  evaluating that structure was found in this session.
- Serrell's own word-count guidance from Exhibit Labels: An Interpretive Approach was not sourced. One uncited
  page attributes 50-75 words to her; do not quote it as hers without the book.
- No reading-rate figure for labels (words per minute while standing, or on a phone over video) was found. The
  three-to-five-second estimate above is an inference from ordinary adult reading speed, not a cited number.
- No evidence was found on layered labels (headline, then optional depth) in the retrieved material.

## Design for the first seconds: affordances, attract loops, onboarding

### Takeaway

Upfront tutorials do not help and make tasks feel harder (NN/g, n=70); the alternatives with support are
learning by doing and an attract state that makes interactivity obvious. Cutaway's wordless hook is consistent
with this, but only if the scene itself signals that it can be touched.

### Cited Findings

- `[primary, industry research]` NN/g quantitative usability test, 70 users, 4 mobile apps with deck-of-cards
  tutorials: tutorial readers had 91% task success against 94% for skippers, rated tasks harder (Single Ease
  Question 4.92 against 5.49) and were not faster (93.49 s against 85.17 s). Conclusion: tutorials do not make
  users faster or more successful and make tasks seem more difficult. —
  [NN/g, Mobile Tutorials](https://www.nngroup.com/articles/mobile-tutorials/).
  Implication for Cutaway: [presentation] no intro carousel, no "how to use this gallery" screen; E00 teaches
  the tools by being an exhibit, and other exhibits must still work for someone who skipped it.
- `[opinion, industry research]` NN/g: walkthroughs are useful for genuinely novel interaction paradigms such as
  AR, but are dramatically overused; default advice is to skip onboarding when possible. —
  [NN/g, Mobile-App Onboarding](https://www.nngroup.com/articles/mobile-app-onboarding/);
  [NN/g video, Onboarding: Skip it When Possible](https://www.nngroup.com/videos/onboarding-skip-it-when-possible/).
  Implication for Cutaway: [presentation] the Lens drag is the one novel gesture; give it a single in-context
  hint the first time, then never again.
- `[opinion, museum practice]` Te Papa's digital guidance for attractor loops: the idle state must make its
  presence known, make its interactivity obvious and make its content enticing enough that a visitor chooses to
  touch it. —
  [Te Papa digital language system, screensaver](https://dls.tepapa.govt.nz/_pages/principles/screensaver/).
  Implication for Cutaway: [exhibit] the hook is an attract loop: it should include a self-demonstrating motion
  (the Lens circle sweeping on its own, a slider thumb nudging) that stops the moment the visitor touches.
- `[evaluation, practitioner report]` Walker Art Center's multitouch kiosk testing: a number of early testers
  mistook the animated gesture instructions for a menu. —
  [Walker Art Center, Multitouch Kiosks](https://walkerart.org/magazine/multitouch-kiosks-highlight-collection).
  Implication for Cutaway: [presentation] an animated gesture hint must not look tappable; draw it as a ghost
  finger over the scene, not as a card or button.
- `[primary]` "Interaction blindness": many visitors do not notice that a museum display is interactive at
  all. —
  [Roberts et al., CHI 2020](https://tidal.northwestern.edu/media/files/pubs/pn4758-robertsA.pdf).
  Implication for Cutaway: [gallery] tiles should move, and the exhibit's first frame should already show a
  control in the thumb zone, so that "this is a video" is never a plausible reading.

### Inferences

- "Wordless" and "immediately apprehendable" are different requirements. A hook with no text still needs a
  visible affordance (a handle, a thumb-sized control, a ghost-finger cue); otherwise the first ten seconds are
  spectacle and the visitor leaves before discovering the reveal.
- If nothing is touched for roughly the length of the hook, the exhibit should demonstrate the reveal itself
  rather than wait. This is the kiosk attract-loop logic applied per exhibit; the idle threshold is a design
  guess to tune from the analytics below, not a sourced number.

### Gaps

- No study was found that measures how many passers-by an attract loop converts to touch, in museums or on the
  web. The attract-loop guidance above is practice, not measurement.
- Games-industry evidence on contextual hints against upfront tutorials (GDC talks, e.g. on Plants vs. Zombies)
  was not retrieved; the NN/g study is the only quantitative onboarding source here.
- No research on Norman-style affordance signalling specifically for touch 3D scenes was retrieved.

## Phone interaction for 3D and touch explorables

### Takeaway

About half of phone use is one-handed and thumbs do most of the touching, so controls belong at the bottom and
the scene at the top; a full-bleed draggable canvas inside a scrolling page is a known trap whose standard fix
is to stop competing for the one-finger gesture. Standards give hard numbers for target size, drag
alternatives and motion; evidence on daylight legibility is thin but points away from light-on-light
distinctions.

### Cited Findings

- `[primary]` Hoober made 1,333 street observations of phone use over two months ending 8 January 2013. Of
  people touching the screen: 49% one-handed, 36% cradled (one hand holds, the other touches), 15% two-handed.
  In over 40% of all observations the user was not inputting anything. —
  [Hoober, How Do Users Really Hold Mobile Devices? (UXmatters)](https://uxmatters.com/mt/archives/2013/02/how-do-users-really-hold-mobile-devices.php);
  [Roselli summary](https://adrianroselli.com/2013/03/observing-users-with-mobile-devices.html).
  Implication for Cutaway: [presentation] one-thumb operation serves about half of visitors, not all; controls
  must also work for a cradled index finger, so avoid edge-only gestures that assume a thumb.
- `[secondary]` A List Apart's reading of Hoober: thumbs drive about 75% of phone interactions, and only about
  a third of the screen, at the bottom on the side opposite the thumb's base, is effortless to reach. —
  [A List Apart, phone grips figure](https://alistapart.com/1-2-phone-grips-jpg/).
  Implication for Cutaway: [presentation] break-it switch, slider and lesson "next" go in the bottom third;
  HUD numbers, which are read and not touched, go at the top.
- `[standard]` WCAG 2.2 SC 2.5.8 Target Size (Minimum), level AA: pointer targets at least 24 by 24 CSS px, or
  spaced so a 24 px circle on each does not overlap neighbours; the stricter 44 by 44 CSS px is the AAA
  criterion. —
  [W3C, Understanding SC 2.5.8](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum).
  Implication for Cutaway: [presentation] make 44 px the floor for every control and for the slider thumb's hit
  area; 24 px is a legal minimum, not a thumb target.
- `[standard]` WCAG 2.2 SC 2.5.7 Dragging Movements, level AA: anything operated by dragging must also be
  achievable with a single pointer without dragging, unless dragging is essential. —
  [W3C, What's New in WCAG 2.2](https://w3.org/WAI/standards-guidelines/wcag/new-in-22/).
  Implication for Cutaway: [presentation] sliders need tap-on-track or plus/minus steps, the Lens needs
  tap-to-place, and orbit needs step buttons or presets.
- `[standard, vendor docs]` The embedded-map "scroll trap": a one-finger swipe pans the map instead of the page
  and the user can be left with nothing outside the map to grab. Google Maps "cooperative" handling, Mapbox
  `cooperativeGestures`, OpenLayers and Leaflet.GestureHandling all give one finger to the page and two fingers
  to the map, with a hint. —
  [Google Maps Platform, Smart scrolling comes to mobile web maps](https://mapsplatform.google.com/resources/blog/smart-scrolling-comes-to-mobile-web-maps/);
  [Mapbox cooperative gestures](https://docs.mapbox.com/mapbox-gl-js/example/cooperative-gestures.md);
  [OpenLayers two-finger pan](https://openlayers.org/en/latest/examples/two-finger-pan-scroll.html).
  Implication for Cutaway: [presentation] do the opposite of maps and remove the conflict: the exhibit view
  does not scroll, the canvas owns one-finger drag, and the gallery index (which scrolls) contains no draggable
  canvas.
- `[secondary, issue tracker]` CSS `touch-action` has had only partial iOS support, and Google's SDK implements
  cooperative handling without relying on it. —
  [Leaflet issue 5425](https://www.github.com/Leaflet/Leaflet/issues/5425).
  Implication for Cutaway: [presentation] test `touch-action` on the reference iPhone before relying on it;
  this is a device-pass item, not something capture can prove.
- `[standard]` WCAG SC 2.3.3 Animation from Interactions (AAA): motion triggered by interaction can be disabled
  unless essential; technique C39 uses the `prefers-reduced-motion` media query, which reads an OS-level
  setting. Parallax, page transitions and zooms are the named offenders. —
  [W3C, Understanding SC 2.3.3](https://w3.org/WAI/WCAG21/Understanding/animation-from-interactions);
  [W3C technique C39](https://www.w3.org/WAI/WCAG22/Techniques/css/C39.html);
  [MDN, Using media queries for accessibility](https://developer.mozilla.org/en-US/docs/Web/CSS/Media_Queries/Using_media_queries_for_accessibility).
  Implication for Cutaway: [exhibit] under `prefers-reduced-motion`, the reveal's camera fly-out becomes a cut or
  a cross-fade to the observer view; the reveal is essential, the flight is not.
- `[primary]` A 2026 Graphics Interface paper measured colour discrimination on a mobile display at surround
  luminances of 35, 550 and 2000 cd/m2: discrimination thresholds for very light colours rose about 60% from the
  dimmest to the brightest surround, and outdoors the screen is perceived as a relatively dark stimulus. —
  [Graphics Interface 2026 paper](https://cs.uwaterloo.ca/~dvogel/gi2026/papers/1075b.pdf).
  Implication for Cutaway: [presentation] the white-to-yellow end of the LOD heat ramp and the yellow-against-
  lime chunk states are the pairs most likely to collapse in daylight; separate them by line style as well.
- `[secondary, weak]` Older display measurements put phone contrast ratio in direct sun below 1.75, described as
  seriously washed out. —
  [US patent 7853288](https://image-ppubs.uspto.gov/dirsearch-public/print/downloadPdf/7853288).
  Implication for Cutaway: [presentation] the "blueprint" X-ray look (thin bright lines on darkened geometry)
  is the worst case for sun; give lines a minimum width in device pixels and let HUD text sit on an opaque
  plate.

### Inferences

- One-finger camera control: with the canvas owning the drag, orbit around a fixed diorama is the scheme that
  fits one thumb and Cutaway's "island on a dark stage" art direction. Virtual sticks need two thumbs and
  landscape; tap-to-move needs a navigable world. The Lens drag and the orbit drag compete for the same finger,
  so they need explicit modes or distinct start zones (drag on the island moves the Lens, drag on the dark stage
  orbits). This is reasoning from the gesture-conflict evidence, not a tested result.
- Portrait with canvas on top and a bottom control strip follows from the grip data; the observer view as
  picture-in-picture in portrait and side-by-side in landscape or desktop (already in EXHIBITS.md) is consistent
  with it.
- A bottom sheet for captions and controls keeps hands off the scene; an overlay in the centre of the canvas
  covers the thing being taught. No comparative study was found; this follows from the thumb-zone data.
- Gyroscope camera control needs a permission prompt on iOS and conflicts with one-handed use while walking;
  nothing found supports making it a default.

### Gaps

- Apple HIG and Material touch-target sizes were not returned by search. Unverified recollection: Apple
  recommends 44 by 44 pt, Material 48 by 48 dp. Verify on developer.apple.com and m3.material.io.
- Hoober's portrait/landscape split and his later touch-accuracy-by-screen-zone data were not retrieved.
  Unverified recollection: roughly 90% portrait in the 2013 observations, and later work showing people touch
  the centre of the screen most accurately and prefer it, which complicates the simple "thumb zone" picture.
- No comparative usability study of one-finger 3D camera schemes on mobile web (orbit, sticks, tap-to-move,
  gyro) was found.
- Nothing was found on haptics for web content. Unverified recollection: the Vibration API is unavailable in
  iOS Safari, which would make haptics an Android-only garnish.
- Nothing was found on battery, thermal throttling or `Save-Data` / `prefers-reduced-data` behaviour as they
  affect engagement; and no study of dark against light UI polarity in bright ambient light.
- Evidence comparing bottom sheets with overlays was not retrieved.

## Accessibility of interactive visual exhibits

### Takeaway

Cutaway's nine status hues exceed what any published colour-blind-safe categorical palette offers (Okabe-Ito
has eight including black, Tol "bright" seven), and several of its pairs are classic confusions. The project's
existing rule that colour is never the only signal is therefore load-bearing, and the hues themselves should
be drawn from a tested palette.

### Cited Findings

- `[primary, via secondary]` The Okabe-Ito colour-universal-design palette (Okabe and Ito 2008; popularised by
  Wong 2011 in Nature Methods) has eight colours: #E69F00 orange, #56B4E9 sky blue, #009E73 bluish green,
  #F0E442 yellow, #0072B2 blue, #D55E00 vermillion, #CC79A7 reddish purple, #000000 black. —
  [Okabe-Ito hex reference](https://conceptviz.app/blog/okabe-ito-palette-hex-codes-complete-reference);
  [ggokabeito documentation](https://anorien.csc.warwick.ac.uk/CRAN/web/packages/ggokabeito/ggokabeito.pdf).
  Implication for Cutaway: [presentation] map "drawn" to bluish green #009E73 and "rejected" to vermillion
  #D55E00 rather than pure green and pure red; that pair is designed to survive red-green deficiency.
- `[primary, via package docs]` Paul Tol's technical note (SRON/EPS/TN/09-002, issue 3.2, 2021) defines
  bright, vibrant, muted and high-contrast qualitative schemes stated to be colour-blind safe; bright is
  #4477AA, #EE6677, #228833, #CCBB44, #66CCEE, #AA3377, #BBBBBB; his schemes go up to about 12 categorical
  colours at reduced distinctness. —
  [khroma, Paul Tol's colour schemes](https://ftp.fau.de/cran/web/packages/khroma/vignettes/tol.html);
  [khroma README](https://cran.r-project.org/web/packages/khroma/readme/README.html).
  Implication for Cutaway: [presentation] no exhibit should show more than about seven status colours at once;
  the nine-state chunk lifecycle needs pattern and motion (pulse, sweep, flash, cross) to carry states beyond
  that, which EXHIBITS.md already specifies for some.
- `[standard]` WCAG 2.5.7 (drag alternatives) and 2.5.8 (target size) apply to canvas-hosted controls as to any
  other; see the phone section. —
  [W3C, What's New in WCAG 2.2](https://w3.org/WAI/standards-guidelines/wcag/new-in-22/).
  Implication for Cutaway: [presentation] keep every control as a real DOM element in `shell`, outside the
  canvas, so it gets focus, a role and a hit target for free.
- `[primary]` Hohenstein and Tran's finding that label effects depend on the exhibit, and Falk's finding that
  visitor identities shift, both argue against a single assumed visitor. —
  [Hohenstein and Tran 2007](https://www.ssoar.info/ssoar/handle/document/13243);
  [Christidou on Falk](https://student-journals.ucl.ac.uk/pia/article/id/127/).
  Implication for Cutaway: [exhibit] give the lesson two channels: the scene for those who see it, and a text
  description of the current state (counts, what the break-it changed) for those who cannot.

### Inferences

- Likely confusions in the current table under red-green deficiency: green (drawn) against red (frustum) against
  orange (occlusion) against yellow (split) against lime (generating). Under the table's own rules these are
  already split by style (solid tint, wire ghost, box, sweeping bar), which is the right defence; the remaining
  risk is the hierarchy-node trio (green, red and yellow boxes share one shape) and "reachable green outline"
  against "unreachable red hatched outline", where hatching carries the difference.
- The heat ramp (white through yellow and orange to deep red) is monotonic in lightness, which is the property
  that makes viridis and cividis readable without hue; it should survive colour deficiency, but its light end
  is the part the daylight study says degrades first.
- A live 3D scene cannot have static alt text. The practical equivalent is a visually hidden live region fed by
  the same HUD counters ("412 of 20,000 trees drawn; culling off"), updated on state change and not per frame.
- Blue against violet and cyan against blue are close for tritan viewers and on washed-out screens; the table
  uses them for different exhibits (voxel faces, distance rejection, chunk states), which limits co-occurrence.

### Gaps

- WCAG criteria on colour alone (1.4.1), non-text contrast of 3:1 (1.4.11), keyboard operability (2.1.1) and
  pointer gestures (2.5.1) were not retrieved in this session; they are standard and almost certainly apply,
  but are stated here from recollection. Verify at w3.org/WAI/WCAG22/Understanding/.
- No simulation of Cutaway's actual palette under deuteranopia, protanopia or tritanopia was run; the confusion
  list above is reasoning, not measurement. A capture pass through a CVD simulator would settle it.
- No research was found on text alternatives for real-time WebGL or WebGPU scenes, or on universal design
  findings from museum evaluations (for example the Museum of Science, Boston work).
- viridis and cividis source papers were not retrieved.

## Sequencing a collection: wayfinding, choice, tours, progress and gamification

### Takeaway

Whether 30 tiles overload a visitor depends on moderators, and the ones that produce overload (complex option
sets, hard comparisons, no prior preference) describe a newcomer facing unfamiliar technique names exactly.
Completion mechanics have real but double-edged evidence: an early sense of progress raises completion, while
badges and leaderboards have lowered intrinsic motivation and exam scores in a longitudinal classroom study.

### Cited Findings

- `[meta]` Scheibehenne, Greifeneder and Todd (2010, J. Consumer Research): 63 conditions from 50 experiments,
  N = 5,036; mean choice-overload effect "virtually zero" with large variance; prior preferences or expertise
  reduce overload; published studies showed larger effects than unpublished ones. —
  [Scheibehenne et al. 2010](https://abcwest.cogs.indiana.edu/pmwiki/pdf/scheibehenne.options.2010.pdf).
  Implication for Cutaway: [gallery] 30 tiles is not harmful in itself; experts who know what "Hi-Z culling"
  means can be shown everything, so keep a flat, searchable full index.
- `[meta]` Chernev, Böckenholt and Goodman (2015, J. Consumer Psychology): 99 observations, N = 7,202; four
  moderators reliably predict overload: choice-set complexity, decision-task difficulty, preference uncertainty
  and decision goal; with moderators modelled, the overall effect is significant. McShane and Böckenholt (2018)
  found the moderator effects depend on the outcome measure, and Simonsohn et al. (2014) questioned the
  evidential value of the overload literature, so this remains contested. —
  [Chernev et al. 2015 (Kellogg)](https://www.kellogg.northwestern.edu/faculty/research/detail/2015/when-product-assortment-leads-to-choice-overload-a-conceptual);
  [later review, Frontiers in Psychology](https://www.frontiersin.org/articles/10.3389/fpsyg.2022.800528).
  Implication for Cutaway: [gallery] newcomers have maximum preference uncertainty, so give them a default: a
  single prominent "Start the Tour" that removes the choice, with wings and the full grid below it.
- `[primary]` Nunes and Drèze (2006, J. Consumer Research 32(4)), endowed progress: a ten-stamp card with two
  stamps pre-filled is completed more often and faster than an eight-stamp card needing the same effort; the
  effect is moderated by whether a reason is given for the head start. —
  [Nunes and Drèze 2006](https://ideas.repec.org/a/oup/jconrs/v32y2006i4p504-512.html).
  Implication for Cutaway: [gallery] the Tour should count the exhibit the visitor arrived on as already seen
  ("1 of 6"); arrival from a deep link is a legitimate reason for the head start.
- `[primary, via citing papers]` Hanus and Fox (2015), a longitudinal classroom study with badges, a leaderboard
  and coins: the gamified class showed lower intrinsic motivation, satisfaction and empowerment and lower final
  exam scores than the non-gamified class. A systematic mapping study finds badges, leaderboards, competitions
  and points the elements most often reported as causing negative effects, while most gamification studies
  overall report more positive than null or negative effects. —
  [Mapping study of negative effects (arXiv 2305.08346)](https://arxiv.org/pdf/2305.08346.pdf);
  [review of gamification and motivation (PMC8916940)](https://pmc.ncbi.nlm.nih.gov/articles/PMC8916940).
  Implication for Cutaway: [gallery] a quiet "seen" mark on a tile is fine; no badges, points or leaderboards.
  The hard evidence of harm is for exactly those elements.
- `[company]` Duolingo reports that learners who reach a 7-day streak are 2.4 times more likely to return the
  next day; the loss-aversion explanation is commentators' inference, not a published experiment. —
  [Duolingo blog, How the streak builds habit](https://blog.duolingo.com/how-duolingo-streak-builds-habit).
  Implication for Cutaway: [gallery] streaks reward daily return, which is not Cutaway's use (minutes, from a
  link, maybe once); do not build one.
- `[primary, via secondary]` Museum-fatigue research attributes declining attention partly to object competition
  and recommends lower density and fewer distractions. —
  [Museum fatigue (citing Davey 2005, Bitgood)](https://en.wikipedia.org/wiki/Museum_fatigue).
  Implication for Cutaway: [gallery] wings are the density control: four to six tiles per wing on screen, wing
  headers as the advance organiser ("Culling: don't draw what can't be seen").

### Inferences

- The four overload moderators give a checklist for the index. Complexity: tiles of identical layout with one
  moving thumbnail each. Task difficulty: no need to compare; any tile is a fine start. Preference uncertainty:
  a default path. Decision goal: label wings by a question a visitor already has ("Why is it smooth?") rather
  than by technique name.
- Because exhibits follow "one idea each, prerequisites earlier", the Tour is the dependency order. The Tour
  should be short (a "greatest hits" of five or six) with wings as optional side trails; a 30-stop tour collides
  with the 13-20 minute visit ceiling from Serrell's data.
- Deep-link arrival means most visitors start mid-collection. Each exhibit therefore needs the museum
  equivalent of a "you are here" marker and a single onward suggestion, not a return to the lobby.
- A progress indicator that shows "3 of 30" early is discouraging by goal-gradient logic; "3 of 6 in this wing"
  keeps the goal near.

### Gaps

- No museum wayfinding or conceptual-orientation (advance organiser) studies were retrieved; the wing-header
  recommendation rests on fatigue and choice research, not on orientation research.
- No evidence was retrieved comparing guided tours with free choice, or on "trails" and "threads" through
  collections.
- No controlled study of progress bars or completion marks in online learning paths was found, nor any
  peer-reviewed test of streak mechanics; Hanus and Fox was not read directly.

## Evaluating exhibits cheaply

### Takeaway

Museums improve exhibits with small-sample formative testing, mixing cued visitors (invited, then interviewed)
with uncued observation, and accept that findings are specific to the prototype. A one-person web project can
reproduce this with a handful of watched sessions plus a few anonymous counters per exhibit.

### Cited Findings

- `[evaluation]` The Outdoor Exploratorium used iterative formative evaluation with rapid prototyping; its team
  notes such findings inform one prototype in one context and are often not generalisable. Evaluators combined
  interviews of visitors who had used exhibits, visitors cued to use a cluster of three, and unobtrusive
  observation. —
  [Outdoor Exploratorium, Research and Evaluation](https://annex.exploratorium.edu/outdoor/research-evaluation.html);
  [Outdoor Exploratorium research report](https://annex.exploratorium.edu/outdoor/downloads/Outdoor_Exploratorium_Research.pdf).
  Implication for Cutaway: [exhibit] test each exhibit once, early, with whoever is nearby; do not wait for a
  representative sample, and do not carry a fix from one exhibit to all without re-checking.
- `[evaluation, practice]` Cued testing invites a visitor to use the exhibit, cordoned off so they are not
  interrupted; uncued testing lets visitors approach and use it as they wish. Decisions on a new exhibit are
  often made after observing relatively few visitors, and quick formative studies commonly have small
  samples. —
  [Visitor Studies Association paper on cued and non-cued testing](https://archive.informalscience.org/sites/default/files/VSA-a0a1o6-a_5730.pdf);
  [NISE Net formative evaluation, Joyce Ma](https://www.nisenet.org/sites/default/files/catalog/uploads/1644/three_drops_2008_formative_evaluation.pdf).
  Implication for Cutaway: [exhibit] cued = hand someone a phone with the exhibit open and stay silent for one
  minute, then ask what it was showing; uncued = send the link with no explanation and read the counters.
- `[primary]` Serrell's tracking-and-timing method reduces an exhibition to a few comparable numbers (total
  time, stops, share of elements used) from unobtrusive observation of a tracked sample. —
  [Serrell and Adams 2016](https://informalscience.org/wp-content/uploads/2024/01/SA.PA2.FinalDforCAISE2016.pdf);
  [Yalowitz and Bronnenkant, Timing and Tracking](https://informahealthcare.com/doi/abs/10.1080/10645570902769134).
  Implication for Cutaway: [gallery] the web tracking sheet is per session: exhibits opened, seconds in each,
  order, and where the session ended.
- `[primary]` Gutwill's caution that holding time is a proxy, and the APE evaluations' use of behaviour coding
  alongside time. —
  [Josh Gutwill interview](https://archive.informalscience.org/engagement/Josh-Gutwill);
  [Observing APE chapter](https://informalscience.org/?p=64880).
  Implication for Cutaway: [exhibit] log behaviours, not only time: first-touch latency, reveal triggered,
  break-it toggled (and toggled back), slider moved, last caption step reached.

### Inferences

- A minimal, privacy-respecting event set, mapped to the museum measures: attraction power = tile impressions
  to exhibit opens; holding power = seconds with the tab visible; "what do I do?" failure = sessions with no
  touch in the first ten seconds; reveal rate; break-it rate and whether it was switched back; furthest caption
  step (the drop-off step); exit against onward navigation. No identifiers, no cross-session linkage, counts
  aggregated per exhibit and per day. This needs no new dependency: the dev server already receives device
  reports, and production could send one beacon per exhibit visit.
- The cheapest summative measure is the cued one-question interview: "what was that showing you?" If the answer
  does not contain the exhibit's big idea, no analytics number rescues it.
- The exhibit's NOTES.md prediction-then-measurement habit is already a front-end and summative evaluation loop
  for performance; the same file can hold the one-line result of a cued test.

### Gaps

- No source gave a recommended sample size for formative exhibit testing. Unverified recollection: usability
  practice often cites about five users per round (Nielsen); museum sources here say only "relatively few".
- Think-aloud protocols in museum or explorable-explanation evaluation were not retrieved.
- No published example of privacy-respecting analytics for web explorables or online exhibits was found; the
  event list above is an inference from museum measures.
- Front-end evaluation (testing what visitors already believe before building) was not sourced; it would bear
  on which misconceptions each exhibit's prediction question should target.
