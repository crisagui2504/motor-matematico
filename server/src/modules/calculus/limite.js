import { mathResult } from '../../core/contract.js';

/**
 * Límites numéricos con precisión arbitraria.
 *
 * Estrategia: acercamiento geométrico al punto (h = 10^-1, 10^-2, …) por
 * ambos lados, con clasificación de cada lateral:
 *   - finito:   la sucesión se estabiliza (diferencias relativas → 0)
 *   - ±infinito: la magnitud crece sin cota de forma monótona
 *   - no-existe: oscila o no se puede evaluar
 * El límite bilateral existe sólo si ambos laterales existen y coinciden.
 *
 * Gracias a Decimal, el acercamiento llega a h = 10^-(precision/2) sin el
 * colapso que sufre float64 alrededor de h ≈ 1e-8 (cancelación), que es
 * exactamente donde las calculadoras convencionales fallan con sin(x)/x.
 */
export function limite({ sym, num }, { expresion, variable = 'x', punto, direccion = 'ambos' }) {
  if (punto === undefined || punto === null || punto === '') {
    const err = new Error('Se requiere el punto de tendencia (número, "inf" o "-inf").');
    err.status = 400;
    throw err;
  }
  if (!['ambos', 'derecha', 'izquierda'].includes(direccion)) {
    const err = new Error('direccion debe ser "ambos", "derecha" o "izquierda".');
    err.status = 400;
    throw err;
  }

  const nodo = sym.parse(expresion);
  const f = sym.compileFunction(nodo, variable);
  const puntoTexto = String(punto).trim().toLowerCase();
  const esInfinito = puntoTexto === 'inf' || puntoTexto === 'infinito' || puntoTexto === '+inf';
  const esMenosInfinito = puntoTexto === '-inf' || puntoTexto === '-infinito';

  // Profundidad limitada a precision/3: acercarse más al punto amplifica la
  // cancelación catastrófica (p. ej. 1-cos(h) pierde ~2k dígitos en h=10^-k)
  // y los últimos valores serían basura numérica.
  const profundidad = Math.max(6, Math.min(Math.floor(num.precision / 3), 14));
  const tabla = [];
  const advertencias = [];
  let resumen;

  if (esInfinito || esMenosInfinito) {
    const signo = esInfinito ? 1 : -1;
    const lateral = evaluarAcercamiento(num, (k) => num.decimal(10).pow(k).times(signo), f, profundidad, tabla, esInfinito ? 'x→+∞' : 'x→−∞');
    resumen = { tipo: lateral.tipo, valor: lateral.valor, laterales: null };
  } else {
    const x0 = num.decimal(punto);
    const derecha = direccion !== 'izquierda'
      ? evaluarAcercamiento(num, (k) => x0.plus(num.decimal(10).pow(-k)), f, profundidad, tabla, 'derecha')
      : null;
    const izquierda = direccion !== 'derecha'
      ? evaluarAcercamiento(num, (k) => x0.minus(num.decimal(10).pow(-k)), f, profundidad, tabla, 'izquierda')
      : null;

    if (derecha && izquierda) {
      resumen = combinarLaterales(num, izquierda, derecha, advertencias);
    } else {
      const unico = derecha ?? izquierda;
      resumen = { tipo: unico.tipo, valor: unico.valor, laterales: { derecha, izquierda } };
    }
  }

  const pasos = [
    `Acercamiento geométrico con ${profundidad} niveles (hasta distancia 10^-${profundidad} del punto).`,
    descripcionResultado(resumen, expresion, punto, direccion),
  ];

  return mathResult({
    tipo: 'limite',
    entrada: `lim ${variable} → ${punto} de ${expresion}`,
    valorExacto: resumen.tipo === 'finito' ? null : etiquetaTipo(resumen.tipo),
    valorNumerico: resumen.tipo === 'finito' ? num.toStringValue(resumen.valor) : null,
    latex: {
      entrada: `\\lim_{${variable} \\to ${latexPunto(punto)}${sufijo(direccion)}} ${sym.toTex(nodo)}`,
      resultado: resumen.tipo === 'finito'
        ? resumen.valor.toSignificantDigits(Math.min(num.precision, 20)).toString()
        : latexTipo(resumen.tipo),
    },
    pasos,
    advertencias,
    datos: {
      existe: resumen.tipo === 'finito' || resumen.tipo === 'infinito' || resumen.tipo === '-infinito',
      clasificacion: resumen.tipo,
      laterales: resumen.laterales
        ? {
            derecha: describirLateral(num, resumen.laterales.derecha),
            izquierda: describirLateral(num, resumen.laterales.izquierda),
          }
        : null,
      historial: tabla,
    },
    precision: num.precision,
  });
}

/**
 * Evalúa f sobre la sucesión de acercamiento y clasifica el comportamiento.
 * @returns {{ tipo: 'finito'|'infinito'|'-infinito'|'no-existe', valor: Decimal|null }}
 */
function evaluarAcercamiento(num, generadorX, f, profundidad, tabla, etiqueta) {
  const valores = [];
  let errores = 0;

  for (let k = 1; k <= profundidad; k++) {
    const x = generadorX(k);
    let y = null;
    try {
      y = f(x);
      valores.push(y);
    } catch {
      errores++;
    }
    if (tabla.length < 60) {
      tabla.push({
        lado: etiqueta,
        x: x.toSignificantDigits(8).toString(),
        fx: y ? y.toSignificantDigits(12).toString() : 'indefinido',
      });
    }
  }

  if (valores.length < 3) return { tipo: 'no-existe', valor: null };

  // ¿divergencia? magnitud creciendo de forma sostenida (cada nivel al menos
  // duplica) y ya lejos de cualquier valor de estabilización razonable.
  const ultimos = valores.slice(-4);
  const crece = ultimos.every((v, i) => i === 0 || v.abs().greaterThan(ultimos[i - 1].abs().times(2)));
  if (crece && ultimos.at(-1).abs().greaterThan('1e4')) {
    const positivos = ultimos.every((v) => v.isPositive());
    const negativos = ultimos.every((v) => v.isNegative());
    if (positivos) return { tipo: 'infinito', valor: null };
    if (negativos) return { tipo: '-infinito', valor: null };
    return { tipo: 'no-existe', valor: null }; // oscila en signo mientras crece
  }

  // ¿estabilización? comparar las últimas dos aproximaciones. La tolerancia
  // es laxa (precision/4) porque límites con convergencia O(1/x) — como
  // (1+1/x)^x — se acercan lento; el VALOR reportado es el más profundo.
  const a = valores.at(-2);
  const b = valores.at(-1);
  const escala = b.abs().plus(1);
  const tol = num.decimal(10).pow(-Math.max(5, Math.floor(num.precision / 4)));
  if (b.minus(a).abs().div(escala).lessThan(tol)) {
    return { tipo: 'finito', valor: b };
  }
  return { tipo: 'no-existe', valor: null };
}

function combinarLaterales(num, izquierda, derecha, advertencias) {
  const laterales = { izquierda, derecha };
  if (izquierda.tipo === 'finito' && derecha.tipo === 'finito') {
    const escala = derecha.valor.abs().plus(1);
    const tol = num.decimal(10).pow(-Math.max(5, Math.floor(num.precision / 4)));
    if (izquierda.valor.minus(derecha.valor).abs().div(escala).lessThan(tol)) {
      return { tipo: 'finito', valor: derecha.valor, laterales };
    }
    advertencias.push(
      `Los límites laterales existen pero difieren (izquierda: ${izquierda.valor.toSignificantDigits(10)}, derecha: ${derecha.valor.toSignificantDigits(10)}): el límite bilateral NO existe.`
    );
    return { tipo: 'no-existe', valor: null, laterales };
  }
  if (izquierda.tipo === derecha.tipo && izquierda.tipo !== 'no-existe') {
    return { tipo: izquierda.tipo, valor: null, laterales };
  }
  advertencias.push(
    `Comportamiento distinto por cada lado (izquierda: ${etiquetaTipo(izquierda.tipo)}, derecha: ${etiquetaTipo(derecha.tipo)}): el límite bilateral NO existe.`
  );
  return { tipo: 'no-existe', valor: null, laterales };
}

function describirLateral(num, lateral) {
  if (!lateral) return null;
  return {
    clasificacion: lateral.tipo,
    valor: lateral.valor ? num.toStringValue(lateral.valor) : null,
  };
}

function etiquetaTipo(tipo) {
  return { finito: 'finito', infinito: '+∞ (diverge)', '-infinito': '−∞ (diverge)', 'no-existe': 'no existe' }[tipo];
}

function latexTipo(tipo) {
  return { infinito: '+\\infty', '-infinito': '-\\infty', 'no-existe': '\\nexists' }[tipo] ?? '';
}

function latexPunto(punto) {
  const p = String(punto).trim().toLowerCase();
  if (p === 'inf' || p === '+inf' || p === 'infinito') return '\\infty';
  if (p === '-inf' || p === '-infinito') return '-\\infty';
  return String(punto);
}

function sufijo(direccion) {
  return direccion === 'derecha' ? '^{+}' : direccion === 'izquierda' ? '^{-}' : '';
}

function descripcionResultado(resumen, expresion, punto, direccion) {
  const dir = direccion === 'ambos' ? '' : ` por la ${direccion}`;
  if (resumen.tipo === 'finito') {
    return `El límite${dir} existe y se estabiliza en ${resumen.valor.toSignificantDigits(15)}.`;
  }
  return `El límite${dir} ${etiquetaTipo(resumen.tipo) === 'no existe' ? 'no existe' : 'diverge a ' + etiquetaTipo(resumen.tipo)}.`;
}
