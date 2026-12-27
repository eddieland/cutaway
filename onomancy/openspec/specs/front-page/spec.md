# front-page Specification

## Purpose
What the address of the site opens. The ranch is the only page that a player
sees, and older links and saves lead to it (ADR 0021).

## Requirements

### Requirement: The site opens on the ranch

The address `/` SHALL open the ranch. No page that a player sees SHALL link to a
page without the ranch.

#### Scenario: The front page

- **WHEN** a player opens `/`
- **THEN** the ranch opens

### Requirement: Older links and saves still work

The address `/ranch.html` SHALL lead to `/` with the same query and the same text
after the `#`. The ranch SHALL open a farm of the older plain page when it has no
farm of its own. It SHALL NOT change the older save.

#### Scenario: An older link to a creature

- **WHEN** a player opens `/ranch.html#visit=…`
- **THEN** the ranch shows the creature of that link

#### Scenario: An older address of the plain page

- **WHEN** a player without a farm opens `/?seed=7&keyword=pickle`
- **THEN** the jar holds the word, and the creature hatches from that seed

#### Scenario: A farm of the plain page

- **WHEN** the browser holds a farm of the plain page and none of the ranch
- **THEN** the ranch opens that farm, and the older save stays as it was
