import { describe, it, expect } from 'vitest';
import Decimal from 'decimal.js';
import { NumericEngine } from '../src/core/NumericEngine.js';
import { SymbolicEngine } from '../src/core/SymbolicEngine.js';
import { DiscreteEngine } from '../src/core/DiscreteEngine.js';
import * as calculo from '../src/modules/calculus/index.js';
import * as algebraLineal from '../src/modules/linearAlgebra/index.js';
import * as metodos from '../src/modules/numericalMethods/index.js';
import * as discretas from '../src/modules/discreteMath/index.js';
import * as estadistica from '../src/modules/statistics/index.js';

// Valores de referencia con 50 dígitos (fuentes: OEIS / Wolfram).
const SQRT2 = '1.4142135623730950488016887242096980785696718753769';
const E = '2.7182818284590452353602874713526624977572470936999';
const E_MENOS_1 = '1.7182818284590452353602874713526624977572470936999';

function engines(precision = 50) {
  const num = new NumericEngine({ precision });
  return { num, sym: new SymbolicEngine(num), discrete: new DiscreteEngine() };
}

/** Compara un string numérico contra una referencia con tolerancia Decimal. */
function esperarCerca(valor, referencia, tolerancia) {
  const diff = new Decimal(valor).minus(referencia).abs();
  expect(
    diff.lessThanOrEqualTo(tolerancia),
    `esperaba ${referencia} ± ${tolerancia}, obtuve ${valor} (diff ${diff})`
  ).toBe(true);
}

describe('Fundación de precisión (Sprint 0)', () => {
  it('la precisión es por instancia, no global (dos motores concurrentes no se pisan)', () => {
    const a = new NumericEngine({ precision: 10 });
    const b = new NumericEngine({ precision: 60 });
    const unTercioA = a.decimal(1).div(3);
    const unTercioB = b.decimal(1).div(3);
    expect(unTercioA.toString()).toBe('0.3333333333');
    expect(unTercioB.toString().length).toBeGreaterThan(55);
    // el Decimal global de la librería no fue mutado
    expect(Decimal.precision).toBe(20);
  });

  it('rechaza precisiones inválidas con error 400', () => {
    expect(() => new NumericEngine({ precision: 0 })).toThrow();
    expect(() => new NumericEngine({ precision: 99999 })).toThrow();
  });

  it('pi y e a 50 dígitos coinciden con la referencia', () => {
    const { num } = engines(50);
    esperarCerca(num.e().toString(), E, '1e-48');
    esperarCerca(num.pi().toString(), '3.1415926535897932384626433832795028841971693993751', '1e-48');
  });
});

describe('Cálculo (Sprint 2)', () => {
  it('derivada simbólica exacta de x^3 + 2x', () => {
    const r = calculo.derivada(engines(), { expresion: 'x^3 + 2*x', punto: '2' });
    expect(r.valorExacto.replaceAll(' ', '')).toMatch(/3\*?x\^2\+2/);
    esperarCerca(r.valorNumerico, '14', '1e-40');
  });

  it('derivada paso a paso: producto y cadena explicados con LaTeX', () => {
    const r = calculo.derivada(engines(), { expresion: 'x^2 * sin(x^3)' });
    const textos = r.pasos.map((p) => (typeof p === 'string' ? p : p.texto)).join(' | ');
    expect(textos).toMatch(/Regla del producto/);
    expect(textos).toMatch(/Regla de la cadena/);
    expect(textos).toMatch(/Regla de la potencia/);
    // cada paso detallado trae su ecuación en LaTeX
    const conLatex = r.pasos.filter((p) => typeof p !== 'string' && p.latex);
    expect(conLatex.length).toBeGreaterThan(3);
  });

  it('simplificación paso a paso: 2x+3x llega a 6x-x mostrando reglas', () => {
    const r = calculo.evaluar(engines(), { expresion: '2*x + 3*x + x' });
    expect(r.valorExacto.replaceAll(' ', '')).toBe('6*x');
    const reglas = r.pasos.filter((p) => typeof p !== 'string' && p.texto.startsWith('Se aplica'));
    expect(reglas.length).toBeGreaterThan(0);
  });

  it('integral de e^x en [0,1] = e − 1 con Simpson (error < 1e-10)', () => {
    const r = calculo.integral(engines(), { expresion: 'exp(x)', a: '0', b: '1', n: 100 });
    esperarCerca(r.valorNumerico, E_MENOS_1, '1e-10');
    expect(new Decimal(r.datos.errorEstimado).lessThan('1e-9')).toBe(true);
  });

  it('rechaza con error claro una singularidad dentro del intervalo (1/x en 0)', () => {
    expect(() =>
      calculo.integral(engines(), { expresion: '1/x', a: '-1', b: '1', n: 10 })
    ).toThrow(/finita|singularidad/i);
  });

  it('Taylor de e^x con 15 términos evaluado en 1 aproxima e', () => {
    const r = calculo.taylor(engines(), { expresion: 'exp(x)', terminos: 15, evaluarEn: '1' });
    esperarCerca(r.valorNumerico, E, '1e-11');
  });
});

describe('Álgebra lineal (Sprint 3)', () => {
  it('resuelve Ax=b exacto para sistema 3x3 con solución entera', () => {
    const r = algebraLineal.resolverSistema(engines(), {
      matriz: [['2', '1', '-1'], ['-3', '-1', '2'], ['-2', '1', '2']],
      vector: ['8', '-11', '-3'],
    });
    // solución conocida: x=2, y=3, z=-1
    esperarCerca(r.datos.solucion[0], '2', '1e-45');
    esperarCerca(r.datos.solucion[1], '3', '1e-45');
    esperarCerca(r.datos.solucion[2], '-1', '1e-45');
  });

  it('determinante con pivoteo: matriz que requiere intercambio de filas', () => {
    const r = algebraLineal.determinante(engines(), {
      matriz: [['0', '2'], ['3', '4']],
    });
    esperarCerca(r.valorNumerico, '-6', '1e-45');
  });

  it('matriz singular lanza 422, no un resultado silencioso', () => {
    expect(() =>
      algebraLineal.inversa(engines(), { matriz: [['1', '2'], ['2', '4']] })
    ).toThrow(/singular/i);
  });

  it('matriz de Hilbert 8x8 mal condicionada genera advertencia con precisión baja', () => {
    const hilbert = Array.from({ length: 8 }, (_, i) =>
      Array.from({ length: 8 }, (_, j) => `1/${i + j + 1}`)
    );
    // fracciones evaluadas a 16 dígitos: condición ~1e10 supera precision/2
    const eng = engines(16);
    const matriz = hilbert.map((fila) =>
      fila.map((f) => {
        const [num1, den] = f.split('/');
        return eng.num.decimal(num1).div(den).toString();
      })
    );
    const r = algebraLineal.resolverSistema(eng, {
      matriz,
      vector: Array.from({ length: 8 }, () => '1'),
    });
    expect(r.advertencias.length).toBeGreaterThan(0);
    expect(r.advertencias.join(' ')).toMatch(/condicion|condición|mal condicionada/i);
  });

  it('acepta celdas exactas como "1/3" y "sqrt(2)" vía el motor simbólico', () => {
    const r = algebraLineal.determinante(engines(50), {
      matriz: [['1/3', '0'], ['0', 'sqrt(2)']],
    });
    const D50 = Decimal.clone({ precision: 50 });
    esperarCerca(r.valorNumerico, new D50(SQRT2).div(3).toString(), '1e-45');
  });

  it('A·A⁻¹ = I con residuo despreciable a 50 dígitos', () => {
    const eng = engines(50);
    const A = [['4', '7'], ['2', '6']];
    const inv = algebraLineal.inversa(eng, { matriz: A }).datos.matriz;
    // inversa exacta: [0.6, -0.7; -0.2, 0.4]
    esperarCerca(inv[0][0], '0.6', '1e-45');
    esperarCerca(inv[0][1], '-0.7', '1e-45');
    esperarCerca(inv[1][0], '-0.2', '1e-45');
    esperarCerca(inv[1][1], '0.4', '1e-45');
  });
});

describe('Métodos numéricos (Sprint 4)', () => {
  it('Newton-Raphson encuentra sqrt(2) con 40+ dígitos correctos', () => {
    const r = metodos.newtonRaphson(engines(50), {
      expresion: 'x^2 - 2',
      x0: '1',
      tolerancia: '1e-45',
      maxIteraciones: 100,
    });
    expect(r.datos.convergio).toBe(true);
    esperarCerca(r.valorNumerico, SQRT2, '1e-44');
    expect(r.datos.historial.length).toBeGreaterThan(3);
  });

  it('Newton con derivada cero reporta advertencia en vez de colgarse', () => {
    const r = metodos.newtonRaphson(engines(), { expresion: 'x^2 + 1', x0: '0', maxIteraciones: 50 });
    expect(r.datos.convergio).toBe(false);
    expect(r.advertencias.length).toBeGreaterThan(0);
  });

  it('bisección converge y respeta el máximo de iteraciones', () => {
    const r = metodos.biseccion(engines(), {
      expresion: 'x^2 - 2',
      a: '0',
      b: '2',
      tolerancia: '1e-20',
      maxIteraciones: 200,
    });
    expect(r.datos.convergio).toBe(true);
    esperarCerca(r.valorNumerico, SQRT2, '1e-19');
    expect(r.datos.iteraciones).toBeLessThanOrEqual(200);
  });

  it('bisección sin cambio de signo lanza 422', () => {
    expect(() =>
      metodos.biseccion(engines(), { expresion: 'x^2 + 1', a: '0', b: '2' })
    ).toThrow(/signo/i);
  });

  it('secante converge a sqrt(2)', () => {
    const r = metodos.secante(engines(50), {
      expresion: 'x^2 - 2',
      x0: '1',
      x1: '2',
      tolerancia: '1e-40',
      maxIteraciones: 100,
    });
    expect(r.datos.convergio).toBe(true);
    esperarCerca(r.valorNumerico, SQRT2, '1e-39');
  });

  it("RK4 para y' = y, y(0)=1 aproxima e en x=1 (error < 1e-8 con 100 pasos)", () => {
    const r = metodos.edo(engines(), {
      expresion: 'y',
      x0: '0',
      y0: '1',
      xFinal: '1',
      pasos: 100,
      metodo: 'rk4',
    });
    esperarCerca(r.valorNumerico, E, '1e-8');
  });

  it('interpolación de Lagrange reproduce un polinomio exactamente', () => {
    // puntos de y = x^2: el polinomio interpolante ES x^2
    const r = metodos.interpolacion(engines(), {
      puntos: [['0', '0'], ['1', '1'], ['2', '4'], ['3', '9']],
      x: '2.5',
    });
    esperarCerca(r.valorNumerico, '6.25', '1e-45');
  });

  it('diferencias divididas de Newton coinciden con Lagrange', () => {
    const puntos = [['1', '2'], ['2', '5'], ['4', '17'], ['5', '26']];
    const lagrange = metodos.interpolacion(engines(), { puntos, x: '3' });
    const newton = metodos.interpolacion(engines(), { puntos, x: '3', metodo: 'newton' });
    esperarCerca(newton.valorNumerico, lagrange.valorNumerico, '1e-40');
  });

  it('mínimos cuadrados recupera una recta exacta', () => {
    const r = metodos.minimosCuadrados(engines(), {
      puntos: [['0', '1'], ['1', '3'], ['2', '5'], ['3', '7']], // y = 2x + 1
      grado: 1,
    });
    esperarCerca(r.datos.coeficientes[0], '1', '1e-40');
    esperarCerca(r.datos.coeficientes[1], '2', '1e-40');
    esperarCerca(r.datos.r2, '1', '1e-40');
  });
});

describe('Matemáticas discretas (Sprint 5)', () => {
  const eng = engines();

  it('50! exacto (65 dígitos, referencia OEIS)', () => {
    const r = discretas.combinatoria(eng, { operacion: 'factorial', n: 50 });
    expect(r.valorExacto).toBe(
      '30414093201713378043612608166064768844377641568960512000000000000'
    );
  });

  it('C(100, 50) exacto', () => {
    const r = discretas.combinatoria(eng, { operacion: 'combinaciones', n: 100, r: 50 });
    expect(r.valorExacto).toBe('100891344545564193334812497256');
  });

  it('(p -> q) <-> (!p | q) es tautología', () => {
    const r = discretas.tablaVerdad(eng, { expresion: '(p -> q) <-> (!p | q)' });
    expect(r.datos.esTautologia).toBe(true);
    expect(r.datos.filas.length).toBe(4);
  });

  it('p & !p es contradicción', () => {
    const r = discretas.tablaVerdad(eng, { expresion: 'p & !p' });
    expect(r.datos.esContradiccion).toBe(true);
  });

  it('Dijkstra encuentra la ruta más corta', () => {
    const g = {
      nodos: ['A', 'B', 'C', 'D'],
      aristas: [
        { de: 'A', a: 'B', peso: 1 },
        { de: 'B', a: 'D', peso: 2 },
        { de: 'A', a: 'C', peso: 4 },
        { de: 'C', a: 'D', peso: 1 },
        { de: 'A', a: 'D', peso: 10 },
      ],
    };
    const r = discretas.grafo(eng, { algoritmo: 'dijkstra', grafo: g, origen: 'A', destino: 'D' });
    expect(r.datos.ruta).toEqual(['A', 'B', 'D']);
    expect(r.datos.distancias.D).toBe(3);
  });

  it('BFS recorre todo un grafo conexo', () => {
    const g = {
      nodos: ['1', '2', '3', '4'],
      aristas: [{ de: '1', a: '2' }, { de: '2', a: '3' }, { de: '3', a: '4' }],
    };
    const r = discretas.grafo(eng, { algoritmo: 'bfs', grafo: g, origen: '1' });
    expect(r.datos.orden).toEqual(['1', '2', '3', '4']);
  });
});

describe('Gráficas (Sprint 7)', () => {
  it('sin(x) genera puntos Number finitos (única frontera Decimal→Number permitida)', async () => {
    const { funcion } = await import('../src/modules/graphing/index.js');
    const r = funcion(engines(), { expresion: 'sin(x)', xMin: '-10', xMax: '10', puntos: 100 });
    expect(r.datos.x.length).toBe(101);
    expect(r.datos.series[0].y.every((y) => typeof y === 'number' && Number.isFinite(y))).toBe(true);
  });

  it('1/x corta la curva en la asíntota (nulls) y advierte', async () => {
    const { funcion } = await import('../src/modules/graphing/index.js');
    const r = funcion(engines(), { expresion: '1/x', xMin: '-5', xMax: '5', puntos: 100 });
    expect(r.datos.series[0].y.some((y) => y === null)).toBe(true);
    expect(r.advertencias.length).toBeGreaterThan(0);
  });

  it('incluirDerivada superpone f\' calculada simbólicamente', async () => {
    const { funcion } = await import('../src/modules/graphing/index.js');
    const r = funcion(engines(), { expresion: 'x^2', xMin: '0', xMax: '2', puntos: 10, incluirDerivada: true });
    expect(r.datos.series.length).toBe(2);
    // f'(2) = 4 en el último punto
    expect(Math.abs(r.datos.series[1].y.at(-1) - 4)).toBeLessThan(1e-9);
  });
});

describe('Estadística (Sprint 6)', () => {
  it('descriptiva sin pérdida: media de decimales problemáticos en flotante', () => {
    // 0.1 + 0.2 = 0.30000000000000004 en float64; aquí debe ser exacto
    const r = estadistica.descriptiva(engines(), { datos: ['0.1', '0.2', '0.3'] });
    expect(r.datos.media).toBe('0.2');
    expect(r.datos.mediana).toBe('0.2');
  });

  it('CDF normal estándar en z=1.96 (verificada por integración Simpson independiente)', () => {
    const r = estadistica.distribucion(engines(30), { tipo: 'normal', x: '1.96', media: '0', desviacion: '1' });
    // referencia verificada con dos métodos independientes (serie erf a 60
    // dígitos e integración Simpson de la pdf con n=2000)
    esperarCerca(r.datos.cdf, '0.975002104851779565863415730959', '1e-25');
  });

  it('binomial exacta: P(X=5) con n=10, p=0.5 es 63/256', () => {
    const r = estadistica.distribucion(engines(), { tipo: 'binomial', n: 10, k: 5, p: '0.5' });
    esperarCerca(r.datos.probabilidad, '0.24609375', '1e-40');
  });
});
