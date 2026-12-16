import { create, all } from 'mathjs';

/**
 * Motor simbólico (CAS) construido sobre el parser de mathjs.
 *
 * Igual que NumericEngine: se crea una instancia de mathjs POR REQUEST con
 * `create(all, config)`, configurada con BigNumber a la precisión pedida.
 * Nunca se comparte una instancia global mutable entre requests.
 *
 * El intercambio de valores entre mathjs.BigNumber y el Decimal del
 * NumericEngine se hace SIEMPRE por string (conversión sin pérdida).
 */
export class SymbolicEngine {
  /**
   * @param {import('./NumericEngine.js').NumericEngine} numericEngine
   */
  constructor(numericEngine) {
    this.numeric = numericEngine;
    this.math = create(all, {
      number: 'BigNumber',
      precision: numericEngine.precision,
    });
  }

  /**
   * Parsea una expresión; lanza error 400 con mensaje claro si es inválida.
   * @param {string} expression
   */
  parse(expression) {
    if (typeof expression !== 'string' || expression.trim() === '') {
      const err = new Error('Se requiere una expresión matemática no vacía.');
      err.status = 400;
      throw err;
    }
    try {
      return this.math.parse(expression);
    } catch (cause) {
      const err = new Error(`Expresión inválida: ${cause.message}`);
      err.status = 400;
      throw err;
    }
  }

  /** Simplificación algebraica. Devuelve el nodo simplificado. */
  simplify(expression) {
    const node = typeof expression === 'string' ? this.parse(expression) : expression;
    return this.math.simplify(node);
  }

  /**
   * Derivada simbólica exacta de orden n respecto a `variable`.
   * @returns nodo mathjs simplificado
   */
  derivative(expression, variable = 'x', order = 1) {
    if (!Number.isInteger(order) || order < 1 || order > 10) {
      const err = new Error('El orden de derivación debe ser un entero entre 1 y 10.');
      err.status = 400;
      throw err;
    }
    let node = typeof expression === 'string' ? this.parse(expression) : expression;
    for (let i = 0; i < order; i++) {
      node = this.math.derivative(node, variable);
    }
    return this.math.simplify(node);
  }

  /** Convierte un nodo o expresión a LaTeX para renderizar con KaTeX. */
  toTex(expression) {
    const node = typeof expression === 'string' ? this.parse(expression) : expression;
    return node.toTex({ parenthesis: 'auto' });
  }

  /**
   * Compila una expresión a una función f: Decimal -> Decimal (una variable).
   * El cruce mathjs.BigNumber <-> Decimal se hace por string, sin pérdida.
   * Lanza error claro si la evaluación produce complejos o no-finitos
   * (p. ej. singularidades como 1/x en 0 o tan(x) en pi/2).
   * @param {string} expression
   * @param {string} variable
   * @returns {(x: import('decimal.js').Decimal) => import('decimal.js').Decimal}
   */
  compileFunction(expression, variable = 'x') {
    const node = typeof expression === 'string' ? this.parse(expression) : expression;
    const compiled = node.compile();
    const math = this.math;
    const numeric = this.numeric;
    return (x) => {
      const result = compiled.evaluate({ [variable]: math.bignumber(x.toString()) });
      return toDecimal(result, numeric, expression, variable, x);
    };
  }

  /**
   * Compila f(x, y) para EDOs y' = f(x, y).
   * @returns {(x, y) => Decimal}
   */
  compileFunction2(expression, varX = 'x', varY = 'y') {
    const node = typeof expression === 'string' ? this.parse(expression) : expression;
    const compiled = node.compile();
    const math = this.math;
    const numeric = this.numeric;
    return (x, y) => {
      const result = compiled.evaluate({
        [varX]: math.bignumber(x.toString()),
        [varY]: math.bignumber(y.toString()),
      });
      return toDecimal(result, numeric, expression, varX, x);
    };
  }

  /**
   * Evalúa una expresión con un scope de valores (strings) y devuelve Decimal.
   */
  evaluate(expression, scope = {}) {
    const node = typeof expression === 'string' ? this.parse(expression) : expression;
    const bigScope = {};
    for (const [key, value] of Object.entries(scope)) {
      bigScope[key] = this.math.bignumber(String(value));
    }
    const result = node.compile().evaluate(bigScope);
    return toDecimal(result, this.numeric, String(expression));
  }
}

/** Convierte el resultado de mathjs a Decimal validando que sea real y finito. */
function toDecimal(result, numeric, expression, variable, x) {
  const where = variable !== undefined ? ` en ${variable} = ${x}` : '';
  if (result && result.isComplex) {
    const err = new Error(
      `La expresión "${expression}" produce un valor complejo${where}. Este módulo sólo opera sobre reales.`
    );
    err.status = 422;
    throw err;
  }
  // mathjs BigNumber es internamente un Decimal: convertir por string es exacto.
  let dec;
  try {
    dec = numeric.decimal(result.toString());
  } catch {
    const err = new Error(`La expresión "${expression}" no produce un valor numérico${where}.`);
    err.status = 422;
    throw err;
  }
  if (!dec.isFinite()) {
    const err = new Error(
      `La expresión "${expression}" no es finita${where} (posible singularidad o división entre cero).`
    );
    err.status = 422;
    throw err;
  }
  return dec;
}
