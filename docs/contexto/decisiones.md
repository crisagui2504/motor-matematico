# Decisiones técnicas

> Sin historial git en el repo. Estas decisiones se infieren del código, comentarios y README, no de commits. [PENDIENTE: registrar fechas/autoría reales cuando exista control de versiones.]

## D1 — `decimal.js` con precisión arbitraria en vez de `Number`
**Por qué:** el objetivo del proyecto es "cero pérdida de precisión". float64 falla en cancelación catastrófica y enteros > 2⁵³.
**Cómo:** `NumericEngine` es la única puerta a `decimal.js`; los valores viajan como string.
**Descartado:** aritmética nativa de JS.

## D2 — Instancia de Decimal clonada **por request** (`Decimal.clone`)
**Por qué:** la precisión es configurable por request; un `Decimal.set()` global contaminaría requests concurrentes.
**Cómo:** el middleware `/api` crea `NumericEngine`/`SymbolicEngine` nuevos por request. Hay test que verifica no-contaminación.
**Descartado:** singleton global mutable.

## D3 — Contrato JSON único (`mathResult`)
**Por qué:** que el frontend tenga **un solo tipo** que renderizar para todos los dominios.
**Cómo:** `core/contract.js` + `ResultadoPanel` en el cliente; `datos` lleva lo específico de cada módulo (historial, matrices, tablas de verdad, puntos).

## D4 — `valorNumerico` como **string**
**Por qué:** `JSON.parse` degradaría un número a float64, perdiendo dígitos. Documentado en `client/src/app/core/modelos.ts`.

## D5 — Tres motores separados (numérico / simbólico / discreto)
**Por qué:** el motor discreto usa BigInt/booleanos/estructuras; mezclarlo con el pipeline "expresión→número" genera bugs de tipo.
**Cómo:** `DiscreteEngine` no pasa por `NumericEngine`. Combinatoria y teoría de números con **BigInt** (exactos, sin límite) en vez de Decimal (que redondearía).

## D6 — Álgebra lineal escrita a mano sobre Decimal
**Por qué:** no hay un "NumPy con precisión arbitraria" maduro en JS.
**Cómo:** Gauss con pivoteo parcial; se calcula κ∞(A) y se **advierte** en matrices mal condicionadas en vez de devolver un número engañoso. Se reporta residuo ‖Ax−b‖∞ como evidencia.

## D7 — Doble criterio de paro en métodos iterativos
**Por qué:** evitar cuelgues en funciones patológicas (derivada≈0, raíces múltiples).
**Cómo:** tolerancia **y** máx. iteraciones + `advertencias` (incluye diagnóstico de multiplicidad en Newton).

## D8 — Derivación paso a paso propia, verificada contra mathjs
**Por qué:** mostrar la resolución regla por regla (estilo Symbolab), que mathjs no da.
**Cómo:** `derivadaPasos.js` recorre el AST; el resultado se **verifica numéricamente** contra la derivada de mathjs en varios puntos y, si difiere, degrada a pasos simples. La respuesta correcta nunca depende del explicador.

## D9 — Editor de entrada MathLive + conversor propio LaTeX→mathjs
**Por qué:** entrada WYSIWYG (fracciones/raíces reales) con teclado solo de números/letras.
**Cómo:** `latex-a-mathjs.ts` (tokenizador + parser propio) traduce el LaTeX de MathLive; muestra "Interpretado como:" para transparencia y avisa ante símbolos no soportados.
**Descartado:** input de texto plano con teclado de símbolos (era la versión previa).

## D10 — Un solo proceso: Express sirve el frontend compilado
**Por qué:** lanzar todo con doble clic (`.bat`) sin terminal ni dos servidores.
**Cómo:** si existe `client/dist/client/browser`, `app.js` lo sirve como estático con fallback SPA; el `.bat` levanta solo `node src/index.js` y abre el navegador. Dev sigue usando 4200 + proxy.

## D11 — Carga diferida de Plotly y MathLive
**Por qué:** ambos son pesados (Plotly ~4.9 MB); no deben pesar en el arranque.
**Cómo:** rutas lazy + `import()` dinámico de Plotly dentro de la página de gráficas.
