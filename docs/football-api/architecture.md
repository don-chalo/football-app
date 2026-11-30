# Arquitectura de football‑api

## Visión de alto nivel

El backend sigue una arquitectura por capas en la que cada capa tiene una única responsabilidad y comunica sus resultados a la siguiente capa a través de interfaces bien definidas.  En TypeScript la tipificación está presente en todas las capas, garantizando que cada módulo solo conoce la firma de los demás sin abrir sus implementaciones concretas.

### Capas principales

| Capa | Responsabilidad | Tecnologías y patrones | Comentarios |
|------|-----------------|-------------------|-------------|
| **Configuración** | Lectura de variables de entorno y creación de objetos de configuración | `dotenv/config`, `Config` exportado en `src/config.ts` | Procesa `PORT`, `MONGODB_URI`, `JWT_SECRET`, `JWT_EXPIRES_IN` y `CORS_ORIGIN` |
| **Repository (DAO)** | Acceso a MongoDB mediante *Mongoose*. | Repositorios que implementan las interfaces `UsersRepo`, `LigasRepo`, etc. | Separa la capa de datos de los servicios. |
| **Servicio** | Lógica de negocio (validaciones, reglas de dominio, orquestación de repositorios). | `createPartidosService`, `createEstadisticasService`, etc. | Patrón *Service Layer* – que reciben repositorios y manejan casos de uso. |
| **Dominio** | Tipos y helpers reutilizables (normas de nomenclatura, hash de id.) | `normalize.ts`, helpers de dominio. | Modulos puntuales que no dependen de ninguna capa superior. |
| **Middle‑ware / Codificación de HTTP** | Estrategias de autorización (roles y *scopes*), manejo de errores y adaptación de entrada/salida. | `auth.ts`, `scope.ts`, `errors.ts`, `asyncHandler`. | Se usa *middleware* de Express con `attachActor` que agrega `req.actor`. |
| **Routes** | Rutas definidas en un `express.Router` con `zod` para validar cuerpos y queries. | `routes.ts` | Cada endpoint está provisto de: 1) validaciones Zod, 2) filtros de autorización, 3) controlador llamando a un servicio. |
| **Bootstrap** | Inicialización de Mongoose, construcción de app y arranque de HTTP server. | `server.ts` | `createApp()` se encarga de montar los middlewares, routers y `errorHandler`. |

## Patrones de diseño

* **Repository/DAO** – `Mongoose*Repo` para encapsular la persistencia.  
* **Service Layer** – `createXxxService` valida la lógica de negocio.  
* **Domain-Driven Design** – tipos/funciones pequeñas en `src/domain/*`.  
* **Middleware DI** – `attachActor`, `asyncHandler`, `requireLigaAccess`.  
* **Authorization Scope** – `ligaFrom*` en `scope.ts` valida que la liga al que se accede pertenece al usuario.

## Resumen de flujo de petición

1. **Request entra** a Express.  
2. **Middlewares** (CORS, JSON, `attachActor`).  
3. **Rutas** verifican body via Zod, autorizan con `requireAdmin` y `requireLigaAccess`.  
4. **Servicio** ejecuta la regla de negocio y usa repositorios.  
5. **Respuesta** devuelta por el controlador, convertida a JSON.

## Estructura de carpetas

```
football-api/
  src/
    app.ts
    config.ts
    http/
    services/
    domain/
    repositories/
    models/
  docs/football-api/architecture.md
```

Con esta vista organizamos por proyecto, manteniendo modularidad y evitando acoplamientos.
