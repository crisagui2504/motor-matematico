# Motor Matemático Universal (CAS + Numérico)

Sistema de cálculo matemático con **cero pérdida de precisión**: todos los cálculos corren
sobre aritmética de precisión arbitraria (`decimal.js`), nunca sobre `Number` (float64) de JavaScript.

**Stack:** Angular 22 · Node.js + Express · (MongoDB pendiente, Sprint 8)

> **En resumen:** cálculo simbólico (derivadas con LaTeX), métodos numéricos (Newton-Raphson,
> bisección, RK4, interpolación, mínimos cuadrados), álgebra lineal con aviso de matrices mal
> condicionadas, matemáticas discretas (tablas de verdad, combinatoria exacta, Dijkstra) y
> estadística (distribuciones normal/binomial/Poisson, regresión). La precisión es configurable
> por petición (4 a 200 dígitos) y el backend tiene **70 tests** de regresión numérica contra
> valores de referencia de 50 dígitos.
>
> Hecho por **Rodrigo Aguilar** · Ingeniería en Sistemas Computacionales (TESE) · [GitHub](https://github.com/crisagui2504)

## Arquitectura

```
calculadora/
├── server/                 Backend Express (ESM)
│   ├── src/
│   │   ├── core/
│   │   │   ├── NumericEngine.js    Única puerta a decimal.js. Un clon aislado POR REQUEST
│   │   │   │                       (Decimal.clone({precision})) — nunca se muta el global.
│   │   │   ├── SymbolicEngine.js   CAS sobre mathjs (parser + derivadas simbólicas + LaTeX),
│   │   │   │                       configurado con BigNumber a la precisión del request.
│   │   │   ├── DiscreteEngine.js   Grafos, lógica proposicional y combinatoria.
│   │   │   │                       Combinatoria con BigInt: enteros EXACTOS sin límite.
│   │   │   └── contract.js         Contrato JSON único de "resultado matemático".
│   │   ├── modules/
│   │   │   ├── calculus/           Derivadas (simbólicas + verificación numérica cruzada),
│   │   │   │                       integrales (Simpson/trapecio con error por doble malla), Taylor.
│   │   │   ├── linearAlgebra/      Gauss con pivoteo parcial, determinante, inversa, Ax=b,
│   │   │   │                       número de condición κ∞ con ADVERTENCIA explícita.
│   │   │   ├── numericalMethods/   Newton-Raphson, bisección, secante, punto fijo, Euler/RK4,
│   │   │   │                       interpolación (Lagrange/Newton), mínimos cuadrados.
│   │   │   ├── discreteMath/       Tablas de verdad, combinatoria, BFS/DFS/Dijkstra.
│   │   │   └── statistics/         Descriptiva, distribuciones (normal/binomial/Poisson), regresión.
│   │   ├── app.js                  Rutas Express + middleware de motores por request.
│   │   └── index.js
│   └── test/                       Suite de regresión numérica (37 tests, referencias de 50 dígitos).
└── client/                 Frontend Angular standalone + signals
    └── src/app/
        ├── core/                   ApiService (precisión de sesión) + tipos del contrato.
        ├── compartido/             ResultadoPanel (KaTeX, tablas de iteración, matrices,
        │                           tablas de verdad) + directiva TeX.
        └── paginas/                calculo, algebra, metodos, discretas, estadistica.
```

## Reglas de precisión (no negociables)

1. **Ningún cálculo intermedio pasa por `Number`.** Los valores viajan como *string* en el
   JSON (`valorNumerico` es string). La única conversión permitida a `Number` es
   `NumericEngine.toPlotNumber()`, reservada para la frontera de graficación (Sprint 7).
2. **La precisión es por request.** El body de cada POST acepta `precision: N` (4–200).
   El middleware crea motores nuevos con `Decimal.clone` — dos usuarios concurrentes con
   precisiones distintas jamás se contaminan (hay test de esto).
3. **Todo método iterativo tiene doble criterio de paro**: tolerancia **y** máximo de
   iteraciones, con advertencias explícitas (derivada ≈ 0, divergencia, sin cambio de signo).
4. **Matrices mal condicionadas advierten**: se calcula κ∞(A) y se reporta cuántos dígitos
   se pierden, en lugar de devolver un número silenciosamente incorrecto.
5. **El motor discreto está desacoplado**: BigInt/booleanos/estructuras, sin pasar por el
   pipeline numérico.

## Cómo correr

**Modo de un clic (recomendado):** doble clic en el acceso directo **"Motor Matematico"**
del Escritorio (o en `Iniciar Motor Matematico.bat`). Levanta el servidor —que también
sirve la página compilada— y abre el navegador en http://localhost:3000. Para apagarlo,
cierra la ventana minimizada del servidor. Si cambias código del frontend, recompila con
`cd client && npm run build` para que el .bat sirva la versión nueva.

**Modo desarrollo (con recarga automática):**

```bash
# Terminal 1 — backend (puerto 3000)
cd server
npm install
npm run dev

# Terminal 2 — frontend (puerto 4200, con proxy /api -> 3000)
cd client
npm install
npm start
```

Abrir http://localhost:4200. Tests del backend: `cd server && npm test`.

## Editor matemático y gráficas

- **Editor WYSIWYG (MathLive)**: las expresiones se escriben con fuente LaTeX real —
  las fracciones, raíces y potencias se ven como en un libro mientras tecleas. Los
  botones de plantilla (□⁄□, xⁿ, √, ⁿ√, sin, log con base, |x|, π…) insertan las
  estructuras; el teclado se usa solo para números y letras. Un conversor propio
  (client/src/app/core/latex-a-mathjs.ts) traduce el LaTeX a sintaxis mathjs y muestra
  "Interpretado como: …" para total transparencia; los símbolos no soportados dan un
  aviso claro en español.
- **Gráficas (Plotly)**: página dedicada con rango configurable, superposición opcional
  de f'(x) (derivada simbólica) y corte automático de la curva en asíntotas/
  singularidades con advertencia. Los puntos se calculan en Decimal; la conversión a
  float64 ocurre únicamente al armar el payload de la gráfica (regla del proyecto).
  Plotly y MathLive cargan de forma diferida: no pesan en el arranque.

## Resolución paso a paso

- **Derivadas**: explicador propio que recorre el árbol de la expresión y nombra cada
  regla aplicada (suma, producto, cociente, cadena, potencia, exponencial, derivación
  logarítmica para u^v) con su ecuación en LaTeX, jerarquizado por sub-derivada. El
  resultado del explicador se verifica numéricamente contra la derivada de mathjs en
  varios puntos; si no coinciden, se degrada a pasos simples — la respuesta nunca
  depende del explicador.
- **Simplificación** (pestaña Evaluar): aplica las reglas de mathjs una por una y
  muestra cada transformación (antes ⟹ después) con la regla utilizada.
- **Métodos iterativos**: tabla completa de iteraciones (Newton, bisección, RK4…).

## API (contrato único)

Todos los endpoints POST devuelven:

```json
{
  "ok": true,
  "tipo": "derivada",
  "entrada": "sin(x^2)",
  "valorExacto": "2 * x * cos(x ^ 2)",
  "valorNumerico": "9.3854255165455523...",
  "latex": { "entrada": "...", "resultado": "..." },
  "pasos": ["..."],
  "advertencias": [],
  "datos": { "historial": [...] },
  "precision": 34
}
```

Rutas: `/api/calculo/{derivada,integral,taylor,evaluar,limite}`,
`/api/algebra-lineal/{resolver,determinante,inversa,eigenvalores,operacion}`,
`/api/metodos/{raiz,edo,interpolacion,minimos-cuadrados}`,
`/api/discretas/{tabla-verdad,combinatoria,grafo,bases,teoria-numeros}`,
`/api/estadistica/{descriptiva,distribucion,regresion}`, `GET /api/salud`.

## Cobertura curricular crítica (ISC) — con test de tortura para cada punto

`test/puntos-criticos.test.js` cubre los casos exactos donde float64 y las
calculadoras convencionales fallan durante la carrera:

| Materia | Caso crítico | Comportamiento del sistema |
|---|---|---|
| Cálculo diferencial | lim sin(x)/x, (1−cos x)/x² (cancelación catastrófica) | Límite correcto; la profundidad de acercamiento se limita a precisión/3 para no entrar en la zona de basura numérica |
| Cálculo diferencial | 1/x en 0, abs(x)/x (laterales distintos) | Reporta ambos laterales y explica por qué el límite bilateral no existe |
| Cálculo integral | tan(x) cruzando π/2 dentro del intervalo | Advertencia de error alto — jamás un número silencioso |
| Métodos numéricos | Newton en raíces múltiples ((x−1)³) | Converge Y diagnostica multiplicidad ≈ 3 sugiriendo Newton modificado |
| Álgebra lineal | Eigenvalores complejos (matriz de rotación) | El residuo ‖Av−λv‖ delata que el cociente de Rayleigh mintió; advierte en vez de inventar un real |
| Arquitectura | Conversión de bases con enteros > 2⁵³ (direcciones de 64 bits) | BigInt exacto: 2⁶⁴ → hex sin corromper un dígito |
| Criptografía | Potencia modular con operandos de 30 dígitos, inverso modular | Euclides extendido y exponenciación rápida exactas |
| Dominio real | sqrt(−4), log(0), 1/0 | Error 422 con explicación (complejo / singularidad), nunca "NaN" |

## Mejoras aplicadas sobre el plan original

- **Combinatoria con BigInt en lugar de Decimal**: factoriales y combinaciones son enteros;
  BigInt los da exactos sin límite de dígitos (Decimal redondearía a la precisión configurada).
- **Verificación cruzada de derivadas**: la derivada simbólica se contrasta contra
  diferencias finitas centradas y se advierte si difieren (detecta singularidades).
- **Elevación temporal de precisión en series con cancelación catastrófica** (CDF normal):
  la serie de erf crece ~e^(t²) antes de cancelarse; se calcula con dígitos extra y se
  redondea al final.
- **Celdas de matriz aceptan expresiones exactas** (`1/3`, `sqrt(2)`, `pi/4`) vía el motor
  simbólico, no sólo números.
- **Residuo ‖Ax−b‖∞ reportado** en cada sistema resuelto, como evidencia de calidad.
- **Errores 400/422 con mensajes pedagógicos** (p. ej. "f(a) y f(b) tienen el mismo signo…").

## Roadmap (restante)

- **Sprint 8 — Persistencia y despliegue**: MongoDB para historial de operaciones
  (expresión, motor, precisión, resultado), endpoints de exportación, variables de entorno
  (`PORT`, `MAX_PRECISION`), límites de recursos.
- **Gráficas fase 2**: puntos críticos e intersecciones marcados sobre la curva,
  superficies 3D para cálculo multivariable.
- **Fase tardía**: eigenvalores completos (método QR), simplificación booleana
  (Quine-McCluskey), series de Fourier, integrales simbólicas paso a paso.
