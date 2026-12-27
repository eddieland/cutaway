## ADDED Requirements

### Requirement: The play mode speaks to the creature
The play mode SHALL accept `play <pastime>`, `praise`, `scold`, and `lineage`.
The first three SHALL dispatch through the portal, and a refusal SHALL print
the sim's reason. `lineage` SHALL print the lineage view and change nothing.

#### Scenario: Praise with nothing to praise
- **WHEN** the player types `praise` before the month's regimen action
- **THEN** the output is `refused no_moment` and the state does not change
