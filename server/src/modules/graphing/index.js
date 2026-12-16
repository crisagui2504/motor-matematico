import { mathResult } from '../../core/contract.js';

/**
 * Motor de graficación (Sprint 7).
 *
 * Todos los puntos se calculan sobre Decimal; la ÚNICA conversión a Number
 * nativo ocurre al armar el payload final (num.toPlotNumber), porque Plotly
 * sólo acepta float64. Ningún valor de esta frontera vuelve a entrar a un
 * cálculo.
 *
 * Detección de asíntotas: si |f(x)| supera una cota o la evaluación falla
 * (singularidad), el punto se emite como null — Plotly corta la curva ahí
 * en lugar de dibujar una línea vertical falsa.
 */
export function funcion({ sym, num }, { expresion, variable = 'x', xMin, xMax, puntos = 400, incluirDerivada = false }) {
  if (!expresion) throw errorUsuario('Se requiere la expresión a graficar.');
  if (xMin === undefined || xMax === undefined) throw errorUsuario('Se requiere el rango [xMin, xMax].');
  const n = Number(puntos);
  if (!Number.isInteger(n) || n < 10 || n > 2000) throw errorUsuario('puntos debe ser un entero entre 10 y 2000.');

  const a = num.decimal(xMin);
  const b = num.decimal(xMax);
  if (b.lessThanOrEqualTo(a)) throw errorUsuario('xMax debe ser mayor que xMin.');

  const nodo = sym.parse(expresion);
  const series = [
    { nombre: `f(${variable}) = ${nodo.toString()}`, f: sym.compileFunction(nodo, variable) },
  ];
  let derivadaNodo = null;
  if (incluirDerivada) {
    derivadaNodo = sym.derivative(nodo, variable, 1);
    series.push({ nombre: `f'(${variable}) = ${derivadaNodo.toString()}`, f: sym.compileFunction(derivadaNodo, variable) });
  }

  const paso = b.minus(a).div(n);
  // cota de asíntota relativa al rango visible: si |y| explota, cortar
  const cota = num.decimal('1e8');
  const xs = [];
  const resultado = series.map((s) => ({ nombre: s.nombre, y: [] }));
  let singularidades = 0;

  for (let i = 0; i <= n; i++) {
    const x = a.plus(paso.times(i));
    xs.push(num.toPlotNumber(x)); // frontera de graficación
    for (let k = 0; k < series.length; k++) {
      let y = null;
      try {
        const dec = series[k].f(x);
        y = dec.abs().greaterThan(cota) ? null : num.toPlotNumber(dec); // frontera
        if (y === null) singularidades++;
      } catch {
        singularidades++;
      }
      resultado[k].y.push(y);
    }
  }

  const advertencias = [];
  if (singularidades > 0) {
    advertencias.push(
      `Se detectaron ${singularidades} puntos con singularidad o magnitud extrema; la curva se corta ahí (posibles asíntotas verticales).`
    );
  }

  return mathResult({
    tipo: 'grafica-funcion',
    entrada: `${expresion} en [${xMin}, ${xMax}]`,
    latex: {
      entrada: sym.toTex(nodo),
      resultado: derivadaNodo ? sym.toTex(derivadaNodo) : '',
    },
    pasos: [
      `${n + 1} puntos calculados con Decimal a ${num.precision} dígitos; conversión a float64 sólo en el payload de la gráfica.`,
    ],
    advertencias,
    datos: { x: xs, series: resultado },
    precision: num.precision,
  });
}

function errorUsuario(mensaje) {
  const err = new Error(mensaje);
  err.status = 400;
  return err;
}
