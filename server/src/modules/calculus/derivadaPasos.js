/**
 * Derivación simbólica PASO A PASO.
 *
 * Recorre el árbol de sintaxis de mathjs y aplica las reglas de derivación
 * una por una, registrando cada aplicación con su nombre, explicación y la
 * ecuación en LaTeX — el estilo "resolución explicada" de Symbolab/Wolfram.
 *
 * El resultado final se verifica numéricamente contra la derivada de mathjs
 * en varios puntos; si no coinciden, el llamador descarta estos pasos y usa
 * el camino simple (la respuesta nunca depende sólo de este módulo).
 */

/**
 * @param {import('../../core/SymbolicEngine.js').SymbolicEngine} sym
 * @param {import('mathjs').MathNode} nodo
 * @param {string} variable
 * @returns {{ expresion: string, pasos: Array<{texto: string, latex?: string}> }}
 */
export function derivarConPasos(sym, nodo, variable) {
  const pasos = [];
  const ctx = { sym, variable, pasos, contador: 0 };
  const expresion = derivar(desenvolver(nodo), ctx, 0);
  return { expresion, pasos };
}

// ---------- núcleo recursivo ----------

function derivar(node, ctx, prof) {
  const { variable } = ctx;

  // constantes y símbolos
  if (!contieneVariable(node, variable)) {
    paso(ctx, prof, 'Regla de la constante', `${describir(node)} no depende de ${variable}, su derivada es 0`, node, '0');
    return '0';
  }
  if (node.isSymbolNode && node.name === variable) {
    paso(ctx, prof, 'Regla de la identidad', `la derivada de ${variable} es 1`, node, '1');
    return '1';
  }

  if (node.isParenthesisNode) return derivar(desenvolver(node), ctx, prof);

  if (node.isOperatorNode) return derivarOperador(node, ctx, prof);
  if (node.isFunctionNode) return derivarFuncion(node, ctx, prof);

  // nodo no soportado: fuera del alcance del explicador
  throw new NoSoportado(`nodo ${node.type}`);
}

function derivarOperador(node, ctx, prof) {
  const { variable } = ctx;
  const [a, b] = node.args.map(desenvolver);

  switch (node.op) {
    case '+':
    case '-': {
      if (node.args.length === 1) {
        // menos unario
        const du = derivar(a, ctx, prof + 1);
        return `-(${du})`;
      }
      paso(
        ctx, prof,
        'Regla de la suma/resta',
        `la derivada se distribuye término a término: (u ${node.op} v)' = u' ${node.op} v'`,
        node, null
      );
      const da = derivar(a, ctx, prof + 1);
      const db = derivar(b, ctx, prof + 1);
      return `(${da}) ${node.op} (${db})`;
    }

    case '*': {
      const aConst = !contieneVariable(a, variable);
      const bConst = !contieneVariable(b, variable);
      if (aConst || bConst) {
        const c = aConst ? a : b;
        const u = aConst ? b : a;
        paso(
          ctx, prof,
          'Constante por función',
          `la constante ${describir(c)} sale de la derivada: (c·u)' = c·u'`,
          node, null
        );
        const du = derivar(u, ctx, prof + 1);
        return `(${texto(c)}) * (${du})`;
      }
      paso(
        ctx, prof,
        'Regla del producto',
        `(u·v)' = u'·v + u·v', con u = ${describir(a)} y v = ${describir(b)}`,
        node, null
      );
      const da = derivar(a, ctx, prof + 1);
      const db = derivar(b, ctx, prof + 1);
      return `(${da}) * (${texto(b)}) + (${texto(a)}) * (${db})`;
    }

    case '/': {
      const bConst = !contieneVariable(b, variable);
      if (bConst) {
        paso(ctx, prof, 'Constante en el denominador', `(u/c)' = u'/c`, node, null);
        const da = derivar(a, ctx, prof + 1);
        return `(${da}) / (${texto(b)})`;
      }
      paso(
        ctx, prof,
        'Regla del cociente',
        `(u/v)' = (u'·v − u·v') / v², con u = ${describir(a)} y v = ${describir(b)}`,
        node, null
      );
      const da = derivar(a, ctx, prof + 1);
      const db = derivar(b, ctx, prof + 1);
      return `((${da}) * (${texto(b)}) - (${texto(a)}) * (${db})) / (${texto(b)})^2`;
    }

    case '^': {
      const baseConst = !contieneVariable(a, variable);
      const expConst = !contieneVariable(b, variable);
      if (expConst) {
        paso(
          ctx, prof,
          'Regla de la potencia',
          `(u^n)' = n·u^(n−1)·u', con n = ${describir(b)}`,
          node, null
        );
        const da = derivar(a, ctx, prof + 1);
        const nuevoExp = b.isConstantNode ? `${Number(b.value) - 1}` : `(${texto(b)}) - 1`;
        return `(${texto(b)}) * (${texto(a)})^(${nuevoExp}) * (${da})`;
      }
      if (baseConst) {
        paso(
          ctx, prof,
          'Regla exponencial',
          `(a^u)' = a^u·ln(a)·u', con a = ${describir(a)}`,
          node, null
        );
        const db = derivar(b, ctx, prof + 1);
        return `(${texto(node)}) * log(${texto(a)}) * (${db})`;
      }
      paso(
        ctx, prof,
        'Potencia general (derivación logarítmica)',
        `u^v = e^(v·ln u), entonces (u^v)' = u^v·(v'·ln(u) + v·u'/u)`,
        node, null
      );
      const da = derivar(a, ctx, prof + 1);
      const db = derivar(b, ctx, prof + 1);
      return `(${texto(node)}) * ((${db}) * log(${texto(a)}) + (${texto(b)}) * (${da}) / (${texto(a)}))`;
    }

    default:
      throw new NoSoportado(`operador ${node.op}`);
  }
}

// derivadas de funciones elementales: [d/du f(u), nombre de la regla]
const TABLA_FUNCIONES = {
  sin: (u) => [`cos(${u})`, "(sin u)' = cos(u)"],
  cos: (u) => [`-sin(${u})`, "(cos u)' = −sin(u)"],
  tan: (u) => [`sec(${u})^2`, "(tan u)' = sec²(u)"],
  sec: (u) => [`sec(${u}) * tan(${u})`, "(sec u)' = sec(u)·tan(u)"],
  csc: (u) => [`-csc(${u}) * cot(${u})`, "(csc u)' = −csc(u)·cot(u)"],
  cot: (u) => [`-csc(${u})^2`, "(cot u)' = −csc²(u)"],
  exp: (u) => [`exp(${u})`, "(eᵘ)' = eᵘ"],
  log: (u) => [`1 / (${u})`, "(ln u)' = 1/u"],
  log10: (u) => [`1 / ((${u}) * log(10))`, "(log₁₀ u)' = 1/(u·ln 10)"],
  log2: (u) => [`1 / ((${u}) * log(2))`, "(log₂ u)' = 1/(u·ln 2)"],
  sqrt: (u) => [`1 / (2 * sqrt(${u}))`, "(√u)' = 1/(2√u)"],
  asin: (u) => [`1 / sqrt(1 - (${u})^2)`, "(arcsin u)' = 1/√(1−u²)"],
  acos: (u) => [`-1 / sqrt(1 - (${u})^2)`, "(arccos u)' = −1/√(1−u²)"],
  atan: (u) => [`1 / (1 + (${u})^2)`, "(arctan u)' = 1/(1+u²)"],
  sinh: (u) => [`cosh(${u})`, "(sinh u)' = cosh(u)"],
  cosh: (u) => [`sinh(${u})`, "(cosh u)' = sinh(u)"],
  tanh: (u) => [`1 / cosh(${u})^2`, "(tanh u)' = sech²(u)"],
  abs: (u) => [`(${u}) / abs(${u})`, "(|u|)' = u/|u| (signo de u)"],
};

function derivarFuncion(node, ctx, prof) {
  const nombre = node.fn.name;
  const regla = TABLA_FUNCIONES[nombre];
  if (!regla || node.args.length !== 1) throw new NoSoportado(`función ${nombre}`);

  const u = desenvolver(node.args[0]);
  const uTexto = texto(u);
  const [dExterna, descripcion] = regla(uTexto);
  const esCadena = !(u.isSymbolNode && u.name === ctx.variable);

  if (esCadena) {
    paso(
      ctx, prof,
      'Regla de la cadena',
      `${descripcion}, y se multiplica por la derivada interna u' con u = ${describir(u)}`,
      node, null
    );
    const du = derivar(u, ctx, prof + 1);
    return `(${dExterna}) * (${du})`;
  }
  paso(ctx, prof, 'Derivada elemental', descripcion, node, dExterna);
  return dExterna;
}

// ---------- utilidades ----------

class NoSoportado extends Error {}
export { NoSoportado };

function desenvolver(node) {
  while (node.isParenthesisNode) node = node.content;
  return node;
}

function contieneVariable(node, variable) {
  return node.filter((n) => n.isSymbolNode && n.name === variable).length > 0;
}

function texto(node) {
  return node.toString();
}

function describir(node) {
  const s = node.toString();
  return s.length > 40 ? s.slice(0, 37) + '…' : s;
}

/** Registra un paso con su ecuación d/dx[...] en LaTeX. */
function paso(ctx, prof, regla, explicacion, nodoOriginal, resultadoDirecto) {
  ctx.contador++;
  const sangria = ' '.repeat(Math.min(prof, 4)); // em-space para jerarquía visual
  let latex = null;
  try {
    const izquierda = `\\frac{d}{d${ctx.variable}}\\left[${nodoOriginal.toTex({ parenthesis: 'auto' })}\\right]`;
    latex = resultadoDirecto !== null && resultadoDirecto !== undefined
      ? `${izquierda} = ${ctx.sym.parse(String(resultadoDirecto)).toTex({ parenthesis: 'auto' })}`
      : izquierda;
  } catch {
    latex = null;
  }
  ctx.pasos.push({
    texto: `${sangria}${ctx.contador}. ${regla}: ${explicacion}`,
    latex,
  });
}
