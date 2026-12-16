/**
 * Conversor LaTeX → sintaxis mathjs.
 *
 * MathLive produce LaTeX (\frac{1}{x}, \sqrt{x}, \sin\left(x\right)…); el
 * backend habla mathjs (1/x, sqrt(x), sin(x)). Este conversor cubre el
 * subconjunto curricular: fracciones, raíces (incluida n-ésima), potencias,
 * trigonométricas e inversas, hiperbólicas, logaritmos con base, valor
 * absoluto, π, e, ∞ y multiplicación implícita (2x → 2*x).
 *
 * Ante un símbolo no soportado lanza un Error con mensaje claro en español.
 */

const FUNCIONES: Record<string, string> = {
  sin: 'sin', cos: 'cos', tan: 'tan', sec: 'sec', csc: 'csc', cot: 'cot',
  arcsin: 'asin', arccos: 'acos', arctan: 'atan',
  asin: 'asin', acos: 'acos', atan: 'atan',
  sinh: 'sinh', cosh: 'cosh', tanh: 'tanh',
  exp: 'exp', ln: 'log', abs: 'abs',
};

type Token =
  | { tipo: 'comando'; valor: string }
  | { tipo: 'numero'; valor: string }
  | { tipo: 'letra'; valor: string }
  | { tipo: 'simbolo'; valor: string };

export function latexAMathjs(latex: string): string {
  const tokens = tokenizar(latex);
  const parser = new Parser(tokens);
  const resultado = parser.secuencia(() => parser.fin());
  if (!parser.fin()) throw new Error('Expresión incompleta o con símbolos sobrantes.');
  if (resultado.trim() === '') throw new Error('La expresión está vacía.');
  return resultado;
}

// ---------- tokenizador ----------

function tokenizar(latex: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  const s = latex;
  while (i < s.length) {
    const c = s[i];
    if (c === ' ' || c === '\n' || c === '\t' || c === '~') { i++; continue; }
    if (c === '\\') {
      // comando: \nombre o \<un símbolo> (p. ej. \, \! \{)
      let j = i + 1;
      while (j < s.length && /[a-zA-Z]/.test(s[j])) j++;
      if (j === i + 1) {
        const simbolo = s[i + 1];
        // espaciados invisibles de LaTeX: ignorar
        if (simbolo === ',' || simbolo === '!' || simbolo === ';' || simbolo === ' ') { i += 2; continue; }
        tokens.push({ tipo: 'comando', valor: simbolo });
        i += 2;
        continue;
      }
      tokens.push({ tipo: 'comando', valor: s.slice(i + 1, j) });
      i = j;
      continue;
    }
    if (/[0-9]/.test(c)) {
      let j = i;
      while (j < s.length && /[0-9.]/.test(s[j])) j++;
      tokens.push({ tipo: 'numero', valor: s.slice(i, j) });
      i = j;
      continue;
    }
    if (/[a-zA-Z]/.test(c)) {
      tokens.push({ tipo: 'letra', valor: c });
      i++;
      continue;
    }
    if ('+-*/^_{}()[]|=<>,.'.includes(c)) {
      tokens.push({ tipo: 'simbolo', valor: c });
      i++;
      continue;
    }
    if (c === '·' || c === '×') { tokens.push({ tipo: 'simbolo', valor: '*' }); i++; continue; }
    if (c === '−') { tokens.push({ tipo: 'simbolo', valor: '-' }); i++; continue; }
    if (c === 'π') { tokens.push({ tipo: 'comando', valor: 'pi' }); i++; continue; }
    if (c === '∞') { tokens.push({ tipo: 'comando', valor: 'infty' }); i++; continue; }
    throw new Error(`Símbolo no reconocido: "${c}"`);
  }
  return tokens;
}

// ---------- parser ----------

class Parser {
  private pos = 0;
  constructor(private tokens: Token[]) {}

  fin(): boolean {
    return this.pos >= this.tokens.length;
  }

  private ver(): Token | undefined {
    return this.tokens[this.pos];
  }

  private comer(): Token {
    return this.tokens[this.pos++];
  }

  private esperar(tipo: Token['tipo'], valor: string): void {
    const t = this.ver();
    if (!t || t.tipo !== tipo || t.valor !== valor) {
      throw new Error(`Se esperaba "${valor}" en la expresión.`);
    }
    this.pos++;
  }

  /**
   * Lee términos hasta que `alto()` sea verdadero, insertando multiplicación
   * implícita entre factores adyacentes (2x, x sin(x), )(…).
   */
  secuencia(alto: () => boolean): string {
    let salida = '';
    let anteriorEsOperando = false;
    while (!this.fin() && !alto()) {
      const t = this.ver()!;

      // operadores explícitos
      if (t.tipo === 'simbolo' && '+-*/='.includes(t.valor)) {
        this.comer();
        salida += ` ${t.valor} `;
        anteriorEsOperando = false;
        continue;
      }
      if (t.tipo === 'simbolo' && t.valor === ',') {
        this.comer();
        salida += ', ';
        anteriorEsOperando = false;
        continue;
      }
      if (t.tipo === 'comando' && (t.valor === 'cdot' || t.valor === 'times')) {
        this.comer();
        salida += ' * ';
        anteriorEsOperando = false;
        continue;
      }
      if (t.tipo === 'comando' && t.valor === 'div') {
        this.comer();
        salida += ' / ';
        anteriorEsOperando = false;
        continue;
      }

      // exponente pegado al operando anterior
      if (t.tipo === 'simbolo' && t.valor === '^') {
        this.comer();
        salida += `^(${this.grupoOAtomo()})`;
        anteriorEsOperando = true;
        continue;
      }
      // subíndice suelto (no en \log): no soportado salvo dígitos decorativos
      if (t.tipo === 'simbolo' && t.valor === '_') {
        throw new Error('Subíndices sólo se admiten en logaritmos (\\log_base).');
      }

      const factor = this.factor();
      salida += (anteriorEsOperando ? ' * ' : '') + factor;
      anteriorEsOperando = true;
    }
    return salida;
  }

  /** Un factor completo (con sus exponentes ya pegados lo maneja secuencia). */
  private factor(): string {
    const t = this.ver();
    if (!t) throw new Error('Expresión incompleta.');

    if (t.tipo === 'numero') {
      this.comer();
      return t.valor;
    }

    if (t.tipo === 'letra') {
      this.comer();
      return t.valor;
    }

    if (t.tipo === 'simbolo') {
      if (t.valor === '(') {
        this.comer();
        const dentro = this.secuencia(() => this.esSimbolo(')'));
        this.esperar('simbolo', ')');
        return `(${dentro})`;
      }
      if (t.valor === '{') {
        this.comer();
        const dentro = this.secuencia(() => this.esSimbolo('}'));
        this.esperar('simbolo', '}');
        return `(${dentro})`;
      }
      if (t.valor === '|') {
        this.comer();
        const dentro = this.secuencia(() => this.esSimbolo('|'));
        this.esperar('simbolo', '|');
        return `abs(${dentro})`;
      }
      throw new Error(`No se esperaba "${t.valor}" aquí.`);
    }

    // comandos
    const cmd = t.valor;
    switch (cmd) {
      case 'frac': {
        this.comer();
        const numerador = this.grupo();
        const denominador = this.grupo();
        return `((${numerador}) / (${denominador}))`;
      }
      case 'sqrt': {
        this.comer();
        if (this.esSimbolo('[')) {
          this.comer();
          const indice = this.secuencia(() => this.esSimbolo(']'));
          this.esperar('simbolo', ']');
          const radicando = this.grupo();
          return `nthRoot(${radicando}, ${indice})`;
        }
        return `sqrt(${this.grupo()})`;
      }
      case 'pi': this.comer(); return 'pi';
      case 'infty': this.comer(); return 'Infinity';
      case 'left': {
        this.comer();
        const delim = this.comer(); // ( [ | .
        if (delim.valor === '|') {
          const dentro = this.secuencia(() => this.esComando('right'));
          this.esperar('comando', 'right');
          this.comer(); // el delimitador de cierre
          return `abs(${dentro})`;
        }
        const cierre = delim.valor === '[' ? ']' : ')';
        const dentro = this.secuencia(() => this.esComando('right'));
        this.esperar('comando', 'right');
        const d2 = this.comer();
        if (d2.valor !== cierre && d2.valor !== '.') {
          // delimitadores mixtos: aceptar de todos modos
        }
        return `(${dentro})`;
      }
      case 'log': {
        this.comer();
        let base: string | null = null;
        if (this.esSimbolo('_')) {
          this.comer();
          base = this.grupoOAtomo();
        }
        const arg = this.argumentoFuncion();
        if (base === null || base === '10') return `log10(${arg})`;
        if (base === '2') return `log2(${arg})`;
        return `log(${arg}, ${base})`;
      }
      case 'operatorname': {
        this.comer();
        const nombre = this.grupo().replace(/[( )]/g, '');
        const fn = FUNCIONES[nombre];
        if (!fn) throw new Error(`Función no soportada: ${nombre}`);
        return `${fn}(${this.argumentoFuncion()})`;
      }
      case 'mathrm': {
        this.comer();
        return this.grupo();
      }
      default: {
        const fn = FUNCIONES[cmd];
        if (fn) {
          this.comer();
          // \sin^{2}(x) → sin(x)^(2)
          let exponente: string | null = null;
          if (this.esSimbolo('^')) {
            this.comer();
            exponente = this.grupoOAtomo();
          }
          const arg = this.argumentoFuncion();
          const llamada = `${fn}(${arg})`;
          return exponente !== null ? `${llamada}^(${exponente})` : llamada;
        }
        throw new Error(`Comando LaTeX no soportado: \\${cmd}`);
      }
    }
  }

  /** Grupo obligatorio entre llaves { … }. */
  private grupo(): string {
    if (!this.esSimbolo('{')) throw new Error('Se esperaba "{" en la expresión.');
    this.comer();
    const dentro = this.secuencia(() => this.esSimbolo('}'));
    this.esperar('simbolo', '}');
    return dentro;
  }

  /** Grupo { … } o un solo átomo (para exponentes: x^2, x^{10}). */
  private grupoOAtomo(): string {
    if (this.esSimbolo('{')) return this.grupo();
    const t = this.ver();
    if (t && t.tipo === 'simbolo' && t.valor === '-') {
      this.comer();
      return '-' + this.grupoOAtomo();
    }
    return this.factor();
  }

  /**
   * Argumento de una función: \sin(x), \sin\left(x\right), \sin x,
   * \sin 2x (toma el siguiente factor con sus dígitos/variables pegados).
   */
  private argumentoFuncion(): string {
    if (this.esComando('left') || this.esSimbolo('(') || this.esSimbolo('{')) {
      const f = this.factor();
      // factor() ya devuelve "(...)": quitar los paréntesis dobles
      return f.startsWith('(') && f.endsWith(')') ? f.slice(1, -1) : f;
    }
    // sin paréntesis: tomar factores adyacentes (número y/o variable)
    let arg = '';
    let anterior = false;
    while (!this.fin()) {
      const t = this.ver()!;
      const esAtomo =
        t.tipo === 'numero' ||
        t.tipo === 'letra' ||
        (t.tipo === 'comando' && (t.valor === 'pi' || t.valor in FUNCIONES || t.valor === 'frac' || t.valor === 'sqrt'));
      if (!esAtomo) break;
      const f = this.factor();
      arg += (anterior ? ' * ' : '') + f;
      anterior = true;
      // exponente pegado dentro del argumento: \sin x^2
      if (this.esSimbolo('^')) {
        this.comer();
        arg += `^(${this.grupoOAtomo()})`;
      }
    }
    if (arg === '') throw new Error('Falta el argumento de la función.');
    return arg;
  }

  private esSimbolo(valor: string): boolean {
    const t = this.ver();
    return !!t && t.tipo === 'simbolo' && t.valor === valor;
  }

  private esComando(valor: string): boolean {
    const t = this.ver();
    return !!t && t.tipo === 'comando' && t.valor === valor;
  }
}
