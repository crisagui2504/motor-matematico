import { mathResult } from '../../core/contract.js';
import { derivarConPasos } from './derivadaPasos.js';

/**
 * Módulo de Cálculo: derivadas simbólicas (con verificación numérica),
 * integración numérica (Simpson / trapecio compuesto con estimación de
 * error por refinamiento de malla) y series de Taylor.
 */

/**
 * Derivada simbólica exacta + verificación cruzada por diferencias finitas
 * centradas sobre Decimal cuando se pide evaluar en un punto.
 */
export function derivada({ sym, num }, { expresion, variable = 'x', orden = 1, punto = null }) {
  const nodo = sym.parse(expresion);
  const derivadaNodo = sym.derivative(nodo, variable, orden);
  const derivadaTexto = derivadaNodo.toString();

  // Resolución explicada regla por regla (sólo primer orden). El resultado
  // del explicador se verifica numéricamente contra la derivada de mathjs;
  // si difieren o el árbol contiene algo no soportado, se degrada a los
  // pasos simples — la respuesta nunca depende del explicador.
  let pasosDetallados = null;
  if (orden === 1) {
    try {
      const detalle = derivarConPasos(sym, nodo, variable);
      if (verificarEquivalencia(sym, num, detalle.expresion, derivadaNodo, variable)) {
        pasosDetallados = detalle.pasos;
      }
    } catch {
      pasosDetallados = null;
    }
  }

  const pasos = pasosDetallados
    ? [
        { texto: `Derivar respecto a ${variable}:`, latex: `\\frac{d}{d${variable}}\\left[${sym.toTex(nodo)}\\right]` },
        ...pasosDetallados,
        { texto: 'Simplificando se obtiene:', latex: sym.toTex(derivadaNodo) },
      ]
    : [
        `Expresión de entrada: ${nodo.toString()}`,
        `Derivada simbólica de orden ${orden} respecto a ${variable}: ${derivadaTexto}`,
      ];
  const advertencias = [];
  let valorNumerico = null;
  const datos = {};

  if (punto !== null && punto !== undefined && punto !== '') {
    const x0 = num.decimal(punto);
    const fDerivada = sym.compileFunction(derivadaNodo, variable);
    const exacto = fDerivada(x0);
    valorNumerico = num.toStringValue(exacto);
    pasos.push(`Evaluación en ${variable} = ${punto}: ${valorNumerico}`);

    // Chequeo cruzado: diferencia finita centrada de orden `orden` sobre f.
    if (orden === 1) {
      const f = sym.compileFunction(nodo, variable);
      const h = num.decimal(10).pow(-Math.floor(num.precision / 3));
      const numerica = f(x0.plus(h)).minus(f(x0.minus(h))).div(h.times(2));
      datos.verificacionNumerica = num.toStringValue(numerica);
      const diff = exacto.minus(numerica).abs();
      const escala = exacto.abs().plus(1);
      if (diff.div(escala).greaterThan(num.decimal(10).pow(-Math.floor(num.precision / 4)))) {
        advertencias.push(
          'La verificación por diferencias finitas difiere de la derivada simbólica más de lo esperado; revisa singularidades cerca del punto.'
        );
      } else {
        pasos.push(`Verificación numérica (diferencias centradas, h=${h.toString()}): ${datos.verificacionNumerica} ✔`);
      }
    }
  }

  return mathResult({
    tipo: 'derivada',
    entrada: expresion,
    valorExacto: derivadaTexto,
    valorNumerico,
    latex: { entrada: sym.toTex(nodo), resultado: sym.toTex(derivadaNodo) },
    pasos,
    advertencias,
    datos,
    precision: num.precision,
  });
}

/**
 * Simplificación PASO A PASO: aplica las reglas de mathjs.simplify de una en
 * una y registra cada transformación con su regla y la ecuación en LaTeX.
 * El resultado es el mismo árbol al que llegaría simplify — sólo que ahora
 * se ve el camino.
 */
function simplificarConPasos(sym, nodo, pasos) {
  const math = sym.math;
  const reglas = math.simplify?.rules ?? [];
  let actual = nodo;
  let vueltas = 0;
  let huboCambios = true;

  while (huboCambios && vueltas < 3 && pasos.length < 12) {
    huboCambios = false;
    vueltas++;
    for (const regla of reglas) {
      let siguiente;
      try {
        siguiente = math.simplify(actual, [regla]);
      } catch {
        continue;
      }
      if (siguiente.toString() !== actual.toString()) {
        let latex = null;
        try {
          latex = `${actual.toTex({ parenthesis: 'auto' })} \\;\\Longrightarrow\\; ${siguiente.toTex({ parenthesis: 'auto' })}`;
        } catch {
          latex = null;
        }
        pasos.push({ texto: `Se aplica: ${describirRegla(regla)}`, latex });
        actual = siguiente;
        huboCambios = true;
        if (pasos.length >= 12) break;
      }
    }
  }
  // cierre canónico con el simplify completo (por si el recorrido regla a
  // regla quedó a un paso del punto fijo)
  const final = math.simplify(actual);
  if (final.toString() !== actual.toString() && pasos.length < 14) {
    let latex = null;
    try {
      latex = `${actual.toTex({ parenthesis: 'auto' })} \\;\\Longrightarrow\\; ${final.toTex({ parenthesis: 'auto' })}`;
    } catch { /* sin latex */ }
    pasos.push({ texto: 'Se aplica: combinación de reglas restantes', latex });
  }
  return final;
}

function describirRegla(regla) {
  if (typeof regla === 'string') return regla;
  if (regla && typeof regla === 'object' && regla.l && regla.r) return `${regla.l} → ${regla.r}`;
  if (regla && typeof regla === 'object' && regla.s) return regla.s.replace('->', '→');
  if (typeof regla === 'function') return traducirNombreRegla(regla.name);
  return 'simplificación algebraica';
}

function traducirNombreRegla(nombre) {
  const nombres = {
    foldConstant: 'aritmética de constantes (se calculan los valores numéricos)',
    simplifyConstant: 'aritmética de constantes (se calculan los valores numéricos)',
    simplifyCore: 'simplificación básica (identidades con 0 y 1, dobles negaciones)',
  };
  return nombres[nombre] ?? `regla interna ${nombre || 'de simplificación'}`;
}

/**
 * Verifica que la expresión del explicador y la derivada de mathjs coinciden
 * numéricamente en varios puntos de prueba (los puntos con dominio inválido
 * se saltan). Basta un punto coincidente y ninguno discrepante.
 */
function verificarEquivalencia(sym, num, expresionA, nodoB, variable) {
  const fA = sym.compileFunction(sym.parse(expresionA), variable);
  const fB = sym.compileFunction(nodoB, variable);
  let coincidencias = 0;
  for (const p of ['0.37', '0.73', '1.29', '2.61']) {
    const x = num.decimal(p);
    let a;
    let b;
    try {
      a = fA(x);
      b = fB(x);
    } catch {
      continue; // fuera de dominio para este punto
    }
    const escala = b.abs().plus(1);
    if (a.minus(b).abs().div(escala).greaterThan('1e-15')) return false;
    coincidencias++;
  }
  return coincidencias > 0;
}

/**
 * Integración numérica compuesta sobre Decimal.
 * Estima el error comparando la malla n contra 2n (extrapolación de Richardson).
 */
export function integral({ sym, num }, { expresion, variable = 'x', a, b, n = 100, metodo = 'simpson' }) {
  if (a === undefined || b === undefined) {
    const err = new Error('Se requieren los límites de integración a y b.');
    err.status = 400;
    throw err;
  }
  let subintervalos = Number(n);
  if (!Number.isInteger(subintervalos) || subintervalos < 2 || subintervalos > 100000) {
    const err = new Error('n debe ser un entero entre 2 y 100000.');
    err.status = 400;
    throw err;
  }
  if (metodo === 'simpson' && subintervalos % 2 !== 0) subintervalos += 1; // Simpson requiere n par

  const nodo = sym.parse(expresion);
  const f = sym.compileFunction(nodo, variable);
  const aDec = num.decimal(a);
  const bDec = num.decimal(b);

  const regla = metodo === 'trapecio' ? trapecioCompuesto : simpsonCompuesto;
  const gruesa = regla(num, f, aDec, bDec, subintervalos);
  const fina = regla(num, f, aDec, bDec, subintervalos * 2);

  // Error estimado: |I(2n) - I(n)| / (2^p - 1), p = orden del método.
  const p = metodo === 'trapecio' ? 2 : 4;
  const errorEstimado = fina.minus(gruesa).abs().div(num.decimal(2).pow(p).minus(1));

  const advertencias = [];
  const tolRelativa = errorEstimado.div(fina.abs().plus(1));
  if (tolRelativa.greaterThan('1e-6')) {
    advertencias.push(
      `El error estimado (${errorEstimado.toSignificantDigits(3)}) es alto; aumenta n o revisa si hay singularidades en [${a}, ${b}].`
    );
  }

  return mathResult({
    tipo: 'integral',
    entrada: expresion,
    valorExacto: null,
    valorNumerico: num.toStringValue(fina),
    latex: {
      entrada: `\\int_{${a}}^{${b}} ${sym.toTex(nodo)}\\, d${variable}`,
      resultado: fina.toSignificantDigits(Math.min(num.precision, 20)).toString(),
    },
    pasos: [
      `Método: ${metodo === 'trapecio' ? 'trapecio compuesto' : 'Simpson 1/3 compuesto'} con n = ${subintervalos * 2} subintervalos.`,
      `Aproximación con n = ${subintervalos}: ${num.toStringValue(gruesa)}`,
      `Aproximación con n = ${subintervalos * 2}: ${num.toStringValue(fina)}`,
      `Error estimado (comparación de mallas h y h/2): ${errorEstimado.toSignificantDigits(5)}`,
    ],
    advertencias,
    datos: { errorEstimado: errorEstimado.toString(), metodo, n: subintervalos * 2 },
    precision: num.precision,
  });
}

function simpsonCompuesto(num, f, a, b, n) {
  const h = b.minus(a).div(n);
  let suma = f(a).plus(f(b));
  for (let i = 1; i < n; i++) {
    const xi = a.plus(h.times(i));
    suma = suma.plus(f(xi).times(i % 2 === 0 ? 2 : 4));
  }
  return suma.times(h).div(3);
}

function trapecioCompuesto(num, f, a, b, n) {
  const h = b.minus(a).div(n);
  let suma = f(a).plus(f(b)).div(2);
  for (let i = 1; i < n; i++) {
    suma = suma.plus(f(a.plus(h.times(i))));
  }
  return suma.times(h);
}

/**
 * Serie de Taylor alrededor de x0 con `terminos` términos.
 * Coeficientes exactos vía derivación simbólica; factoriales con Decimal.
 */
export function taylor({ sym, num }, { expresion, variable = 'x', x0 = '0', terminos = 6, evaluarEn = null }) {
  const nTerminos = Number(terminos);
  if (!Number.isInteger(nTerminos) || nTerminos < 1 || nTerminos > 20) {
    const err = new Error('El número de términos debe ser un entero entre 1 y 20.');
    err.status = 400;
    throw err;
  }
  const centro = num.decimal(x0);
  let nodo = sym.parse(expresion);
  const pasos = [];
  const coeficientes = [];
  const terminosTexto = [];
  const terminosTex = [];

  let factorial = num.decimal(1);
  for (let k = 0; k < nTerminos; k++) {
    if (k > 0) {
      nodo = sym.derivative(nodo, variable, 1);
      factorial = factorial.times(k);
    }
    const fk = sym.compileFunction(nodo, variable)(centro);
    const coef = fk.div(factorial);
    coeficientes.push(coef.toString());
    if (!coef.isZero()) {
      const base = centro.isZero() ? variable : `(${variable} - ${centro.toString()})`;
      const potencia = k === 0 ? '' : k === 1 ? `*${base}` : `*${base}^${k}`;
      terminosTexto.push(`(${coef.toString()})${potencia}`);
      const baseTex = centro.isZero() ? variable : `(${variable} - ${centro.toString()})`;
      const potTex = k === 0 ? '' : k === 1 ? baseTex : `${baseTex}^{${k}}`;
      terminosTex.push(`${coef.toSignificantDigits(8).toString()}${potTex ? '\\,' + potTex : ''}`);
    }
    pasos.push(`f^(${k})(${x0}) / ${k}! = ${coef.toSignificantDigits(12).toString()}`);
  }

  const polinomio = terminosTexto.length > 0 ? terminosTexto.join(' + ').replaceAll('+ (-', '- (') : '0';

  let valorNumerico = null;
  if (evaluarEn !== null && evaluarEn !== undefined && evaluarEn !== '') {
    const xEval = num.decimal(evaluarEn);
    let acumulado = num.decimal(0);
    const dx = xEval.minus(centro);
    for (let k = 0; k < coeficientes.length; k++) {
      acumulado = acumulado.plus(num.decimal(coeficientes[k]).times(dx.pow(k)));
    }
    valorNumerico = num.toStringValue(acumulado);
    pasos.push(`Polinomio evaluado en ${variable} = ${evaluarEn}: ${valorNumerico}`);
  }

  return mathResult({
    tipo: 'taylor',
    entrada: expresion,
    valorExacto: polinomio,
    valorNumerico,
    latex: {
      entrada: sym.toTex(expresion),
      resultado: terminosTex.length > 0 ? terminosTex.join(' + ').replaceAll('+ -', '- ') : '0',
    },
    pasos,
    advertencias: [],
    datos: { coeficientes, centro: centro.toString(), terminos: nTerminos },
    precision: num.precision,
  });
}

/** Evaluación exacta/numérica directa de una expresión, con simplificación paso a paso. */
export function evaluar({ sym, num }, { expresion, variables = {} }) {
  const nodo = sym.parse(expresion);
  // mathjs.simplify falla con resultados complejos ("Cannot convert Complex
  // number to Node"); en ese caso se evalúa la expresión original y es la
  // evaluación quien produce el error 422 con mensaje claro.
  const pasos = [];
  let simplificado;
  try {
    simplificado = simplificarConPasos(sym, nodo, pasos);
  } catch {
    simplificado = nodo;
    pasos.length = 0;
  }
  pasos.push(`Expresión simplificada: ${simplificado.toString()}`);
  let valorNumerico = null;
  try {
    const dec = sym.evaluate(nodo, variables);
    valorNumerico = num.toStringValue(dec);
    pasos.push(`Valor numérico a ${num.precision} dígitos: ${valorNumerico}`);
  } catch (e) {
    // Variables libres => resultado puramente simbólico, no es un error.
    // Todo lo demás (complejos, singularidades) SÍ se propaga con su mensaje.
    if (!/undefined symbol/i.test(e.message)) throw e;
    pasos.push('La expresión contiene variables libres; se devuelve sólo la forma simplificada.');
  }
  return mathResult({
    tipo: 'evaluacion',
    entrada: expresion,
    valorExacto: simplificado.toString(),
    valorNumerico,
    latex: { entrada: sym.toTex(nodo), resultado: sym.toTex(simplificado) },
    pasos,
    advertencias: [],
    datos: null,
    precision: num.precision,
  });
}
