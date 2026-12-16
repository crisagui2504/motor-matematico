# Arquitectura

## Stack
- **Backend** (`server/`): Node.js + Express 4.19, ESM (`"type": "module"`). Cálculo con `decimal.js` 10.4 y `mathjs` 13 (parser + CAS). `cors`. Tests: `vitest` 2 + `supertest` 7.
- **Frontend** (`client/`): Angular 22 (componentes *standalone* + *signals*, sin NgModules). `katex` (render de LaTeX de salida), `mathlive` 0.110 (editor de entrada WYSIWYG), `plotly.js-dist-min` 3.7 (gráficas). Tests: builder `@angular/build:unit-test` + `vitest` 4 + `jsdom`.
- **Persistencia**: ninguna. [PENDIENTE: MongoDB previsto en Sprint 8 — aún no existe.]

## Mapa de carpetas
```
server/src/
  index.js                 arranque (lee PORT, por defecto 3000)
  app.js                   createApp(): middleware, rutas, static del frontend, handler de errores
  core/
    NumericEngine.js       ÚNICA puerta a decimal.js. Clon aislado por request.
    SymbolicEngine.js      CAS sobre mathjs (parser, derivadas, LaTeX), BigNumber.
    DiscreteEngine.js      Grafos, lógica, combinatoria/teoría de números (BigInt).
    contract.js            mathResult(): forma JSON única de todo resultado.
  modules/                 un index.js por dominio; cada función recibe (engines, body)
    calculus/              index.js (derivada, integral, taylor, evaluar) + limite.js + derivadaPasos.js
    linearAlgebra/         operacion, determinante, inversa, resolverSistema, eigenvalores
    numericalMethods/      newtonRaphson, biseccion, secante, puntoFijo, edo, interpolacion, minimosCuadrados
    discreteMath/          combinatoria, tablaVerdad, grafo, bases, teoriaNumeros
    statistics/            descriptiva, distribucion, regresion
    graphing/              funcion (puntos para Plotly)
  test/                    api.test.js, regresion-numerica.test.js, puntos-criticos.test.js (70 tests)

client/src/app/
  app.ts / app.html / app.routes.ts   shell con navegación lateral + rutas lazy
  core/
    api.service.ts         POST /api/*, inyecta precisión de sesión (signal)
    modelos.ts             tipos del contrato (ResultadoMatematico, Paso)
    latex-a-mathjs.ts      conversor propio LaTeX (MathLive) → sintaxis mathjs
  compartido/
    entrada-math.ts        editor MathLive + botones de plantilla
    resultado-panel.ts     render único del contrato (KaTeX, tablas, matrices)
    tex.directive.ts       directiva [appTex] para KaTeX
  paginas/                 calculo, algebra, metodos, discretas, estadistica, graficas
```

## Flujo de datos
1. La página arma un `body` y llama `ApiService.calcular(ruta, body)`.
2. `api.service` añade `precision` (signal de sesión) y hace `POST /api/{ruta}`.
3. En dev, el proxy (`proxy.conf.json`) reenvía `/api` de 4200 → 3000. En producción, Express (3000) sirve el frontend compilado y el `/api` en el mismo origen.
4. Middleware `/api` crea `req.engines = { num, sym, discrete }` **nuevos por request** con la precisión pedida.
5. El handler del módulo devuelve `mathResult({...})`; `ejecutar()` lo serializa a JSON.
6. Errores con `err.status` → handler central responde `{ ok:false, error }`; 500 se registra en consola y se enmascara.
7. El frontend renderiza todo con `ResultadoPanel` (mismo contrato para todos los módulos).

**Regla de precisión que atraviesa todo el flujo:** los números viajan como *string* (`valorNumerico`). La única conversión a `Number` nativo es `NumericEngine.toPlotNumber()`, usada solo en `graphing/` al armar el payload de Plotly.

## Qué NO existe (aún)
- Base de datos / historial / autenticación. [PENDIENTE: Sprint 8]
- Repositorio git inicializado (no hay `.git`), CI, ni pipeline de deploy.
- Endpoints de exportación.
- Tests de frontend propios (existe `app.spec.ts` de scaffold; sin specs de negocio).
- Eigenvalores por QR, simplificación booleana (Karnaugh/Quine-McCluskey), Fourier, integrales simbólicas paso a paso.
