# Errores conocidos y gotchas

Inferidos del código, comentarios y tests.

## Precisión y numérico
- **Nunca `Number()` sobre valores del usuario en backend.** Rompe la garantía del proyecto. Única excepción: `NumericEngine.toPlotNumber()` en `graphing/`.
- **No mutar el `Decimal` global** (`Decimal.set`): contamina requests concurrentes con otra precisión. Usar siempre la instancia de `NumericEngine`. Hay test que lo vigila.
- **Rango de precisión 4–200.** Fuera de rango, `NumericEngine` lanza 400. `MAX_PRECISION` viene de env.
- **Límites: la profundidad de acercamiento se topa a `precisión/3`** a propósito. Acercarse más al punto entra en la "zona de basura numérica" por cancelación (ver comentario en `calculus/limite.js`). Subir ese tope reintroduce el bug que resuelve.
- **CDF normal (statistics)**: la serie de erf sufre cancelación (crece ~e^(t²)); se calcula con dígitos extra y se redondea al final. No "optimizar" quitando esos dígitos.

## Comportamiento matemático "correcto pero sorprendente"
- **Muchas operaciones devuelven `valorNumerico: null`** (resultados puramente simbólicos o estructuras discretas). El frontend debe tolerarlo (lo hace `ResultadoPanel`).
- **Errores 422 son esperados**, no bugs: `sqrt(-4)` (complejo), `1/0`/`log(0)` (singularidad), matriz singular, bisección sin cambio de signo. Deben mostrarse como mensaje, no como crash.
- **Eigenvalores**: método de la potencia; con eigenvalores complejos (p. ej. matriz de rotación) **no converge y advierte** — es correcto, no un fallo. El residuo ‖Av−λv‖ delata al cociente de Rayleigh.
- **Newton en raíces múltiples** converge lento y **diagnostica la multiplicidad**; no interpretar la advertencia como error.
- **Integral con singularidad interna** (p. ej. `tan(x)` cruzando π/2): devuelve advertencia de error alto, no un número fiable.

## Frontend / entrada
- **El editor emite `''` si el LaTeX no se puede traducir.** Las páginas validan `expresion.trim()` antes de llamar al API; si envías vacío verás el aviso, no una llamada.
- **`latex-a-mathjs.ts` cubre un subconjunto curricular.** Símbolos fuera de la tabla lanzan aviso en español. Al añadir notación nueva hay que extender el tokenizador/parser.
- **MathLive necesita sus fuentes** servidas en `assets/mathlive-fonts` (configurado en `angular.json` copiando `node_modules/mathlive/fonts`). Si faltan, el editor se ve mal.
- **Plotly no es ESM**: el build emite un *warning* de "not ESM / CommonJS" en `graficas.ts`. Es conocido y no rompe.

## Operación / lanzador
- **El `.bat` sirve el build, no el código fuente vivo.** Cambios en frontend requieren `npm run build`; si el server ya corría, reiniciarlo. (`app.js` solo sirve estáticos si existe `client/dist/client/browser`.)
- **Ruta del build fija**: `client/dist/client/browser` relativa a `server/src`. Si Angular cambia la carpeta de salida, el modo un-proceso deja de servir el frontend (cae a solo-API).
- **El `.bat` usa `curl` y `ping`** para esperar al server; en Windows sin `curl` en PATH fallaría la detección. Evitar `timeout` redirigido (ya se cambió a `ping` por incompatibilidad con stdin redirigido).

## Proyecto
- **No hay control de versiones** (`.git` ausente) pese a existir `.gitignore`. Sin historial ni respaldo: [PENDIENTE: `git init`].
- **Ubicación con espacios y OneDrive** (`…/Escritorio/calculadora`): cuidado con rutas al scriptear; OneDrive puede sincronizar `node_modules`/`dist` si no se excluye.
- **README parcialmente desactualizado**: dice "37 tests" y su árbol omite `graphing/`, `limite.js`, `derivadaPasos.js`, `bases`/`teoria-numeros` y la página de gráficas. Fuente de verdad: el código (70 tests).
