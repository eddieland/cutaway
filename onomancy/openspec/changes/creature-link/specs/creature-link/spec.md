## ADDED Requirements

### Requirement: A session goes into a link and comes back

The system SHALL write a session as a text of letters, digits, and one hyphen.
Under the same content it SHALL read that text back to a session with the same
seed, keyword, log, and state.

#### Scenario: Any farm

- **WHEN** a session with any seed, any keyword, and any log is written and read
- **THEN** the result has the same seed, keyword, log, and state

#### Scenario: A meet with calls

- **WHEN** the log holds an entry with calls, or one without them
- **THEN** the entry comes back with the same calls, or without them

### Requirement: A link that does not hold is refused

The system SHALL refuse a text that does not lead to the state it was written
from. It SHALL NOT throw.

#### Scenario: A cut link

- **WHEN** the end of the text is missing
- **THEN** the portal returns nothing, and the ranch says that the link leads
  nowhere

#### Scenario: Another tuning

- **WHEN** the log replays to another state under the content of the reader
- **THEN** the portal returns nothing

### Requirement: A visit does not change the reader's farm

The ranch SHALL show the creature of a link without a write to the reader's save.
The reader SHALL be able to go on with their own farm.

#### Scenario: A reader with a farm

- **WHEN** a player with a farm opens a link and goes back
- **THEN** their save is the same as before the visit

#### Scenario: A reader without a farm

- **WHEN** a player without a farm opens a link and goes on
- **THEN** the jar holds the word of the creature, and nothing is saved before
  something hatches

### Requirement: The sender knows what the link holds

The ranch SHALL say what a link holds on the page that offers it.

#### Scenario: A farm with past creatures

- **WHEN** the farm has replaced a creature
- **THEN** the page says that the link holds every word the player said to the jar
