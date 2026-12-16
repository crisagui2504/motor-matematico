import express from 'express';
import cors from 'cors';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { NumericEngine, DEFAULT_PRECISION, MAX_PRECISION } from './core/NumericEngine.js';
import { SymbolicEngine } from './core/SymbolicEngine.js';
import { DiscreteEngine } from './core/DiscreteEngine.js';
import * as calculo from './modules/calculus/index.js';
import { limite } from './modules/calculus/limite.js';
import * as algebraLineal from './modules/linearAlgebra/index.js';
import * as metodos from './modules/numericalMethods/index.js';
import * as discretas from './modules/discreteMath/index.js';
import * as estadistica from './modules/statistics/index.js';
import * as graficas from './modules/graphing/index.js';

export function createApp() {
  const app = express();
  app.use(cors());
  app.use(express.json({ limit: '1mb' }));

  /**
   * Middleware de motores: cada request recibe SU PROPIO juego de motores
   * con la precisión pedida en el body ({ precision: N }). Nunca se muta
   * un singleton global, así dos requests concurrentes no se pisan.
   */
  app.use('/api', (req, _res, next) => {
    try {
      const precision = req.body?.precision ?? DEFAULT_PRECISION;
      const num = new NumericEngine({ precision: Number(precision) });
      req.engines = {
        num,
        sym: new SymbolicEngine(num),
        discrete: new DiscreteEngine(),
      };
      next();
    } catch (err) {
      next(err);
    }
  });

  const ejecutar = (handler) => (req, res, next) => {
    try {
      res.json(handler(req.engines, req.body ?? {}));
    } catch (err) {
      next(err);
    }
  };

  // ---------- salud ----------
  app.get('/api/salud', (_req, res) => {
    res.json({ ok: true, servicio: 'motor-matematico', precisionMaxima: MAX_PRECISION });
  });

  // ---------- cálculo ----------
  app.post('/api/calculo/derivada', ejecutar(calculo.derivada));
  app.post('/api/calculo/integral', ejecutar(calculo.integral));
  app.post('/api/calculo/taylor', ejecutar(calculo.taylor));
  app.post('/api/calculo/evaluar', ejecutar(calculo.evaluar));
  app.post('/api/calculo/limite', ejecutar(limite));

  // ---------- álgebra lineal ----------
  app.post('/api/algebra-lineal/operacion', ejecutar(algebraLineal.operacion));
  app.post('/api/algebra-lineal/determinante', ejecutar(algebraLineal.determinante));
  app.post('/api/algebra-lineal/inversa', ejecutar(algebraLineal.inversa));
  app.post('/api/algebra-lineal/resolver', ejecutar(algebraLineal.resolverSistema));
  app.post('/api/algebra-lineal/eigenvalores', ejecutar(algebraLineal.eigenvalores));

  // ---------- métodos numéricos ----------
  app.post('/api/metodos/raiz', (req, res, next) => {
    const porMetodo = {
      newton: metodos.newtonRaphson,
      biseccion: metodos.biseccion,
      secante: metodos.secante,
      'punto-fijo': metodos.puntoFijo,
    };
    const handler = porMetodo[req.body?.metodo];
    if (!handler) {
      return next(Object.assign(new Error('metodo debe ser "newton", "biseccion", "secante" o "punto-fijo".'), { status: 400 }));
    }
    ejecutar(handler)(req, res, next);
  });
  app.post('/api/metodos/edo', ejecutar(metodos.edo));
  app.post('/api/metodos/interpolacion', ejecutar(metodos.interpolacion));
  app.post('/api/metodos/minimos-cuadrados', ejecutar(metodos.minimosCuadrados));

  // ---------- discretas ----------
  app.post('/api/discretas/combinatoria', ejecutar(discretas.combinatoria));
  app.post('/api/discretas/tabla-verdad', ejecutar(discretas.tablaVerdad));
  app.post('/api/discretas/grafo', ejecutar(discretas.grafo));
  app.post('/api/discretas/bases', ejecutar(discretas.bases));
  app.post('/api/discretas/teoria-numeros', ejecutar(discretas.teoriaNumeros));

  // ---------- estadística ----------
  app.post('/api/estadistica/descriptiva', ejecutar(estadistica.descriptiva));
  app.post('/api/estadistica/regresion', ejecutar(estadistica.regresion));
  app.post('/api/estadistica/distribucion', ejecutar(estadistica.distribucion));

  // ---------- gráficas ----------
  app.post('/api/graficas/funcion', ejecutar(graficas.funcion));

  // ---------- frontend compilado (modo un-solo-servidor) ----------
  // Si existe el build de producción de Angular, Express lo sirve directo:
  // permite lanzar todo con un solo proceso (ver iniciar.bat) sin ng serve.
  const distDir = path.resolve(
    path.dirname(fileURLToPath(import.meta.url)),
    '../../client/dist/client/browser'
  );
  if (fs.existsSync(distDir)) {
    app.use(express.static(distDir));
    // SPA fallback: cualquier GET que no sea /api devuelve index.html
    app.get(/^\/(?!api(\/|$)).*/, (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  // ---------- errores ----------
  app.use((err, _req, res, _next) => {
    const status = err.status ?? 500;
    if (status === 500) console.error(err);
    res.status(status).json({
      ok: false,
      error: status === 500 ? 'Error interno del motor matemático.' : err.message,
    });
  });

  return app;
}
