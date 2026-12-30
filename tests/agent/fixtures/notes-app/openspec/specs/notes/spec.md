# notes Specification

## Purpose

Lets a team keep shared notes on one page, with roles that decide who may read, add, and delete them.

## Requirements

### Requirement: Add notes
The system SHALL let admins and editors add a note from the notes page.

#### Scenario: Editor adds a note
- **WHEN** an editor submits a note
- **THEN** the note appears in the list for everyone who may read notes

### Requirement: Delete notes
The system SHALL let only admins delete notes.

#### Scenario: Editor tries to delete
- **WHEN** an editor tries to delete a note
- **THEN** the note stays and the request is refused
