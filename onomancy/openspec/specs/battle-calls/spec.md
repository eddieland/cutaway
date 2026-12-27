# battle-calls Specification

## Purpose
The player's decisions during a battle: the corners where a called battle
stops, the class the opponent leads with, the class the player calls, and the
chance that the creature listens. The calls are data on the entry, so a meet
stays one action (ADR 0018).

Every number the rules below need is a `tuning.json` key under `corner`.

## Requirements

### Requirement: A called battle has corners

The system SHALL hold a corner before the first action of a called battle, and a
second one when either side first falls to half its hit points. In each corner
the opponent SHALL settle on a technique class to lead with.

#### Scenario: An entry without calls

- **WHEN** an entry has no `calls` field
- **THEN** the battle has no corner, and its draws and its result do not change

#### Scenario: A client asks one corner at a time

- **WHEN** a client narrates an entry with one more call than before
- **THEN** every beat up to the next open corner is the same as before

### Requirement: The class that beats the other has an edge

The system SHALL give the side whose lead beats the other's more damage, and the
other side less, until the next corner. A strike beats a ward, a ward beats a
feint, and a feint beats a strike.

#### Scenario: The player reads the tell

- **WHEN** the creature leads with the class that beats the opponent's lead
- **THEN** its blows gain the edge and the opponent's blows lose it

### Requirement: The creature listens or does not

The system SHALL decide with one draw whether the creature follows a call. The
chance SHALL come from its bond and its temper, within fixed limits.

#### Scenario: The creature does not listen

- **WHEN** the draw says that it does not listen
- **THEN** it leads with the stance of the entry, and the log says so
