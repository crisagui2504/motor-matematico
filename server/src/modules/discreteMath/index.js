import { mathResult } from '../../core/contract.js';

/**
 * Módulo de matemáticas discretas: envuelve el DiscreteEngine en el
 * contrato JSON común. Los valores enteros exactos (BigInt) se serializan
 * como string — nunca como Number, que perdería dígitos arriba de 2^53.
 */

export function combinatoria({ discrete, num }, { operacion, n, r }) {
  const nInt = Number(n);
  const rInt = r !== undefined ? Number(r) : undefined;
  let resultado;
  let descripcion;

  switch (operacion) {
    case 'factorial':
      resultado = discrete.factorial(nInt);
      descripcion = `${nInt}!`;
      break;
    case 'permutaciones':
      resultado = discrete.permutaciones(nInt, rInt);
      descripcion = `P(${nInt}, ${rInt})`;
      break;
    case 'combinaciones':
      resultado = discrete.combinaciones(nInt, rInt);
      descripcion = `C(${nInt}, ${rInt})`;
      break;
    default: {
      const err = new Error('operacion debe ser "factorial", "permutaciones" o "combinaciones".');
      err.status = 400;
      throw err;
    }
  }

  const texto = resultado.toString();
  return mathResult({
    tipo: 'combinatoria',
    entrada: descripcion,
    valorExacto: texto,
    // valorNumerico en notación científica legible cuando el exacto es enorme
    valorNumerico: texto.length > 30 ? num.decimal(texto).toExponential(20) : texto,
    pasos: [`${descripcion} = ${texto.length > 80 ? texto.slice(0, 80) + `… (${texto.length} dígitos)` : texto} (entero exacto, sin redondeo)`],
    datos: { digitos: texto.length },
    precision: num.precision,
  });
}

/** Conversión entre bases 2–36 con BigInt (exacta para enteros de cualquier tamaño). */
export function bases({ discrete }, { numero, deBase, aBase }) {
  const { resultado, decimal, pasos } = discrete.conversionBase(numero, Number(deBase), Number(aBase));
  return mathResult({
    tipo: 'conversion-base',
    entrada: `${numero} (base ${deBase}) → base ${aBase}`,
    valorExacto: resultado,
    valorNumerico: decimal,
    pasos: [
      `Valor en decimal: ${decimal}`,
      ...pasos,
      `Resultado en base ${aBase}: ${resultado} (conversión exacta con enteros de precisión ilimitada).`,
    ],
    datos: { resultado, decimal, deBase: Number(deBase), aBase: Number(aBase) },
    precision: null,
  });
}

/** MCD, MCM, potencia modular e inverso modular — teoría de números exacta. */
export function teoriaNumeros({ discrete }, { operacion, a, b, modulo, exponente }) {
  let salida;
  let descripcion;
  switch (operacion) {
    case 'mcd':
      salida = discrete.mcd(a, b);
      descripcion = `mcd(${a}, ${b})`;
      break;
    case 'mcm':
      salida = discrete.mcm(a, b);
      descripcion = `mcm(${a}, ${b})`;
      break;
    case 'potencia-modular':
      salida = discrete.potenciaModular(a, exponente, modulo);
      descripcion = `${a}^${exponente} mod ${modulo}`;
      break;
    case 'inverso-modular':
      salida = discrete.inversoModular(a, modulo);
      descripcion = `${a}⁻¹ mod ${modulo}`;
      break;
    default: {
      const err = new Error('operacion debe ser "mcd", "mcm", "potencia-modular" o "inverso-modular".');
      err.status = 400;
      throw err;
    }
  }
  const texto = salida.resultado.toString();
  return mathResult({
    tipo: `teoria-numeros-${operacion}`,
    entrada: descripcion,
    valorExacto: texto,
    valorNumerico: texto,
    pasos: [`${descripcion} = ${texto}`, ...salida.pasos],
    datos: { digitos: texto.length },
    precision: null,
  });
}

export function tablaVerdad({ discrete }, { expresion }) {
  const tabla = discrete.tablaVerdad(expresion);
  const clasificacion = tabla.esTautologia
    ? 'TAUTOLOGÍA (verdadera en todas las interpretaciones)'
    : tabla.esContradiccion
      ? 'CONTRADICCIÓN (falsa en todas las interpretaciones)'
      : 'CONTINGENCIA (depende de los valores de verdad)';

  return mathResult({
    tipo: 'tabla-verdad',
    entrada: expresion,
    valorExacto: clasificacion,
    pasos: [
      `Variables: ${tabla.variables.join(', ')} (${tabla.filas.length} filas).`,
      `Clasificación: ${clasificacion}`,
    ],
    datos: tabla,
    precision: null,
  });
}

export function grafo({ discrete }, { algoritmo, grafo: g, origen, destino }) {
  let datos;
  const pasos = [];

  switch (algoritmo) {
    case 'bfs':
      datos = discrete.bfs(g, origen);
      pasos.push(`BFS desde "${origen}": ${datos.orden.join(' → ')}`);
      break;
    case 'dfs':
      datos = discrete.dfs(g, origen);
      pasos.push(`DFS desde "${origen}": ${datos.orden.join(' → ')}`);
      break;
    case 'dijkstra':
      datos = discrete.dijkstra(g, origen, destino);
      if (datos.ruta) {
        pasos.push(`Ruta más corta ${origen} → ${destino}: ${datos.ruta.join(' → ')} (distancia ${datos.distancias[destino]}).`);
      } else if (destino) {
        pasos.push(`No existe ruta de "${origen}" a "${destino}".`);
      } else {
        pasos.push(`Distancias mínimas desde "${origen}" calculadas para todos los nodos.`);
      }
      break;
    default: {
      const err = new Error('algoritmo debe ser "bfs", "dfs" o "dijkstra".');
      err.status = 400;
      throw err;
    }
  }

  return mathResult({
    tipo: `grafo-${algoritmo}`,
    entrada: `${g?.nodos?.length ?? 0} nodos, ${g?.aristas?.length ?? 0} aristas`,
    pasos,
    datos,
    precision: null,
  });
}
