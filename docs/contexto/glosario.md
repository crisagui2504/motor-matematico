# Glosario

## Dominio matemático (ISC)
- **CAS** — *Computer Algebra System*: cálculo simbólico exacto (derivadas, simplificación). Aquí sobre `mathjs`.
- **Precisión arbitraria** — aritmética con N dígitos configurables (`decimal.js`), no float64.
- **Cancelación catastrófica** — pérdida de dígitos al restar cantidades casi iguales; motivo central del proyecto.
- **κ∞(A)** — número de condición (norma ∞) de una matriz; alto ⇒ resultado poco confiable ⇒ se advierte.
- **Residuo ‖Ax−b‖∞** — medida de error de una solución de sistema lineal; se reporta como evidencia de calidad.
- **Doble criterio de paro** — tolerancia + máx. iteraciones en métodos iterativos.
- **Multiplicidad** — orden de una raíz; Newton la diagnostica cuando la convergencia deja de ser cuadrática.
- **Frontera de graficación** — único punto donde un `Decimal` se convierte a `Number` (`toPlotNumber`).

## Entidades / piezas del sistema
- **NumericEngine** (`num`) — única puerta a `decimal.js`; instancia clonada por request con su `precision`.
- **SymbolicEngine** (`sym`) — parser + CAS sobre `mathjs` (BigNumber), genera LaTeX.
- **DiscreteEngine** (`discrete`) — grafos, lógica proposicional, combinatoria y teoría de números con **BigInt**.
- **engines** — objeto `{ num, sym, discrete }` que el middleware crea por request y pasa a cada handler.
- **mathResult** — fábrica del contrato JSON único de salida.
- **ResultadoMatematico** — tipo del contrato en el frontend (`modelos.ts`).
- **Paso** — elemento de `pasos`: `string` o `{ texto, latex }` (resolución explicada).
- **ResultadoPanel** — componente Angular que renderiza cualquier `ResultadoMatematico`.
- **EntradaMath** — editor de expresiones (MathLive) con botones de plantilla.
- **latex-a-mathjs** — conversor del LaTeX de MathLive a sintaxis `mathjs`.

## Campos del contrato JSON
- **ok** — `true` en éxito; el handler de errores devuelve `{ ok:false, error }`.
- **tipo** — discriminador del resultado (`"derivada"`, `"sistema-lineal"`, `"limite"`, …).
- **entrada** — expresión/entrada original legible.
- **valorExacto** — forma simbólica/exacta (string o null).
- **valorNumerico** — valor numérico **como string** (o null).
- **latex** — `{ entrada, resultado }` para KaTeX.
- **pasos / advertencias / datos / precision** — pasos pedagógicos, avisos, payload específico del módulo y dígitos usados.

## Siglas / convenciones internas
- **ISC** — Ingeniería en Sistemas Computacionales (perfil objetivo; guía la cobertura curricular).
- **`errorUsuario(msg)`** — helper que crea un `Error` con `status = 400`.
- **status 400 / 422** — entrada inválida / operación matemáticamente imposible.
- **EDO** — Ecuación Diferencial Ordinaria (módulo de métodos numéricos: Euler/RK4).
- **"puntos de tortura"** — casos límite curriculares en `puntos-criticos.test.js`.
- **Sprint N** — fases del plan original; etiquetan las suites de `regresion-numerica.test.js`.
