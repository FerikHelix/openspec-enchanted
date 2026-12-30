# Spec Delta

## ADDED Requirements

### Requirement: Search notes
The notes page SHALL have a search box and, as its content changes, show only the notes whose text contains it, ignoring letter case and leading or trailing spaces.

#### Scenario: Typing narrows the list
- **GIVEN** the notes "Buy coffee" and "Book room"
- **WHEN** the reader types "COF" in the search box
- **THEN** only "Buy coffee" is shown, without submitting anything or reloading the page

#### Scenario: Clearing the search
- **WHEN** the reader empties the search box, or leaves only spaces in it
- **THEN** all notes are shown in their original order

#### Scenario: Nothing matches
- **WHEN** no note contains the search text
- **THEN** the list is empty

#### Scenario: Adding a note during a search
- **GIVEN** the search box contains "coffee"
- **WHEN** an editor adds the note "Book room"
- **THEN** the search text stays, the new note is saved, and it appears once the search is cleared
