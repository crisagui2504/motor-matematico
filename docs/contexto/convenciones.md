# Convenciones

## Idioma
- **Código, identificadores, comentarios y mensajes de error en español** (`derivada`, `resolverSistema`, `advertencias`, `errorUsuario`). Se conservan en inglés solo los nombres de librerías/API y términos matemáticos estándar (`mathResult`, `toPlotNumber`, `NumericEngine`).

## Formato
- 2 espacios de indentación, UTF-8, salto de línea final, sin espacios finales (`.editorconfig`).
- Comillas simples en TS (`.prettierrc`, `.editorconfig`), `printWidth: 100`, Prettier con parser `angular` para `.html`.

## Backend (Node ESM)
- Un `index.js` por módulo de dominio; exporta funciones puras con firma `(engines, body)` donde `engines = { num, sym, discrete }`.
- **Todo resultado se construye con `mathResult({...})`** de `core/contract.js`. No devolver objetos ad-hoc.
- **Errores de usuario**: crear `Error` con `err.status = 400` (entrada inválida) o `422` (matemáticamente imposible: singularidad, complejo, singular). Patrón repetido: helper local `errorUsuario(mensaje)` que setea `status = 400`. El handler central de `app.js` traduce status→respuesta; cualquier error sin `status` es 500 y se enmascara.
- **Números**: nunca `Number` nativo en cálculo. Entrar por `num.decimal(string)`, salir por `num.toStringValue()`. `toPlotNumber()` es la única excepción (frontera de gráficas).
- **Precisión**: nunca mutar el `Decimal` global; usar la instancia clonada de `NumericEngine`.
- **Métodos iterativos**: siempre doble criterio de paro (tolerancia + máx. iteraciones) y `advertencias` explícitas.

## Frontend (Angular 22)
- Componentes **standalone** con `imports: [...]`; estado con **signals** (`signal`, `computed`), no `BehaviorSubject` salvo interoperar con HttpClient (`firstValueFrom`).
- Inyección con `inject()`, no constructor params.
- Rutas **lazy** con `loadComponent`.
- Un solo componente de render de resultados (`ResultadoPanel`) consumiendo el contrato; las páginas no dibujan resultados a mano.
- Clases de componente en español (`Calculo`, `Metodos`, `EntradaMath`); selectores `app-*`.

## Patrones prohibidos / evitar
- `Number(...)` sobre valores matemáticos del usuario en el backend (rompe la precisión).
- Mutar `Decimal.set(...)` global (contamina requests concurrentes).
- Devolver un resultado numérico "silencioso" cuando la operación es dudosa: preferir `advertencias` o error 422.
- Nuevos NgModules o estado basado en clases mutables en el frontend.

## Tests
- `vitest` en backend. Archivos en `server/test/*.test.js`.
- Convención de aserción numérica: comparar contra referencias de **50 dígitos** con tolerancia `Decimal` (helper `esperarCerca`). Ver `regresion-numerica.test.js`.
- Tres suites: `api.test.js` (HTTP/contrato), `regresion-numerica.test.js` (por sprint), `puntos-criticos.test.js` (casos que rompen float64). Total **70 tests**.

## Commits
[PENDIENTE: el proyecto no está bajo control de versiones (no hay `.git`); no hay convención de commits observable.]
