# Spec Delta

## MODIFIED Requirements

### Requirement: Delete notes
The system SHALL let admins and editors delete notes, and SHALL refuse deletion by anyone else.

#### Scenario: Editor tries to delete
- **WHEN** an editor tries to delete a note
- **THEN** the note is removed

#### Scenario: Admin deletes a note
- **WHEN** an admin deletes a note
- **THEN** the note is removed

#### Scenario: Viewer tries to delete
- **WHEN** a viewer tries to delete a note
- **THEN** the note stays and the request is refused
