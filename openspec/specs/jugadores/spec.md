# jugadores Specification

## Purpose

Global catalog of players with minimal data, reusable across equipos and partidos since players can represent different teams over the year.

## Requirements

### Requirement: Jugador model with unique name
The system SHALL manage jugadores with `id`, `nombre` and `posiciones`; `nombre` SHALL be UNIQUE case-insensitive and required. `posiciones` is a list of `{ posicion, evaluacion }` where `posicion` is a closed list (`arquero` | `defensa` | `mediocampista` | `delantero`) and `evaluacion` is a required integer between 1 and 10 (no decimals), without duplicate posiciones. Jugadores created via create/bulk have `posiciones: []`.

#### Scenario: Create jugador
- **WHEN** an admin posts a jugador with a unique nombre
- **THEN** the system returns 201 with id, nombre and `posiciones: []`.

#### Scenario: Duplicate jugador rejected
- **WHEN** an admin posts a jugador whose nombre matches an existing one case-insensitively
- **THEN** the system returns 409.

#### Scenario: Update jugador with posiciones (HU-POS-01)
- **WHEN** an admin calls `PUT /jugadores/:id` with `{ nombre, posiciones }` where posiciones has at least one entry with a valid integer evaluacion 1-10 and no duplicates
- **THEN** the system updates nombre and posiciones and returns the jugador with its posiciones.
- **WHEN** an update (PUT/PATCH) would leave the jugador with no posiciones, a missing/invalid/non-integer evaluacion, or duplicate posiciones
- **THEN** the system returns 400 and does not save.
- **WHEN** a `PATCH /jugadores/:id` omits `posiciones`
- **THEN** the existing posiciones are kept (validated as above).

### Requirement: Bulk creation
The system SHALL support bulk creation via `POST /jugadores:bulk` (or equivalent) accepting a list of nombres and creating all valid ones, reporting per-item errors for duplicates without rolling back the valid ones, OR document atomic behavior explicitly.

#### Scenario: Bulk create several jugadores
- **WHEN** an admin posts a list of three unique nombres
- **THEN** the system creates all three and returns 201 with their ids.

### Requirement: Public listing and admin CRUD
`GET /jugadores` SHALL be public; `POST/PUT/PATCH/DELETE` SHALL require admin role.

#### Scenario: Public list jugadores
- **WHEN** an anonymous client calls `GET /jugadores`
- **THEN** the system returns the jugador list with status 200.
