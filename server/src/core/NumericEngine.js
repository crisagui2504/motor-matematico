import Decimal from 'decimal.js';

/**
 * Única puerta de entrada a decimal.js en todo el sistema.
 *
 * Regla de precisión: cada request crea su propia instancia de NumericEngine
 * con `Decimal.clone({ precision })`. Nunca se muta el Decimal global, para
 * que dos requests concurrentes con precisiones distintas no se pisen.
 *
 * La conversión Decimal -> Number sólo está permitida en la frontera de
 * graficación (ver toPlotNumber), nunca a mitad de un cálculo.
 */

const MAX_PRECISION = Number(process.env.MAX_PRECISION ?? 200);
const DEFAULT_PRECISION = 34;

export class NumericEngine {
  /**
   * @param {{ precision?: number }} [opts]
   */
  constructor({ precision = DEFAULT_PRECISION } = {}) {
    if (!Number.isInteger(precision) || precision < 4 || precision > MAX_PRECISION) {
      const err = new Error(
        `La precisión debe ser un entero entre 4 y ${MAX_PRECISION} dígitos (recibido: ${precision}).`
      );
      err.status = 400;
      throw err;
    }
    this.precision = precision;
    // Clon aislado: la configuración no afecta a otros requests.
    this.Decimal = Decimal.clone({
      precision,
      toExpNeg: -9e15,
      toExpPos: 9e15,
    });
  }

  /**
   * Crea un Decimal a partir de string, number entero pequeño u otro Decimal.
   * Los valores del usuario siempre deben llegar como string desde el API.
   * @param {string|number|import('decimal.js').Decimal} value
   */
  decimal(value) {
    try {
      return new this.Decimal(value);
    } catch {
      const err = new Error(`Valor numérico inválido: "${value}"`);
      err.status = 400;
      throw err;
    }
  }

  /** π calculado a la precisión de la instancia. */
  pi() {
    return this.Decimal.acos(-1);
  }

  /** e calculado a la precisión de la instancia. */
  e() {
    return this.Decimal.exp(1);
  }

  /**
   * Frontera de graficación: única conversión permitida a Number nativo.
   * Se usa exclusivamente para armar payloads de gráficas (Plotly/Chart.js).
   * @param {import('decimal.js').Decimal} dec
   */
  toPlotNumber(dec) {
    return dec.toNumber();
  }

  /**
   * Serializa un Decimal para el contrato JSON (siempre string, nunca Number).
   * @param {import('decimal.js').Decimal} dec
   */
  toStringValue(dec) {
    return dec.toString();
  }
}

export { MAX_PRECISION, DEFAULT_PRECISION };
