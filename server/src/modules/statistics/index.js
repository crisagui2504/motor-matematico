import { mathResult } from '../../core/contract.js';
import { minimosCuadrados } from '../numericalMethods/index.js';

/**
 * Estadística descriptiva y regresión sobre Decimal.
 */

function errorUsuario(mensaje) {
  const err = new Error(mensaje);
  err.status = 400;
  return err;
}

function parseDatos(num, datos) {
  if (!Array.isArray(datos) || datos.length === 0) {
    throw errorUsuario('Se requiere una lista de datos numéricos no vacía.');
  }
  if (datos.length > 100000) throw errorUsuario('Máximo 100000 datos.');
  return datos.map((v) => num.decimal(v));
}

export function descriptiva({ num }, { datos }) {
  const xs = parseDatos(num, datos);
  const n = xs.length;

  let suma = num.decimal(0);
  for (const x of xs) suma = suma.plus(x);
  const media = suma.div(n);

  const ordenados = xs.slice().sort((a, b) => a.comparedTo(b));
  const mediana =
    n % 2 === 1
      ? ordenados[(n - 1) / 2]
      : ordenados[n / 2 - 1].plus(ordenados[n / 2]).div(2);

  // moda(s)
  const frecuencias = new Map();
  for (const x of xs) {
    const clave = x.toString();
    frecuencias.set(clave, (frecuencias.get(clave) ?? 0) + 1);
  }
  const maxFrecuencia = Math.max(...frecuencias.values());
  const modas = maxFrecuencia > 1
    ? [...frecuencias.entries()].filter(([, f]) => f === maxFrecuencia).map(([v]) => v)
    : [];

  let sumaCuadrados = num.decimal(0);
  for (const x of xs) sumaCuadrados = sumaCuadrados.plus(x.minus(media).pow(2));
  const varianzaPoblacional = sumaCuadrados.div(n);
  const varianzaMuestral = n > 1 ? sumaCuadrados.div(n - 1) : num.decimal(0);

  return mathResult({
    tipo: 'estadistica-descriptiva',
    entrada: `${n} datos`,
    pasos: [
      `Media = Σxᵢ / n = ${media.toString()}`,
      `Mediana = ${mediana.toString()}`,
      modas.length > 0 ? `Moda(s): ${modas.join(', ')} (frecuencia ${maxFrecuencia})` : 'Sin moda (todos los valores son únicos).',
      `Varianza muestral (n−1) = ${varianzaMuestral.toString()}`,
    ],
    datos: {
      n,
      media: media.toString(),
      mediana: mediana.toString(),
      modas,
      varianzaPoblacional: varianzaPoblacional.toString(),
      varianzaMuestral: varianzaMuestral.toString(),
      desviacionPoblacional: varianzaPoblacional.sqrt().toString(),
      desviacionMuestral: varianzaMuestral.sqrt().toString(),
      minimo: ordenados[0].toString(),
      maximo: ordenados[n - 1].toString(),
      rango: ordenados[n - 1].minus(ordenados[0]).toString(),
    },
    precision: num.precision,
  });
}

/** Regresión (reutiliza mínimos cuadrados del módulo de métodos numéricos). */
export function regresion(engines, { puntos, grado = 1 }) {
  const resultado = minimosCuadrados(engines, { puntos, grado });
  return { ...resultado, tipo: 'regresion' };
}

/** Distribuciones: normal (pdf/cdf), binomial y Poisson, todas sobre Decimal. */
export function distribucion({ num, discrete }, params) {
  const { tipo } = params;
  const pasos = [];
  let datos;

  if (tipo === 'normal') {
    const media = num.decimal(params.media ?? 0);
    const sigma = num.decimal(params.desviacion ?? 1);
    if (sigma.lessThanOrEqualTo(0)) throw errorUsuario('La desviación estándar debe ser positiva.');
    const x = num.decimal(params.x);
    const z = x.minus(media).div(sigma);
    const pdf = num
      .decimal(-0.5)
      .times(z.pow(2))
      .exp()
      .div(sigma.times(num.pi().times(2).sqrt()));
    const cdf = cdfNormal(num, z);
    pasos.push(`z = (x − μ)/σ = ${z.toSignificantDigits(15)}`);
    datos = { z: z.toString(), pdf: pdf.toString(), cdf: cdf.toString() };
  } else if (tipo === 'binomial') {
    const n = Number(params.n);
    const k = Number(params.k);
    const p = num.decimal(params.p);
    if (p.lessThan(0) || p.greaterThan(1)) throw errorUsuario('p debe estar en [0, 1].');
    const combinacion = num.decimal(discrete.combinaciones(n, k).toString());
    const probabilidad = combinacion.times(p.pow(k)).times(num.decimal(1).minus(p).pow(n - k));
    let acumulada = num.decimal(0);
    for (let i = 0; i <= k; i++) {
      const c = num.decimal(discrete.combinaciones(n, i).toString());
      acumulada = acumulada.plus(c.times(p.pow(i)).times(num.decimal(1).minus(p).pow(n - i)));
    }
    pasos.push(`P(X = ${k}) = C(${n},${k})·p^${k}·(1−p)^${n - k}`);
    datos = { probabilidad: probabilidad.toString(), acumulada: acumulada.toString() };
  } else if (tipo === 'poisson') {
    const lambda = num.decimal(params.lambda);
    const k = Number(params.k);
    if (lambda.lessThanOrEqualTo(0)) throw errorUsuario('λ debe ser positiva.');
    if (!Number.isInteger(k) || k < 0 || k > 10000) throw errorUsuario('k debe ser un entero entre 0 y 10000.');
    const factorial = num.decimal(discrete.factorial(k).toString());
    const probabilidad = lambda.pow(k).times(lambda.negated().exp()).div(factorial);
    let acumulada = num.decimal(0);
    for (let i = 0; i <= k; i++) {
      acumulada = acumulada.plus(
        lambda.pow(i).times(lambda.negated().exp()).div(num.decimal(discrete.factorial(i).toString()))
      );
    }
    pasos.push(`P(X = ${k}) = λ^${k}·e^(−λ)/${k}!`);
    datos = { probabilidad: probabilidad.toString(), acumulada: acumulada.toString() };
  } else {
    throw errorUsuario('tipo debe ser "normal", "binomial" o "poisson".');
  }

  return mathResult({
    tipo: `distribucion-${tipo}`,
    entrada: JSON.stringify(params),
    pasos,
    datos,
    precision: num.precision,
  });
}

/**
 * CDF normal estándar por serie de Taylor de erf.
 *
 * La serie alternante de erf sufre cancelación catastrófica para |t| grande
 * (los términos intermedios crecen como e^(t²) antes de cancelarse). Para no
 * perder dígitos, se calcula con una precisión interna elevada en
 * ~0.4343·t² dígitos (el tamaño del término máximo) y se redondea al final.
 * Más allá de |z| = 12 la cola es < 1e−32 y se satura a 0/1.
 */
function cdfNormal(num, z) {
  const uno = num.decimal(1);
  if (z.abs().greaterThan(12)) return z.isNegative() ? num.decimal(0) : uno;

  const tAprox = z.toNumber() / Math.SQRT2; // sólo para dimensionar la precisión interna
  const digitosExtra = Math.ceil(0.4343 * tAprox * tAprox) + 10;
  const D = num.Decimal.clone({ precision: num.precision + digitosExtra });

  const t = new D(z.toString()).div(new D(2).sqrt());
  // erf(t) = 2/√π · Σ (−1)^n t^(2n+1) / (n!(2n+1))
  let suma = new D(0);
  let termino = t;
  let n = 0;
  const tCuadrado = t.pow(2);
  const tolerancia = new D(10).pow(-(num.precision + digitosExtra));
  while (termino.abs().greaterThan(tolerancia) && n < 5000) {
    suma = suma.plus(termino.div(2 * n + 1));
    n++;
    termino = termino.negated().times(tCuadrado).div(n);
  }
  const pi = D.acos(-1);
  const erf = suma.times(2).div(pi.sqrt());
  const cdf = new D(1).plus(erf).div(2);
  // redondeo final a la precisión del request
  return num.decimal(cdf.toSignificantDigits(num.precision).toString());
}
