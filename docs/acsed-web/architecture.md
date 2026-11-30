# Arquitectura de ACSED‑WEB

ACSED‑WEB es una SPA de **React** construida con **Vite** y **TypeScript**. La organización de paquetes sigue el patrón *Feature‑based* típico de una aplicación React moderna, con las siguientes responsabilidades principales:

## Estructura de carpetas

```
acsed-web/
  src/
    api/            # Wrapper ~ HTTP client + typed services
    auth/           # Session context + guards
    hooks/          # Custom hooks (ej. filtros, datos de usuarios, etc.)
    components/     # Piezas reutilizables UI: tablas, tarjetas, calendarios
    pages/          # Vistas de nivel alto: ligas, partidos, admin
    styles.css      # Lógica de estilos (Tailwind + archivos de CSS global)
    main.tsx        # Entry-point: <SessionProvider> + <Router>
```

> Todos los archivos utilizan la extensión `.tsx` (React con TypeScript).  Las carpetas `components`, `pages` y `auth` son los componentes con los que se reflejan en la API de la app.

## “Auth” – Contexto global

El componente **SessionProvider** crea un *React Context* (`Ctxt`) con el estado de autenticación y los *misLigas* del usuario.  La API expone la función `login()` que: 1) hace una llamada `POST /auth/login`, 2) guarda el token en `localStorage` y 3) persiste datos del usuario.

### Patrones
- **Context/Provider** – exponer `Session` a toda la app.
- **useCallback/useMemo** – evitar recreaciones de funciones y valores.
- **Persistencia ligera** – guarda datos en `localStorage` sin dependencia de backend.

## Cliente HTTP

`acsed-web/src/api/http.ts` exporta un *HttpClient* con métodos HTTP genericos (`get`, `post`, `put`…); cada servicio (`auth.ts`, `jugadores.ts`, …) define una interfaz y una fábrica.

Valida la tipificación del backend usando los tipos de `../api/types` que fueron creados como transpilados desde el backend.

## Rutas y guards

En `src/App.tsx` se usan `react-router-dom` v6.  Cada ruta publica, `Admin` solo disponible con `RequireAdmin` guard.

Ejemplo de una ruta protegida:

```tsx
<Route path="/admin" element={<RequireAdmin><AdminHomePage /></RequireAdmin>} />
```

El guard `RequireAdmin` lee la propiedad `role` del contexto `useSession()`.

## React‑based component‑based architecture

- **Pages**: componentes de alto nivel que disponen de **hooks** y **components**.
- **Components**: presentacionales y de UI (Botones, Iconos, *TablaEquipos*, etc.).
- **Hooks** personalizados (ej. `useLeaderboard`, `useTimer`).

### Comunicación entre capas
1. La página llama a un *hook* (ej. `useLigaDetail`).
2. Ese hook usa el *service* del API (`services.ligas.get`).
3. El *service* devuelve los datos a través de `HttpClient`.
4. El hook actualiza el estado del componente y se muestra en el *component*.

## Uso de Typescript & Zod
- Los tipos del *frontend* (`src/api/types.ts`) son copias de los del backend.  No se importa el backg data.
- Los componentes usan anotaciones con `FC<Props>` y `type Props = {}`.
- No se usan librerías de *state* externas (Redux, Zustand).  El estado se controla con los hooks de React.

## Testing coherente
- Se usan bibliotecas de pruebas con `vitest` (v20?).  Se encuentra en `src/…/test`.  
- Cada `*_test.tsx` estimula el componente con *React Testing Library*.

## Resumen de patrones de diseño
| Patrón | Evidencia | Propósito |
|--------|-----------|-----------|
| **Context/Provider** | SessionProvider & Session guard | Compartir estado global de auth |
| **Hook custom** | useSession, useLigaDetail etc. | Abstractar lógica de datos |
| **Component re‑usable** | BotonCompartir.tsx, TablaEquipos.tsx | UI coherentes |
| **Services + HttpClient** | services.ts, http.ts | Abstractar llamadas a la API |
| **Routing + Guard** | react‑router v6 + RequireAdmin | Navegación y control de acceso |
| **Política de persistencia** | localStorage | Almacena token y misLigas |

---

Con esta organización queda una base sólida para evoluciones futuras: la capa API se expande sin tocar la UI, y los *components* pueden ser reutilizados de forma aislada.  "
