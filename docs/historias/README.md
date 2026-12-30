# Historias de usuario

Índice de historias de usuario del proyecto, agrupado por funcionalidad.

## Nomenclatura de archivos

```
YYYYMMDD-HU-<ID>-<correlativo>.md
```

| Parte | Descripción |
|---|---|
| `YYYYMMDD` | Fecha de **creación** de la historia. No cambia aunque la historia se modifique o cambie de estado. |
| `HU` | Prefijo fijo de historia de usuario. |
| `<ID>` | Identificador de la funcionalidad, en mayúsculas (por ejemplo `MVP`, `CONV`). |
| `<correlativo>` | Número de la historia dentro de su funcionalidad, con dos dígitos (`01`, `02`, ...). |

Ejemplo: `20261121-HU-MVP-01.md` corresponde a la historia `HU-MVP-01`, de la funcionalidad MVP, creada el 21/11/2026.

Reglas:
- El correlativo es por funcionalidad, no global.
- Una historia que cambia de funcionalidad conserva su nombre de archivo; solo se actualiza el índice.
- Dentro de cada grupo, las historias se ordenan por fecha de creación.

## Estados de una historia

El estado se registra únicamente en la tabla de este índice.

| Estado | Significado |
|---|---|
| **Propuesta** | Historia redactada, aún no aprobada. Puede seguir cambiando. |
| **Aprobada** | Definición cerrada y aceptada. Es la base para el desarrollo. |
| **En desarrollo** | Implementación en curso. |
| **Terminada** | Implementada y verificada según sus criterios de aceptación. |
| **Descartada** | Ya no se implementará. Se conserva el archivo para trazabilidad. |

Flujo habitual: `Propuesta` → `Aprobada` → `En desarrollo` → `Terminada`. Desde cualquier estado puede pasar a `Descartada`.

## Índice

### MVP

| ID | Historia | Estado | Archivo |
|---|---|---|---|
| HU-MVP-01 | Registrar el MVP del partido finalizado | Terminada | [20261121-HU-MVP-01.md](20261121-HU-MVP-01.md) |
| HU-MVP-02 | Visualización del MVP en el detalle del partido | Terminada | [20261122-HU-MVP-02.md](20261122-HU-MVP-02.md) |

### EST

| ID | Historia | Estado | Archivo |
|---|---|---|---|
| HU-EST-01 | Nuevas estadísticas en las tablas de equipos y jugadores | Terminada | [20261122-HU-EST-01.md](20261122-HU-EST-01.md) |

### POS

| ID | Historia | Estado | Archivo |
|---|---|---|---|
| HU-POS-01 | Asociar posiciones y evaluación a jugadores en el mantenedor | Terminada | [20261203-HU-POS-01.md](20261203-HU-POS-01.md) |

### ALN

| ID | Historia | Estado | Archivo |
|---|---|---|---|
| HU-ALN-01 | Alinear automáticamente los equipos en partidos programados | Terminada | [20261204-HU-ALN-01.md](20261204-HU-ALN-01.md) |

### SMR

| ID | Historia | Estado | Archivo |
|---|---|---|---|
| HU-SMR-01 | Registrar eventos de un equipo sin convocatoria ("solo marcador") | Terminada | [20261217-HU-SMR-01.md](20261217-HU-SMR-01.md) |

### CMP

| ID | Historia | Estado | Archivo |
|---|---|---|---|
| HU-CMP-01 | Incluir las alineaciones al compartir por WhatsApp un partido programado | Terminada | [20261221-HU-CMP-01.md](20261221-HU-CMP-01.md) |

### NAV

| ID | Historia | Estado | Archivo |
|---|---|---|---|
| HU-NAV-01 | Página de inicio con actividad | Terminada | [20261230-HU-NAV-01.md](20261230-HU-NAV-01.md) |
| HU-NAV-02 | Página de ligas como directorio | Terminada | [20261230-HU-NAV-02.md](20261230-HU-NAV-02.md) |
| HU-NAV-03 | Agrupación por día e indicios visuales en las tarjetas | Terminada | [20261230-HU-NAV-03.md](20261230-HU-NAV-03.md) |
