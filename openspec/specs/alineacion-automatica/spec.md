# alineacion-automatica Specification

## Purpose

Alineación automática y equilibrada de los equipos en partidos programados, usando las posiciones y evaluaciones de los jugadores (HU-POS-01) para que ambos equipos queden competitivos.

## Requirements

### Requirement: Automatic alignment link only on scheduled matches
The match workspace SHALL offer an "Alinear automáticamente" link between "Convocatoria y goles" and "Cronología" only while the partido is `programado`. It SHALL NOT appear in `en_juego`, `finalizado` or `suspendido` workspaces.

#### Scenario: Link visible on scheduled match
- **WHEN** an admin opens the workspace of a `programado` partido
- **THEN** they see the "Alinear automáticamente" link between "Convocatoria y goles" and "Cronología".

#### Scenario: Link hidden once the match is not scheduled
- **WHEN** an admin opens the workspace of a partido in `en_juego`, `finalizado` or `suspendido`
- **THEN** the "Alinear automáticamente" link is not shown.

### Requirement: Player pool for the alignment
The conjunto de jugadores a alinear SHALL be the partido's convocados when they exist. When the partido has no convocatorias, an admin SHALL select the players from a selection sheet (name filter, multi-selection) similar to the "agregar-jugador" sheet, with the continue button disabled until at least 10 players are selected (minimum 5 per equipo). Jugadores sin posiciones SHALL be excluded from the selection list and a notice SHALL state how many cannot be aligned. The resulting equipos SHALL differ by at most 1 jugador.

#### Scenario: Selection sheet without convocatorias
- **WHEN** an admin activates "Alinear automáticamente" on a partido without convocatorias
- **THEN** a selection sheet opens, jugadores sin posiciones are not listed, an exclusion notice is shown, and continuing requires at least 10 selected players.

#### Scenario: Existing convocatorias are the pool
- **WHEN** an admin activates "Alinear automáticamente" on a partido that already has convocatorias
- **THEN** the suggestion is generated directly from those convocados, without opening the selection sheet.

### Requirement: Balanced suggested lineup
Each jugador SHALL be assigned to exactly one equipo and one of their loaded posiciones (polifuncionales may play any of their positions), aiming to minimize the difference between the equipos' evaluation sums. Each suggested equipo SHALL meet the minimum formation for its size: with 7 or more jugadores, 1 Arquero, 2 Defensores, 2 Mediocampistas and 1 Delantero; with fewer than 7, at least 1 jugador per posición. When a line cannot be covered by jugadores of that posición, it SHALL be covered by the best-rated sobrante of an adjacent posición (no Arquero → Defensa; no Defensa → Mediocampista; no Mediocampista → Defensa o Delantero; no Delantero → Mediocampista).

#### Scenario: Balanced suggestion with minimum formation
- **WHEN** a valid conjunto de jugadores is aligned
- **THEN** every jugador appears exactly once, in one equipo, with one of their posiciones, equipos differ by at most 1 jugador in size, and both meet the minimum formation for their size.

#### Scenario: Adjacent fallback covers a missing line
- **WHEN** an equipo has no jugador of a required posición but has sobrantes in an adjacent posición
- **THEN** the best-rated sobrante covers that line, showing their real posición in the badge.

### Requirement: Suggestion sheet presentation
The suggestion sheet SHALL list both equipos by lines in order Arquero, Defensores, Mediocampistas, Delanteros. Each jugador SHALL be shown in a single badge with the format `Nombre · POSICION evaluacion` (e.g. `Juan · DEL 7`), ordered by evaluation descending within each line, and each equipo SHALL show its evaluation sum next to its name (e.g. `Alfa: 26 pts`). The sheet SHALL offer "Nueva alineación" (regenerate a different suggestion without saving), "Guardar" and a close (X) control in the top-right corner that discards the suggestion.

#### Scenario: Suggestion sheet content
- **WHEN** a suggestion is generated
- **THEN** both equipos are listed by lines with single badges per jugador and their sums next to the equipo names, plus "Nueva alineación", "Guardar" and "×".

#### Scenario: Close discards the suggestion
- **WHEN** an admin activates the close control
- **THEN** the sheet closes without modifying the partido's convocatorias.

### Requirement: Saving replaces the convocatorias atomically
"Guardar" SHALL replace the partido's convocatorias with the suggested alineación in a single atomic operation, close the sheet and refresh the "Convocatoria y goles" list. If saving fails, the sheet SHALL stay open with the suggestion intact, the previous convocatorias SHALL remain unchanged, and the error SHALL be shown.

#### Scenario: Save replaces convocatorias
- **WHEN** an admin activates "Guardar" on a suggestion
- **THEN** the partido's convocatorias become the suggested alineación, the sheet closes and the list refreshes.

#### Scenario: Save error keeps previous convocatorias
- **WHEN** an admin activates "Guardar" and the save fails
- **THEN** the error is shown, the suggestion remains visible, and the previous convocatorias are unchanged.

### Requirement: Replace convocatorias endpoint
`PUT /partidos/:partidoId/convocatorias` SHALL accept `{ convocatorias: [{ jugadorId, equipoId }] }` and replace the partido's convocatorias atomically: convocatorias not in the list are removed, kept ones may change equipo, and new ones are created. It SHALL only be allowed for admin de partidos on their assigned ligas, only while the partido is `programado`, and SHALL validate entirely before writing: unknown partido or jugador → 404; `equipoId` not the partido's local or visita, duplicated `jugadorId`, or a non-`programado` partido → 422. On any failure nothing SHALL be modified. On success it SHALL return 200 with the resulting convocatoria list.

#### Scenario: Replace convocatorias
- **WHEN** an admin de partidos PUTs a new list for a `programado` partido in one of their ligas
- **THEN** the convocatorias are replaced by that list and the full resulting list is returned.

#### Scenario: Invalid replacement is rejected without changes
- **WHEN** a PUT includes a duplicated jugador, an equipo that is not local/visita, an unknown jugador, or targets a non-`programado` partido
- **THEN** the request fails with 404 or 422 as applicable and the existing convocatorias are unchanged.
