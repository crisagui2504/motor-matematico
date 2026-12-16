import { mathResult } from '../../core/contract.js';

/**
 * Álgebra lineal sobre Decimal, escrita a mano (no existe un NumPy maduro
 * con precisión arbitraria en JS). Eliminación gaussiana con pivoteo parcial,
 * determinante, inversa y resolución de Ax = b, con detección de matrices
 * mal condicionadas (advertencia explícita, nunca resultado silencioso).
 */

const MAX_DIM = 50;

/**
 * Convierte una celda a Decimal. Acepta números directos ("2.5") y también
 * expresiones exactas ("1/3", "sqrt(2)", "pi/4") vía el motor simbólico,
 * evaluadas a la precisión del request.
 */
function parseCelda(engines, valor, contexto) {
  try {
    return engines.num.decimal(valor);
  } catch {
    try {
      return engines.sym.evaluate(String(valor));
    } catch {
      throw errorUsuario(`Valor inválido en ${contexto}: "${valor}"`);
    }
  }
}

/** Convierte una matriz de strings a Decimal[][] validando forma rectangular. */
function parseMatriz(engines, entrada, nombre = 'A') {
  if (!Array.isArray(entrada) || entrada.length === 0 || !Array.isArray(entrada[0])) {
    throw errorUsuario(`La matriz ${nombre} debe ser un arreglo de filas no vacío.`);
  }
  if (entrada.length > MAX_DIM || entrada[0].length > MAX_DIM) {
    throw errorUsuario(`Dimensión máxima soportada: ${MAX_DIM}x${MAX_DIM}.`);
  }
  const cols = entrada[0].length;
  return entrada.map((fila, i) => {
    if (!Array.isArray(fila) || fila.length !== cols) {
      throw errorUsuario(`La fila ${i + 1} de ${nombre} no tiene ${cols} columnas (matriz no rectangular).`);
    }
    return fila.map((v, j) => parseCelda(engines, v, `${nombre}[${i + 1}][${j + 1}]`));
  });
}

function aStrings(M) {
  return M.map((fila) => fila.map((v) => v.toString()));
}

function normaInf(M) {
  let max = null;
  for (const fila of M) {
    let suma = fila[0].abs();
    for (let j = 1; j < fila.length; j++) suma = suma.plus(fila[j].abs());
    if (max === null || suma.greaterThan(max)) max = suma;
  }
  return max;
}

function errorUsuario(mensaje) {
  const err = new Error(mensaje);
  err.status = 400;
  return err;
}

// ---------- operaciones básicas ----------

export function operacion(engines, { matrizA, matrizB = null, operacion: op }) {
  const { num } = engines;
  const A = parseMatriz(engines, matrizA, 'A');
  let resultado;
  let descripcion;

  switch (op) {
    case 'suma':
    case 'resta': {
      const B = parseMatriz(engines, matrizB, 'B');
      if (A.length !== B.length || A[0].length !== B[0].length) {
        throw errorUsuario('Para sumar o restar, A y B deben tener las mismas dimensiones.');
      }
      resultado = A.map((fila, i) =>
        fila.map((v, j) => (op === 'suma' ? v.plus(B[i][j]) : v.minus(B[i][j])))
      );
      descripcion = op === 'suma' ? 'A + B' : 'A - B';
      break;
    }
    case 'multiplicacion': {
      const B = parseMatriz(engines, matrizB, 'B');
      if (A[0].length !== B.length) {
        throw errorUsuario(`No se puede multiplicar: A es ${A.length}x${A[0].length} y B es ${B.length}x${B[0].length}.`);
      }
      resultado = A.map((fila) =>
        B[0].map((_, j) => {
          let suma = num.decimal(0);
          for (let k = 0; k < B.length; k++) suma = suma.plus(fila[k].times(B[k][j]));
          return suma;
        })
      );
      descripcion = 'A × B';
      break;
    }
    case 'transpuesta': {
      resultado = A[0].map((_, j) => A.map((fila) => fila[j]));
      descripcion = 'Aᵀ';
      break;
    }
    default:
      throw errorUsuario(`Operación desconocida: "${op}". Usa suma, resta, multiplicacion o transpuesta.`);
  }

  return mathResult({
    tipo: 'matriz-operacion',
    entrada: descripcion,
    valorExacto: null,
    valorNumerico: null,
    pasos: [`Operación ${descripcion} sobre matrices de ${A.length}x${A[0].length}.`],
    datos: { matriz: aStrings(resultado) },
    precision: num.precision,
  });
}

// ---------- eliminación gaussiana con pivoteo parcial ----------

/**
 * Descompone (in place sobre copia) y devuelve { U, permutaciones, intercambios, pivotesCero }.
 * Aplica las mismas operaciones a los términos independientes `rhs` (matriz columna o identidad).
 */
function gaussPivoteo(num, A, rhs) {
  const n = A.length;
  const U = A.map((fila) => fila.slice());
  const B = rhs.map((fila) => fila.slice());
  let intercambios = 0;
  const pasos = [];
  let singular = false;

  for (let col = 0; col < n; col++) {
    // pivoteo parcial: fila con mayor |valor| en la columna
    let piv = col;
    for (let i = col + 1; i < n; i++) {
      if (U[i][col].abs().greaterThan(U[piv][col].abs())) piv = i;
    }
    if (U[piv][col].isZero()) {
      singular = true;
      continue;
    }
    if (piv !== col) {
      [U[piv], U[col]] = [U[col], U[piv]];
      [B[piv], B[col]] = [B[col], B[piv]];
      intercambios++;
      pasos.push(`Pivoteo: intercambio de filas ${col + 1} y ${piv + 1}.`);
    }
    for (let i = col + 1; i < n; i++) {
      if (U[i][col].isZero()) continue;
      const factor = U[i][col].div(U[col][col]);
      for (let j = col; j < n; j++) U[i][j] = U[i][j].minus(factor.times(U[col][j]));
      for (let j = 0; j < B[0].length; j++) B[i][j] = B[i][j].minus(factor.times(B[col][j]));
      pasos.push(`F${i + 1} := F${i + 1} - (${factor.toSignificantDigits(6)})·F${col + 1}`);
    }
  }
  return { U, B, intercambios, singular, pasos };
}

function sustitucionRegresiva(num, U, B) {
  const n = U.length;
  const m = B[0].length;
  const X = Array.from({ length: n }, () => new Array(m));
  for (let j = 0; j < m; j++) {
    for (let i = n - 1; i >= 0; i--) {
      let suma = B[i][j];
      for (let k = i + 1; k < n; k++) suma = suma.minus(U[i][k].times(X[k][j]));
      X[i][j] = suma.div(U[i][i]);
    }
  }
  return X;
}

function validarCuadrada(A) {
  if (A.length !== A[0].length) {
    throw errorUsuario(`Se requiere una matriz cuadrada (recibida ${A.length}x${A[0].length}).`);
  }
}

function calcularInversa(num, A) {
  const n = A.length;
  const identidad = Array.from({ length: n }, (_, i) =>
    Array.from({ length: n }, (_, j) => num.decimal(i === j ? 1 : 0))
  );
  const { U, B, singular } = gaussPivoteo(num, A, identidad);
  if (singular) return null;
  return sustitucionRegresiva(num, U, B);
}

/** Número de condición κ∞(A) = ‖A‖∞ · ‖A⁻¹‖∞ y advertencia si es alto. */
function evaluarCondicion(num, A, inversa, advertencias) {
  if (!inversa) return null;
  const cond = normaInf(A).times(normaInf(inversa));
  // Umbral: si κ ~ 10^k, se pierden ~k dígitos. Advertir si consume más de
  // la mitad de la precisión disponible.
  const digitosPerdidos = cond.log(10);
  if (digitosPerdidos.greaterThan(num.precision / 2)) {
    advertencias.push(
      `Matriz mal condicionada: κ∞(A) ≈ ${cond.toSignificantDigits(4)}. Se pierden ~${digitosPerdidos.toFixed(0)} dígitos de precisión; el resultado puede no ser confiable. Aumenta la precisión de trabajo.`
    );
  } else if (digitosPerdidos.greaterThan(8)) {
    advertencias.push(
      `Advertencia: número de condición alto (κ∞(A) ≈ ${cond.toSignificantDigits(4)}). El resultado pierde ~${digitosPerdidos.toFixed(0)} dígitos.`
    );
  }
  return cond;
}

export function determinante(engines, { matriz }) {
  const { num } = engines;
  const A = parseMatriz(engines, matriz);
  validarCuadrada(A);
  const { U, intercambios, singular } = gaussPivoteo(num, A, A.map(() => [num.decimal(0)]));
  let det = num.decimal(singular ? 0 : intercambios % 2 === 0 ? 1 : -1);
  if (!singular) for (let i = 0; i < U.length; i++) det = det.times(U[i][i]);

  return mathResult({
    tipo: 'determinante',
    entrada: `det(A), A de ${A.length}x${A.length}`,
    valorExacto: null,
    valorNumerico: det.toString(),
    pasos: [
      `Eliminación gaussiana con pivoteo parcial (${intercambios} intercambios de fila).`,
      `det(A) = (−1)^${intercambios} · producto de la diagonal de U = ${det.toString()}`,
    ],
    datos: { triangular: aStrings(U) },
    precision: num.precision,
  });
}

export function inversa(engines, { matriz }) {
  const { num } = engines;
  const A = parseMatriz(engines, matriz);
  validarCuadrada(A);
  const inv = calcularInversa(num, A);
  if (!inv) {
    throw Object.assign(new Error('La matriz es singular: no tiene inversa.'), { status: 422 });
  }
  const advertencias = [];
  const cond = evaluarCondicion(num, A, inv, advertencias);

  return mathResult({
    tipo: 'inversa',
    entrada: `A⁻¹, A de ${A.length}x${A.length}`,
    pasos: [
      'Gauss-Jordan con pivoteo parcial sobre [A | I].',
      cond ? `Número de condición κ∞(A) ≈ ${cond.toSignificantDigits(6)}` : '',
    ].filter(Boolean),
    advertencias,
    datos: { matriz: aStrings(inv), condicion: cond ? cond.toString() : null },
    precision: num.precision,
  });
}

/**
 * Eigenvalores por método de la potencia (dominante) o potencia inversa
 * (el de menor magnitud). Doble criterio de paro como todo método iterativo.
 * El cociente de Rayleigh da el eigenvalor a partir del eigenvector.
 */
export function eigenvalores(engines, { matriz, metodo = 'potencia', tolerancia = '1e-25', maxIteraciones = 300 }) {
  const { num } = engines;
  const A = parseMatriz(engines, matriz);
  validarCuadrada(A);
  const n = A.length;
  const tol = num.decimal(tolerancia);
  const maxIter = Number(maxIteraciones);
  if (tol.lessThanOrEqualTo(0)) throw errorUsuario('La tolerancia debe ser positiva.');
  if (!Number.isInteger(maxIter) || maxIter < 1 || maxIter > 5000) {
    throw errorUsuario('maxIteraciones debe ser un entero entre 1 y 5000.');
  }
  if (metodo !== 'potencia' && metodo !== 'potencia-inversa') {
    throw errorUsuario('metodo debe ser "potencia" (eigenvalor dominante) o "potencia-inversa" (el de menor magnitud).');
  }

  // vector inicial no nulo con componentes distintas (evita quedar ortogonal
  // al eigenvector dominante en matrices con simetrías simples)
  let v = Array.from({ length: n }, (_, i) => num.decimal(i + 1));
  const historial = [];
  const advertencias = [];
  let lambda = num.decimal(0);
  let convergio = false;

  const multiplicar = (M, x) =>
    M.map((fila) => fila.reduce((s, mij, j) => s.plus(mij.times(x[j])), num.decimal(0)));

  for (let k = 1; k <= maxIter; k++) {
    let w;
    if (metodo === 'potencia') {
      w = multiplicar(A, v);
    } else {
      const { U, B, singular } = gaussPivoteo(num, A, v.map((vi) => [vi]));
      if (singular) {
        // A singular => 0 es eigenvalor exacto
        return mathResult({
          tipo: 'eigenvalores',
          entrada: `A de ${n}x${n}`,
          valorNumerico: '0',
          pasos: ['La matriz es singular: λ = 0 es eigenvalor exacto (det(A) = 0).'],
          advertencias,
          datos: { metodo, convergio: true, historial },
          precision: num.precision,
        });
      }
      w = sustitucionRegresiva(num, U, B).map((fila) => fila[0]);
    }

    // normalización por norma infinito
    let norma = w[0].abs();
    for (const wi of w) if (wi.abs().greaterThan(norma)) norma = wi.abs();
    if (norma.isZero()) {
      advertencias.push(`El vector se anuló en la iteración ${k}; prueba otro vector inicial.`);
      break;
    }
    const vNuevo = w.map((wi) => wi.div(norma));

    // cociente de Rayleigh: λ = (v·Av)/(v·v)
    const Av = multiplicar(A, vNuevo);
    let numerador = num.decimal(0);
    let denominador = num.decimal(0);
    for (let i = 0; i < n; i++) {
      numerador = numerador.plus(vNuevo[i].times(Av[i]));
      denominador = denominador.plus(vNuevo[i].pow(2));
    }
    const lambdaNueva = numerador.div(denominador);
    const cambio = lambdaNueva.minus(lambda).abs();

    if (historial.length < 100) {
      historial.push({ iteracion: k, lambda: lambdaNueva.toString(), cambio: cambio.toString() });
    }
    v = vNuevo;
    lambda = lambdaNueva;
    if (k > 1 && cambio.lessThan(tol)) {
      convergio = true;
      break;
    }
  }

  if (!convergio && advertencias.length === 0) {
    advertencias.push(
      `No convergió en ${maxIter} iteraciones. Causas típicas: par de eigenvalores complejos conjugados, o dos eigenvalores reales con la misma magnitud — el método de la potencia no los separa. Considera el método QR (fase futura).`
    );
  }

  // residuo ‖Av − λv‖∞ como verificación INDEPENDIENTE de la convergencia
  // de λ: el cociente de Rayleigh puede quedarse constante sin que v sea
  // eigenvector (p. ej. matrices de rotación, cuyo espectro es complejo).
  const Av = multiplicar(A, v);
  let residuo = num.decimal(0);
  for (let i = 0; i < n; i++) {
    const r = Av[i].minus(lambda.times(v[i])).abs();
    if (r.greaterThan(residuo)) residuo = r;
  }
  const umbralResiduo = normaInf(A).plus(1).times(num.decimal(10).pow(-Math.floor(num.precision / 2)));
  if (convergio && residuo.greaterThan(umbralResiduo)) {
    convergio = false;
    advertencias.push(
      `λ se estabilizó pero el residuo ‖A·v − λ·v‖∞ = ${residuo.toSignificantDigits(4)} no es despreciable: v NO es eigenvector. Causa típica: eigenvalores complejos conjugados o de igual magnitud (el método de la potencia no aplica).`
    );
  }

  return mathResult({
    tipo: 'eigenvalores',
    entrada: `A de ${n}x${n}, método de la ${metodo === 'potencia' ? 'potencia (λ dominante)' : 'potencia inversa (λ de menor magnitud)'}`,
    valorNumerico: convergio ? lambda.toString() : null,
    pasos: [
      `Iteración v_{k+1} = ${metodo === 'potencia' ? 'A·v_k' : 'A⁻¹·v_k (resolviendo A·w = v con Gauss)'} normalizada, λ por cociente de Rayleigh.`,
      convergio
        ? `Convergió en ${historial.length} iteraciones: λ ≈ ${lambda.toSignificantDigits(20)}`
        : 'No convergió.',
      `Verificación: ‖A·v − λ·v‖∞ = ${residuo.toSignificantDigits(4)}`,
    ],
    advertencias,
    datos: {
      metodo,
      convergio,
      solucion: v.map((vi) => vi.toString()),
      residuo: residuo.toString(),
      historial,
    },
    precision: num.precision,
  });
}

export function resolverSistema(engines, { matriz, vector }) {
  const { num } = engines;
  const A = parseMatriz(engines, matriz);
  validarCuadrada(A);
  if (!Array.isArray(vector) || vector.length !== A.length) {
    throw errorUsuario(`El vector b debe tener ${A.length} componentes.`);
  }
  const b = vector.map((v, i) => [parseCelda(engines, v, `b[${i + 1}]`)]);
  const { U, B, singular, pasos } = gaussPivoteo(num, A, b);
  if (singular) {
    throw Object.assign(
      new Error('El sistema no tiene solución única (matriz singular): puede ser incompatible o tener infinitas soluciones.'),
      { status: 422 }
    );
  }
  const X = sustitucionRegresiva(num, U, B);
  const solucion = X.map((fila) => fila[0]);

  // Verificación: residuo r = Ax - b y condición de la matriz.
  const advertencias = [];
  let residuoMax = num.decimal(0);
  for (let i = 0; i < A.length; i++) {
    let suma = num.decimal(0);
    for (let j = 0; j < A.length; j++) suma = suma.plus(A[i][j].times(solucion[j]));
    const r = suma.minus(b[i][0]).abs();
    if (r.greaterThan(residuoMax)) residuoMax = r;
  }
  const inv = calcularInversa(num, A);
  evaluarCondicion(num, A, inv, advertencias);

  return mathResult({
    tipo: 'sistema-lineal',
    entrada: `Ax = b, A de ${A.length}x${A.length}`,
    pasos: [
      ...pasos.slice(0, 15),
      pasos.length > 15 ? `… (${pasos.length - 15} operaciones más)` : '',
      `Sustitución regresiva sobre la matriz triangular superior.`,
      `Residuo máximo ‖Ax − b‖∞ = ${residuoMax.toSignificantDigits(4)}`,
    ].filter(Boolean),
    advertencias,
    datos: {
      solucion: solucion.map((v) => v.toString()),
      residuoMaximo: residuoMax.toString(),
    },
    precision: num.precision,
  });
}
