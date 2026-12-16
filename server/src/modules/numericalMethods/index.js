import { mathResult } from '../../core/contract.js';

/**
 * Métodos numéricos iterativos. Regla de oro del proyecto: TODO método
 * iterativo usa doble criterio de paro (tolerancia + máximo de iteraciones)
 * y devuelve el historial completo de iteraciones (valor pedagógico).
 */

function opcionesIterativas({ tolerancia = '1e-15', maxIteraciones = 100 }, num) {
  const tol = num.decimal(tolerancia);
  const maxIter = Number(maxIteraciones);
  if (tol.lessThanOrEqualTo(0)) throw errorUsuario('La tolerancia debe ser positiva.');
  if (!Number.isInteger(maxIter) || maxIter < 1 || maxIter > 1000) {
    throw errorUsuario('maxIteraciones debe ser un entero entre 1 y 1000.');
  }
  return { tol, maxIter };
}

function errorUsuario(mensaje) {
  const err = new Error(mensaje);
  err.status = 400;
  return err;
}

function resultadoRaiz(num, { metodo, expresion, raiz, historial, convergio, advertencias, pasos }) {
  return mathResult({
    tipo: 'raiz',
    entrada: expresion,
    valorNumerico: raiz ? num.toStringValue(raiz) : null,
    pasos,
    advertencias,
    datos: { metodo, historial, convergio, iteraciones: historial.length },
    precision: num.precision,
  });
}

// ---------- Newton-Raphson ----------

export function newtonRaphson({ sym, num }, params) {
  const { expresion, variable = 'x', x0 } = params;
  if (x0 === undefined) throw errorUsuario('Se requiere el punto inicial x0.');
  const { tol, maxIter } = opcionesIterativas(params, num);

  const nodo = sym.parse(expresion);
  const derivadaNodo = sym.derivative(nodo, variable);
  const f = sym.compileFunction(nodo, variable);
  const df = sym.compileFunction(derivadaNodo, variable);

  let x = num.decimal(x0);
  const historial = [];
  const errores = [];
  const advertencias = [];
  let convergio = false;

  for (let i = 1; i <= maxIter; i++) {
    const fx = f(x);
    const dfx = df(x);
    if (dfx.abs().lessThan(num.decimal(10).pow(-(num.precision - 2)))) {
      advertencias.push(
        `Derivada ≈ 0 en la iteración ${i} (f'(x) = ${dfx.toSignificantDigits(4)}); Newton-Raphson no puede continuar. Prueba otro x0 o el método de bisección.`
      );
      break;
    }
    const siguiente = x.minus(fx.div(dfx));
    const error = siguiente.minus(x).abs();
    historial.push({
      iteracion: i,
      x: x.toString(),
      fx: fx.toString(),
      dfx: dfx.toString(),
      error: error.toString(),
    });
    errores.push(error);
    x = siguiente;
    if (error.lessThan(tol) && fx.abs().lessThan(tol.times(1000))) {
      convergio = true;
      break;
    }
  }
  if (!convergio && advertencias.length === 0) {
    advertencias.push(`No convergió en ${maxIter} iteraciones con tolerancia ${tol}. Último error: ${historial.at(-1)?.error ?? 'N/A'}.`);
  }

  // Diagnóstico de raíz múltiple: Newton es cuadrático en raíces simples
  // (el error se aplasta en pocas iteraciones); si el cociente de errores
  // sucesivos se mantiene casi constante, la convergencia es LINEAL, señal
  // clásica de raíz de multiplicidad m > 1 (razón ≈ (m−1)/m).
  if (convergio && errores.length >= 8) {
    const razones = [];
    for (let i = errores.length - 5; i < errores.length; i++) {
      if (!errores[i - 1].isZero()) razones.push(errores[i].div(errores[i - 1]));
    }
    if (razones.length >= 3 && razones.every((r) => r.greaterThan('0.2') && r.lessThan('0.99'))) {
      const razonMedia = razones.reduce((s, r) => s.plus(r), num.decimal(0)).div(razones.length);
      const multiplicidad = num.decimal(1).div(num.decimal(1).minus(razonMedia));
      advertencias.push(
        `Convergencia lineal detectada (razón de errores ≈ ${razonMedia.toSignificantDigits(3)}): la raíz parece tener multiplicidad ≈ ${multiplicidad.toSignificantDigits(2)}. El resultado es válido pero con menos dígitos correctos de lo usual; considera aplicar Newton a f/f' o usar el Newton modificado x_{n+1} = x_n − m·f/f'.`
      );
    }
  }

  return resultadoRaiz(num, {
    metodo: 'newton-raphson',
    expresion,
    raiz: convergio ? x : null,
    historial,
    convergio,
    advertencias,
    pasos: [
      `f(${variable}) = ${nodo.toString()}`,
      `f'(${variable}) = ${derivadaNodo.toString()} (derivada simbólica exacta)`,
      `Iteración: x_{n+1} = x_n − f(x_n)/f'(x_n), x_0 = ${x0}`,
      convergio ? `Convergió en ${historial.length} iteraciones: x ≈ ${x.toString()}` : 'No convergió.',
    ],
  });
}

// ---------- Bisección ----------

export function biseccion({ sym, num }, params) {
  const { expresion, variable = 'x', a, b } = params;
  if (a === undefined || b === undefined) throw errorUsuario('Se requiere el intervalo [a, b].');
  const { tol, maxIter } = opcionesIterativas(params, num);

  const f = sym.compileFunction(sym.parse(expresion), variable);
  let izq = num.decimal(a);
  let der = num.decimal(b);
  let fIzq = f(izq);
  const fDer = f(der);

  if (fIzq.times(fDer).greaterThan(0)) {
    throw Object.assign(
      new Error(`f(a) y f(b) tienen el mismo signo: la bisección requiere un cambio de signo en [${a}, ${b}].`),
      { status: 422 }
    );
  }

  const historial = [];
  let convergio = false;
  let medio = izq;
  for (let i = 1; i <= maxIter; i++) {
    medio = izq.plus(der).div(2);
    const fMedio = f(medio);
    const error = der.minus(izq).abs().div(2);
    historial.push({
      iteracion: i,
      a: izq.toString(),
      b: der.toString(),
      x: medio.toString(),
      fx: fMedio.toString(),
      error: error.toString(),
    });
    if (fMedio.isZero() || error.lessThan(tol)) {
      convergio = true;
      break;
    }
    if (fIzq.times(fMedio).lessThan(0)) {
      der = medio;
    } else {
      izq = medio;
      fIzq = fMedio;
    }
  }

  return resultadoRaiz(num, {
    metodo: 'biseccion',
    expresion,
    raiz: convergio ? medio : null,
    historial,
    convergio,
    advertencias: convergio ? [] : [`No alcanzó la tolerancia ${tol} en ${maxIter} iteraciones.`],
    pasos: [
      `Intervalo inicial [${a}, ${b}] con cambio de signo verificado.`,
      convergio ? `Convergió en ${historial.length} iteraciones: x ≈ ${medio.toString()}` : 'No convergió.',
    ],
  });
}

// ---------- Secante ----------

export function secante({ sym, num }, params) {
  const { expresion, variable = 'x', x0, x1 } = params;
  if (x0 === undefined || x1 === undefined) throw errorUsuario('Se requieren dos puntos iniciales x0 y x1.');
  const { tol, maxIter } = opcionesIterativas(params, num);

  const f = sym.compileFunction(sym.parse(expresion), variable);
  let xPrev = num.decimal(x0);
  let x = num.decimal(x1);
  let fPrev = f(xPrev);
  const historial = [];
  const advertencias = [];
  let convergio = false;

  for (let i = 1; i <= maxIter; i++) {
    const fx = f(x);
    const denominador = fx.minus(fPrev);
    if (denominador.isZero()) {
      advertencias.push(`División entre cero en la iteración ${i} (f(x_n) = f(x_{n-1})); el método no puede continuar.`);
      break;
    }
    const siguiente = x.minus(fx.times(x.minus(xPrev)).div(denominador));
    const error = siguiente.minus(x).abs();
    historial.push({ iteracion: i, x: x.toString(), fx: fx.toString(), error: error.toString() });
    xPrev = x;
    fPrev = fx;
    x = siguiente;
    if (error.lessThan(tol)) {
      convergio = true;
      break;
    }
  }
  if (!convergio && advertencias.length === 0) {
    advertencias.push(`No convergió en ${maxIter} iteraciones con tolerancia ${tol}.`);
  }

  return resultadoRaiz(num, {
    metodo: 'secante',
    expresion,
    raiz: convergio ? x : null,
    historial,
    convergio,
    advertencias,
    pasos: [
      `x_{n+1} = x_n − f(x_n)(x_n − x_{n−1}) / (f(x_n) − f(x_{n−1}))`,
      convergio ? `Convergió en ${historial.length} iteraciones: x ≈ ${x.toString()}` : 'No convergió.',
    ],
  });
}

// ---------- Punto fijo ----------

export function puntoFijo({ sym, num }, params) {
  const { expresion, variable = 'x', x0 } = params;
  if (x0 === undefined) throw errorUsuario('Se requiere el punto inicial x0.');
  const { tol, maxIter } = opcionesIterativas(params, num);

  const g = sym.compileFunction(sym.parse(expresion), variable);
  let x = num.decimal(x0);
  const historial = [];
  const advertencias = [];
  let convergio = false;

  for (let i = 1; i <= maxIter; i++) {
    const siguiente = g(x);
    const error = siguiente.minus(x).abs();
    historial.push({ iteracion: i, x: x.toString(), gx: siguiente.toString(), error: error.toString() });
    // detección de divergencia franca
    if (siguiente.abs().greaterThan(num.decimal(10).pow(50))) {
      advertencias.push(`La iteración diverge (|x| > 1e50 en la iteración ${i}). Verifica que |g'(x)| < 1 cerca del punto fijo.`);
      break;
    }
    x = siguiente;
    if (error.lessThan(tol)) {
      convergio = true;
      break;
    }
  }
  if (!convergio && advertencias.length === 0) {
    advertencias.push(`No convergió en ${maxIter} iteraciones. Si los errores crecen, |g'(x)| ≥ 1 y el esquema no converge.`);
  }

  return resultadoRaiz(num, {
    metodo: 'punto-fijo',
    expresion,
    raiz: convergio ? x : null,
    historial,
    convergio,
    advertencias,
    pasos: [
      `Esquema x_{n+1} = g(x_n) con g(${variable}) = ${expresion}`,
      convergio ? `Convergió en ${historial.length} iteraciones: x ≈ ${x.toString()}` : 'No convergió.',
    ],
  });
}

// ---------- EDOs: Euler y RK4 ----------

export function edo({ sym, num }, params) {
  const { expresion, x0, y0, xFinal, pasos: nPasos = 20, metodo = 'rk4' } = params;
  if (x0 === undefined || y0 === undefined || xFinal === undefined) {
    throw errorUsuario("Se requieren x0, y0 y xFinal para resolver y' = f(x, y).");
  }
  const n = Number(nPasos);
  if (!Number.isInteger(n) || n < 1 || n > 10000) throw errorUsuario('pasos debe ser un entero entre 1 y 10000.');
  if (metodo !== 'euler' && metodo !== 'rk4') throw errorUsuario('metodo debe ser "euler" o "rk4".');

  const f = sym.compileFunction2(sym.parse(expresion));
  let x = num.decimal(x0);
  let y = num.decimal(y0);
  const h = num.decimal(xFinal).minus(x).div(n);
  const historial = [{ paso: 0, x: x.toString(), y: y.toString() }];

  for (let i = 1; i <= n; i++) {
    if (metodo === 'euler') {
      y = y.plus(h.times(f(x, y)));
    } else {
      const k1 = f(x, y);
      const k2 = f(x.plus(h.div(2)), y.plus(h.times(k1).div(2)));
      const k3 = f(x.plus(h.div(2)), y.plus(h.times(k2).div(2)));
      const k4 = f(x.plus(h), y.plus(h.times(k3)));
      y = y.plus(h.div(6).times(k1.plus(k2.times(2)).plus(k3.times(2)).plus(k4)));
    }
    x = num.decimal(x0).plus(h.times(i)); // evita acumulación de error en x
    historial.push({ paso: i, x: x.toString(), y: y.toString() });
  }

  return mathResult({
    tipo: 'edo',
    entrada: `y' = ${expresion}, y(${x0}) = ${y0}`,
    valorNumerico: y.toString(),
    pasos: [
      `Método: ${metodo === 'rk4' ? 'Runge-Kutta 4º orden' : 'Euler'} con h = ${h.toString()} (${n} pasos).`,
      `y(${xFinal}) ≈ ${y.toString()}`,
    ],
    datos: { metodo, historial, h: h.toString() },
    precision: num.precision,
  });
}

// ---------- Interpolación ----------

export function interpolacion({ num }, { puntos, x: xEval, metodo = 'lagrange' }) {
  if (!Array.isArray(puntos) || puntos.length < 2) {
    throw errorUsuario('Se requieren al menos 2 puntos [x, y].');
  }
  if (puntos.length > 50) throw errorUsuario('Máximo 50 puntos de interpolación.');
  if (xEval === undefined) throw errorUsuario('Se requiere el valor x donde evaluar el polinomio.');

  const xs = puntos.map((p) => num.decimal(p[0] ?? p.x));
  const ys = puntos.map((p) => num.decimal(p[1] ?? p.y));
  for (let i = 0; i < xs.length; i++) {
    for (let j = i + 1; j < xs.length; j++) {
      if (xs[i].equals(xs[j])) throw errorUsuario(`Puntos con x repetida: x = ${xs[i]} (índices ${i + 1} y ${j + 1}).`);
    }
  }
  const x = num.decimal(xEval);
  const pasos = [];
  let resultado;
  const datos = { metodo, n: puntos.length };

  if (metodo === 'newton') {
    // diferencias divididas
    const tabla = [ys.slice()];
    for (let nivel = 1; nivel < xs.length; nivel++) {
      const fila = [];
      for (let i = 0; i < xs.length - nivel; i++) {
        fila.push(
          tabla[nivel - 1][i + 1].minus(tabla[nivel - 1][i]).div(xs[i + nivel].minus(xs[i]))
        );
      }
      tabla.push(fila);
    }
    const coeficientes = tabla.map((fila) => fila[0]);
    datos.diferenciasDivididas = coeficientes.map((c) => c.toString());
    resultado = coeficientes[coeficientes.length - 1];
    for (let i = coeficientes.length - 2; i >= 0; i--) {
      resultado = resultado.times(x.minus(xs[i])).plus(coeficientes[i]);
    }
    pasos.push('Polinomio de Newton por diferencias divididas (evaluación de Horner).');
  } else {
    resultado = num.decimal(0);
    for (let i = 0; i < xs.length; i++) {
      let li = num.decimal(1);
      for (let j = 0; j < xs.length; j++) {
        if (j === i) continue;
        li = li.times(x.minus(xs[j]).div(xs[i].minus(xs[j])));
      }
      resultado = resultado.plus(ys[i].times(li));
    }
    pasos.push('Polinomio de Lagrange: P(x) = Σ yᵢ·Lᵢ(x).');
  }
  pasos.push(`P(${xEval}) = ${resultado.toString()}`);

  return mathResult({
    tipo: 'interpolacion',
    entrada: `${puntos.length} puntos, evaluar en x = ${xEval}`,
    valorNumerico: resultado.toString(),
    pasos,
    datos,
    precision: num.precision,
  });
}

// ---------- Mínimos cuadrados (recta y polinomio de grado m) ----------

export function minimosCuadrados({ num }, { puntos, grado = 1 }) {
  if (!Array.isArray(puntos) || puntos.length < 2) throw errorUsuario('Se requieren al menos 2 puntos [x, y].');
  const m = Number(grado);
  if (!Number.isInteger(m) || m < 1 || m > 10) throw errorUsuario('El grado debe ser un entero entre 1 y 10.');
  if (puntos.length <= m) throw errorUsuario(`Para grado ${m} se necesitan al menos ${m + 1} puntos.`);

  const xs = puntos.map((p) => num.decimal(p[0] ?? p.x));
  const ys = puntos.map((p) => num.decimal(p[1] ?? p.y));
  const n = xs.length;

  // Ecuaciones normales: (Σ x^(i+j)) c_j = Σ y·x^i  — se resuelven con Gauss.
  const A = Array.from({ length: m + 1 }, (_, i) =>
    Array.from({ length: m + 1 }, (_, j) => {
      let suma = num.decimal(0);
      for (let k = 0; k < n; k++) suma = suma.plus(xs[k].pow(i + j));
      return suma;
    })
  );
  const b = Array.from({ length: m + 1 }, (_, i) => {
    let suma = num.decimal(0);
    for (let k = 0; k < n; k++) suma = suma.plus(ys[k].times(xs[k].pow(i)));
    return [suma];
  });

  // Gauss con pivoteo (versión local, misma lógica que álgebra lineal)
  for (let col = 0; col <= m; col++) {
    let piv = col;
    for (let i = col + 1; i <= m; i++) if (A[i][col].abs().greaterThan(A[piv][col].abs())) piv = i;
    if (A[piv][col].isZero()) throw Object.assign(new Error('Sistema normal singular.'), { status: 422 });
    [A[piv], A[col]] = [A[col], A[piv]];
    [b[piv], b[col]] = [b[col], b[piv]];
    for (let i = col + 1; i <= m; i++) {
      const factor = A[i][col].div(A[col][col]);
      for (let j = col; j <= m; j++) A[i][j] = A[i][j].minus(factor.times(A[col][j]));
      b[i][0] = b[i][0].minus(factor.times(b[col][0]));
    }
  }
  const coef = new Array(m + 1);
  for (let i = m; i >= 0; i--) {
    let suma = b[i][0];
    for (let k = i + 1; k <= m; k++) suma = suma.minus(A[i][k].times(coef[k]));
    coef[i] = suma.div(A[i][i]);
  }

  // R² = 1 - SSres/SStot
  let mediaY = num.decimal(0);
  for (const y of ys) mediaY = mediaY.plus(y);
  mediaY = mediaY.div(n);
  let ssRes = num.decimal(0);
  let ssTot = num.decimal(0);
  for (let k = 0; k < n; k++) {
    let pred = num.decimal(0);
    for (let j = 0; j <= m; j++) pred = pred.plus(coef[j].times(xs[k].pow(j)));
    ssRes = ssRes.plus(ys[k].minus(pred).pow(2));
    ssTot = ssTot.plus(ys[k].minus(mediaY).pow(2));
  }
  const r2 = ssTot.isZero() ? num.decimal(1) : num.decimal(1).minus(ssRes.div(ssTot));

  const terminos = coef
    .map((c, j) => (j === 0 ? c.toSignificantDigits(10).toString() : `(${c.toSignificantDigits(10)})x^${j}`))
    .join(' + ');

  return mathResult({
    tipo: 'minimos-cuadrados',
    entrada: `Ajuste de grado ${m} a ${n} puntos`,
    valorExacto: terminos,
    pasos: [
      `Ecuaciones normales de ${m + 1}x${m + 1} resueltas con eliminación gaussiana sobre Decimal.`,
      `Coeficiente de determinación R² = ${r2.toSignificantDigits(10)}`,
    ],
    datos: { coeficientes: coef.map((c) => c.toString()), r2: r2.toString(), grado: m },
    precision: num.precision,
  });
}
