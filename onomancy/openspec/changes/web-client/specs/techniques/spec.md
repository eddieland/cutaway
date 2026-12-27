## ADDED Requirements

### Requirement: What a drill would still teach
`techniqueProspects(creature, content)` SHALL list, in content order, every
technique whose `breeds` include `origin.breed` and whose id is not in
`creature.techniques`, each as `{ technique, drill, shortfall }` where
`drill` is the technique's teaching drill and `shortfall[s]` is
`max(0, requires[s] − stats[s])` for every stat. It SHALL be a pure
function of its arguments, SHALL consume no RNG draw, and SHALL agree with
learning: a prospect whose shortfall is 0 on every stat is exactly one that
`learnTechniques` would append on its drill.

#### Scenario: Prospects agree with learning
- **WHEN** an arbitrary reachable creature is inspected
- **THEN** for every drill, the set of prospects naming that drill with all-zero shortfall equals the set `learnTechniques(creature, drill, content)` appends (fast-check property)

#### Scenario: Shortfall is the distance
- **WHEN** a creature is one point short of a technique's threshold on one stat and at or above it on the rest
- **THEN** that prospect's shortfall is 1 on that stat and 0 on every other

#### Scenario: Nothing left to learn
- **WHEN** a creature knows every technique its breed may know
- **THEN** the list is empty
