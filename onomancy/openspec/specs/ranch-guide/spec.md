# ranch-guide Specification

## Purpose
The rancher who meets a new player, teaches by doing, and then is quiet. The
book that keeps what she said, and the pictures in it. All of it is presentation
over the facts of the portal.

## Requirements

### Requirement: The rancher explains the place at the gate

The ranch SHALL open with the rancher at the gate for a player who has no farm.
She SHALL say what the place is in at most three short lines. The jar SHALL be
the next thing the player can use.

#### Scenario: A first visit

- **WHEN** a player with no farm and no list of lessons opens the page
- **THEN** the rancher speaks at the gate, and one tap leads to the jar

#### Scenario: A player who knows the way

- **WHEN** the player says at the gate that they know the way
- **THEN** the jar opens, and no lesson appears later

### Requirement: One idea at a time, when it first matters

The ranch SHALL show a lesson in the panel of the choice it is about. A panel
SHALL hold at most one lesson. A lesson SHALL hold at most two sentences.

#### Scenario: The first supper

- **WHEN** the supper panel opens for the first time
- **THEN** it holds the lesson about food, and every choice still works

#### Scenario: Two lessons are due

- **WHEN** two lessons are due in one panel
- **THEN** the panel shows the first, and the second waits for the next panel

### Requirement: Nobody is taught twice

The page SHALL keep the list of lessons that were given. It SHALL NOT show a
lesson again. A player whose farm has no list of lessons SHALL count as a
player who knows them.

#### Scenario: A second life

- **WHEN** a player raises a second creature
- **THEN** the lessons of the first life do not appear

#### Scenario: A farm from before

- **WHEN** a page finds a farm and no list
- **THEN** no lesson about the basics appears

#### Scenario: Small talk

- **WHEN** a month has nothing to explain and the rancher has not spoken in it
- **THEN** she MAY say one small thing about herself or the creature, at most once in three months
- **AND** she says each of them once, and none after "Stop explaining"

### Requirement: The book holds what was explained

The page SHALL have a book. The book SHALL hold the text of each lesson that was
given, and SHALL NOT show the text of one that was not. The player SHALL be able
to turn the lessons off and on there.

#### Scenario: A lesson in the book

- **WHEN** the player opens the book after the first supper
- **THEN** the page about food is there

### Requirement: The guide changes nothing in a farm

The rancher, the book, a pat, a treat, and a picture SHALL NOT dispatch an
action. They SHALL NOT hide or disable a move that the portal lists.

#### Scenario: Lessons on and off

- **WHEN** the same moves are played with lessons and without them
- **THEN** the two saves are equal

### Requirement: The book keeps pictures

The page SHALL put a picture in the book on the first day of a creature, at a
win that raises its rank, and once at each goodbye. The player SHALL be able to
take one in any month, as soon as the book is open. A browser with no room for a picture SHALL lose the
picture and SHALL keep the farm.

#### Scenario: The first day

- **WHEN** the player takes a new creature home
- **THEN** the book holds a picture of it

#### Scenario: No room

- **WHEN** the browser refuses to store a picture
- **THEN** the oldest pictures go first, and the save does not change
