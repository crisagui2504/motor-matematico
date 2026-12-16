/**
 * Motor discreto/lógico: grafos, lógica proposicional y combinatoria.
 *
 * Este motor NO usa Decimal ni el pipeline "expresión -> número" de los otros
 * motores: sus tipos son enteros exactos (BigInt), booleanos y estructuras.
 *
 * Mejora sobre el plan original: la combinatoria usa BigInt en lugar de
 * Decimal. Factoriales y combinaciones son enteros; BigInt los representa
 * de forma EXACTA sin límite de dígitos ni redondeo (Decimal redondearía a
 * la precisión configurada para factoriales muy grandes).
 */
export class DiscreteEngine {
  // ---------- Combinatoria (enteros exactos con BigInt) ----------

  /** n! exacto. */
  factorial(n) {
    validarEnteroNoNegativo(n, 'n');
    if (n > 10000) throw errorUsuario('n demasiado grande para factorial (máximo 10000).');
    let result = 1n;
    for (let i = 2n; i <= BigInt(n); i++) result *= i;
    return result;
  }

  /** Permutaciones P(n, r) = n! / (n-r)! exacto. */
  permutaciones(n, r) {
    validarEnteroNoNegativo(n, 'n');
    validarEnteroNoNegativo(r, 'r');
    if (r > n) throw errorUsuario('r no puede ser mayor que n.');
    let result = 1n;
    for (let i = BigInt(n - r + 1); i <= BigInt(n); i++) result *= i;
    return result;
  }

  /** Combinaciones C(n, r) exacto (multiplicativo, sin factoriales gigantes). */
  combinaciones(n, r) {
    validarEnteroNoNegativo(n, 'n');
    validarEnteroNoNegativo(r, 'r');
    if (r > n) throw errorUsuario('r no puede ser mayor que n.');
    const k = Math.min(r, n - r);
    let result = 1n;
    for (let i = 1; i <= k; i++) {
      result = (result * BigInt(n - k + i)) / BigInt(i);
    }
    return result;
  }

  // ---------- Sistemas numéricos (arquitectura de computadoras) ----------

  /**
   * Convierte un entero entre bases 2–36 usando BigInt: exacto sin importar
   * el tamaño (un float64 corrompería enteros arriba de 2^53, p. ej.
   * direcciones de 64 bits). Devuelve además los pasos de divisiones
   * sucesivas (método que se enseña en clase).
   */
  conversionBase(numero, deBase, aBase) {
    validarBase(deBase, 'base de origen');
    validarBase(aBase, 'base destino');
    const texto = String(numero).trim().toUpperCase();
    const negativo = texto.startsWith('-');
    const digitos = negativo ? texto.slice(1) : texto;
    if (digitos.length === 0) throw errorUsuario('Se requiere un número no vacío.');
    if (digitos.length > 10000) throw errorUsuario('Máximo 10000 dígitos.');

    // parse en base de origen
    let valor = 0n;
    const B = BigInt(deBase);
    for (const d of digitos) {
      const v = DIGITOS.indexOf(d);
      if (v === -1 || v >= deBase) {
        throw errorUsuario(`El dígito "${d}" no es válido en base ${deBase}.`);
      }
      valor = valor * B + BigInt(v);
    }

    // divisiones sucesivas hacia la base destino
    const pasos = [];
    const A = BigInt(aBase);
    let resto = valor;
    let resultado = '';
    if (resto === 0n) resultado = '0';
    while (resto > 0n) {
      const cociente = resto / A;
      const residuo = resto % A;
      if (pasos.length < 40) {
        pasos.push(`${resto} ÷ ${aBase} = ${cociente}, residuo ${DIGITOS[Number(residuo)]}`);
      }
      resultado = DIGITOS[Number(residuo)] + resultado;
      resto = cociente;
    }
    return {
      resultado: (negativo ? '-' : '') + resultado,
      decimal: (negativo ? '-' : '') + valor.toString(),
      pasos,
    };
  }

  // ---------- Teoría de números (criptografía, hashing) ----------

  /** MCD por algoritmo de Euclides, con los pasos de cada división. */
  mcd(a, b) {
    let x = absBigInt(parsearEntero(a, 'a'));
    let y = absBigInt(parsearEntero(b, 'b'));
    const pasos = [];
    while (y !== 0n) {
      const residuo = x % y;
      if (pasos.length < 60) pasos.push(`${x} = ${y}·${x / y} + ${residuo}`);
      x = y;
      y = residuo;
    }
    return { resultado: x, pasos };
  }

  /** MCM exacto vía MCD. */
  mcm(a, b) {
    const x = absBigInt(parsearEntero(a, 'a'));
    const y = absBigInt(parsearEntero(b, 'b'));
    if (x === 0n || y === 0n) return { resultado: 0n, pasos: ['mcm(0, n) = 0'] };
    const { resultado: g, pasos } = this.mcd(x, y);
    return { resultado: (x / g) * y, pasos: [...pasos, `mcm = a·b / mcd = ${(x / g) * y}`] };
  }

  /** Potencia modular (exponenciación rápida): base^exp mod m, exacta. */
  potenciaModular(base, exponente, modulo) {
    let b = parsearEntero(base, 'base');
    const e = parsearEntero(exponente, 'exponente');
    const m = parsearEntero(modulo, 'módulo');
    if (e < 0n) throw errorUsuario('El exponente debe ser no negativo (usa inverso modular para exponentes negativos).');
    if (m <= 0n) throw errorUsuario('El módulo debe ser positivo.');
    let resultado = 1n;
    b = ((b % m) + m) % m;
    let exp = e;
    let cuadraturas = 0;
    while (exp > 0n) {
      if (exp & 1n) resultado = (resultado * b) % m;
      b = (b * b) % m;
      exp >>= 1n;
      cuadraturas++;
    }
    return { resultado, pasos: [`Exponenciación rápida: ${cuadraturas} cuadraturas (O(log exp)).`] };
  }

  /** Inverso modular por Euclides extendido; error claro si no existe. */
  inversoModular(a, modulo) {
    const m = parsearEntero(modulo, 'módulo');
    if (m <= 1n) throw errorUsuario('El módulo debe ser mayor que 1.');
    const aNorm = ((parsearEntero(a, 'a') % m) + m) % m;
    let [viejo_r, r] = [aNorm, m];
    let [viejo_s, s] = [1n, 0n];
    while (r !== 0n) {
      const q = viejo_r / r;
      [viejo_r, r] = [r, viejo_r - q * r];
      [viejo_s, s] = [s, viejo_s - q * s];
    }
    if (viejo_r !== 1n) {
      throw errorUsuario(
        `No existe inverso de ${a} módulo ${m}: mcd(${a}, ${m}) = ${viejo_r} ≠ 1 (no son coprimos).`
      );
    }
    const inverso = ((viejo_s % m) + m) % m;
    return {
      resultado: inverso,
      pasos: [`Euclides extendido: ${a}·${inverso} ≡ 1 (mod ${m}).`],
    };
  }

  // ---------- Lógica proposicional ----------

  /**
   * Genera la tabla de verdad de una expresión booleana.
   * Operadores soportados: ! ¬ ~ (NOT), & ∧ (AND), | ∨ (OR), ^ ⊕ (XOR),
   * -> → (implicación), <-> ↔ (bicondicional). Variables: letras (p, q, r…).
   * @returns {{ variables: string[], filas: Array<{valores: number[], resultado: number}>, esTautologia: boolean, esContradiccion: boolean }}
   */
  tablaVerdad(expresion) {
    const ast = parseBool(expresion);
    const variables = [...collectVars(ast)].sort();
    if (variables.length === 0) throw errorUsuario('La expresión no contiene variables proposicionales.');
    if (variables.length > 8) throw errorUsuario('Máximo 8 variables proposicionales (256 filas).');

    const filas = [];
    let todasVerdaderas = true;
    let todasFalsas = true;
    const total = 1 << variables.length;
    for (let mask = total - 1; mask >= 0; mask--) {
      const scope = {};
      const valores = [];
      variables.forEach((v, i) => {
        const bit = (mask >> (variables.length - 1 - i)) & 1;
        scope[v] = bit === 1;
        valores.push(bit);
      });
      const resultado = evalBool(ast, scope) ? 1 : 0;
      if (resultado === 1) todasFalsas = false;
      else todasVerdaderas = false;
      filas.push({ valores, resultado });
    }
    return {
      variables,
      filas,
      esTautologia: todasVerdaderas,
      esContradiccion: todasFalsas,
    };
  }

  // ---------- Grafos ----------

  /**
   * @param {{ nodos: string[], aristas: Array<{de: string, a: string, peso?: number}>, dirigido?: boolean }} grafo
   */
  construirAdyacencia(grafo) {
    const { nodos, aristas, dirigido = false } = grafo ?? {};
    if (!Array.isArray(nodos) || nodos.length === 0) throw errorUsuario('El grafo necesita una lista de nodos.');
    if (!Array.isArray(aristas)) throw errorUsuario('El grafo necesita una lista de aristas.');
    const ady = new Map(nodos.map((n) => [String(n), []]));
    for (const { de, a, peso = 1 } of aristas) {
      if (!ady.has(String(de)) || !ady.has(String(a))) {
        throw errorUsuario(`Arista con nodo inexistente: ${de} -> ${a}`);
      }
      if (typeof peso !== 'number' || !Number.isFinite(peso) || peso < 0) {
        throw errorUsuario(`Peso inválido en arista ${de} -> ${a} (debe ser número no negativo).`);
      }
      ady.get(String(de)).push({ nodo: String(a), peso });
      if (!dirigido) ady.get(String(a)).push({ nodo: String(de), peso });
    }
    return ady;
  }

  bfs(grafo, origen) {
    const ady = this.construirAdyacencia(grafo);
    validarNodo(ady, origen);
    const visitados = new Set([origen]);
    const orden = [];
    const cola = [origen];
    while (cola.length > 0) {
      const actual = cola.shift();
      orden.push(actual);
      for (const { nodo } of ady.get(actual)) {
        if (!visitados.has(nodo)) {
          visitados.add(nodo);
          cola.push(nodo);
        }
      }
    }
    return { orden, alcanzados: orden.length, total: ady.size };
  }

  dfs(grafo, origen) {
    const ady = this.construirAdyacencia(grafo);
    validarNodo(ady, origen);
    const visitados = new Set();
    const orden = [];
    const pila = [origen];
    while (pila.length > 0) {
      const actual = pila.pop();
      if (visitados.has(actual)) continue;
      visitados.add(actual);
      orden.push(actual);
      const vecinos = ady.get(actual);
      for (let i = vecinos.length - 1; i >= 0; i--) {
        if (!visitados.has(vecinos[i].nodo)) pila.push(vecinos[i].nodo);
      }
    }
    return { orden, alcanzados: orden.length, total: ady.size };
  }

  /** Dijkstra con reconstrucción de ruta. Pesos: números no negativos. */
  dijkstra(grafo, origen, destino) {
    const ady = this.construirAdyacencia(grafo);
    validarNodo(ady, origen);
    if (destino !== undefined) validarNodo(ady, destino);

    const dist = new Map([...ady.keys()].map((n) => [n, Infinity]));
    const previo = new Map();
    dist.set(origen, 0);
    const pendientes = new Set(ady.keys());

    while (pendientes.size > 0) {
      let actual = null;
      let mejor = Infinity;
      for (const n of pendientes) {
        if (dist.get(n) < mejor) {
          mejor = dist.get(n);
          actual = n;
        }
      }
      if (actual === null) break; // resto inalcanzable
      pendientes.delete(actual);
      for (const { nodo, peso } of ady.get(actual)) {
        const alt = dist.get(actual) + peso;
        if (alt < dist.get(nodo)) {
          dist.set(nodo, alt);
          previo.set(nodo, actual);
        }
      }
    }

    const distancias = Object.fromEntries(
      [...dist.entries()].map(([n, d]) => [n, d === Infinity ? null : d])
    );
    let ruta = null;
    if (destino !== undefined && dist.get(destino) !== Infinity) {
      ruta = [destino];
      while (ruta[0] !== origen) ruta.unshift(previo.get(ruta[0]));
    }
    return { distancias, ruta, origen, destino: destino ?? null };
  }
}

// ---------- helpers ----------

const DIGITOS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';

function validarBase(base, nombre) {
  if (!Number.isInteger(base) || base < 2 || base > 36) {
    throw errorUsuario(`La ${nombre} debe ser un entero entre 2 y 36 (recibido: ${base}).`);
  }
}

function parsearEntero(valor, nombre) {
  try {
    return BigInt(String(valor).trim());
  } catch {
    throw errorUsuario(`${nombre} debe ser un entero (recibido: "${valor}").`);
  }
}

function absBigInt(n) {
  return n < 0n ? -n : n;
}

function errorUsuario(mensaje) {
  const err = new Error(mensaje);
  err.status = 400;
  return err;
}

function validarEnteroNoNegativo(n, nombre) {
  if (!Number.isInteger(n) || n < 0) {
    throw errorUsuario(`${nombre} debe ser un entero no negativo (recibido: ${n}).`);
  }
}

function validarNodo(ady, nodo) {
  if (!ady.has(nodo)) throw errorUsuario(`El nodo "${nodo}" no existe en el grafo.`);
}

// Parser descendente recursivo para lógica proposicional.
// Precedencia (menor a mayor): <-> , -> , | , ^ , & , !
function tokenizeBool(input) {
  const tokens = [];
  let i = 0;
  const s = input
    .replaceAll('↔', '<->')
    .replaceAll('→', '->')
    .replaceAll('∧', '&')
    .replaceAll('∨', '|')
    .replaceAll('⊕', '^')
    .replaceAll('¬', '!')
    .replaceAll('~', '!');
  while (i < s.length) {
    const c = s[i];
    if (c === ' ' || c === '\t') { i++; continue; }
    if (s.startsWith('<->', i)) { tokens.push('<->'); i += 3; continue; }
    if (s.startsWith('->', i)) { tokens.push('->'); i += 2; continue; }
    if ('&|^!()'.includes(c)) { tokens.push(c); i++; continue; }
    if (/[A-Za-z]/.test(c)) {
      let j = i;
      while (j < s.length && /[A-Za-z0-9_]/.test(s[j])) j++;
      tokens.push({ variable: s.slice(i, j) });
      i = j;
      continue;
    }
    if (c === '1' || c === '0') { tokens.push({ constante: c === '1' }); i++; continue; }
    throw errorUsuario(`Carácter no reconocido en expresión lógica: "${c}"`);
  }
  return tokens;
}

function parseBool(input) {
  if (typeof input !== 'string' || input.trim() === '') {
    throw errorUsuario('Se requiere una expresión lógica no vacía.');
  }
  const tokens = tokenizeBool(input);
  let pos = 0;
  const peek = () => tokens[pos];
  const eat = () => tokens[pos++];

  function bicondicional() {
    let left = implicacion();
    while (peek() === '<->') { eat(); left = { op: '<->', left, right: implicacion() }; }
    return left;
  }
  function implicacion() {
    const left = disyuncion();
    if (peek() === '->') { eat(); return { op: '->', left, right: implicacion() }; } // asocia a la derecha
    return left;
  }
  function disyuncion() {
    let left = xor();
    while (peek() === '|') { eat(); left = { op: '|', left, right: xor() }; }
    return left;
  }
  function xor() {
    let left = conjuncion();
    while (peek() === '^') { eat(); left = { op: '^', left, right: conjuncion() }; }
    return left;
  }
  function conjuncion() {
    let left = unario();
    while (peek() === '&') { eat(); left = { op: '&', left, right: unario() }; }
    return left;
  }
  function unario() {
    if (peek() === '!') { eat(); return { op: '!', operand: unario() }; }
    return atomo();
  }
  function atomo() {
    const t = eat();
    if (t === '(') {
      const inner = bicondicional();
      if (eat() !== ')') throw errorUsuario('Paréntesis sin cerrar en la expresión lógica.');
      return inner;
    }
    if (t && typeof t === 'object') return t;
    throw errorUsuario('Expresión lógica mal formada.');
  }

  const ast = bicondicional();
  if (pos !== tokens.length) throw errorUsuario('Expresión lógica mal formada (tokens sobrantes).');
  return ast;
}

function collectVars(ast, set = new Set()) {
  if (ast.variable) set.add(ast.variable);
  if (ast.operand) collectVars(ast.operand, set);
  if (ast.left) collectVars(ast.left, set);
  if (ast.right) collectVars(ast.right, set);
  return set;
}

function evalBool(ast, scope) {
  if ('constante' in ast) return ast.constante;
  if (ast.variable) return scope[ast.variable];
  switch (ast.op) {
    case '!': return !evalBool(ast.operand, scope);
    case '&': return evalBool(ast.left, scope) && evalBool(ast.right, scope);
    case '|': return evalBool(ast.left, scope) || evalBool(ast.right, scope);
    case '^': return evalBool(ast.left, scope) !== evalBool(ast.right, scope);
    case '->': return !evalBool(ast.left, scope) || evalBool(ast.right, scope);
    case '<->': return evalBool(ast.left, scope) === evalBool(ast.right, scope);
    default: throw errorUsuario(`Operador desconocido: ${ast.op}`);
  }
}
