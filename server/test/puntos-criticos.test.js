import { describe, it, expect } from 'vitest';
import Decimal from 'decimal.js';
import { NumericEngine } from '../src/core/NumericEngine.js';
import { SymbolicEngine } from '../src/core/SymbolicEngine.js';
import { DiscreteEngine } from '../src/core/DiscreteEngine.js';
import * as calculo from '../src/modules/calculus/index.js';
import { limite } from '../src/modules/calculus/limite.js';
import * as algebraLineal from '../src/modules/linearAlgebra/index.js';
import * as metodos from '../src/modules/numericalMethods/index.js';
import * as discretas from '../src/modules/discreteMath/index.js';

/**
 * Suite de tortura curricular (ISC): los casos exactos donde las
 * calculadoras convencionales y float64 fallan durante la carrera.
 * Si algo de aquí se rompe, el sistema NO está listo para usarse en clase.
 */

function engines(precision = 34) {
  const num = new NumericEngine({ precision });
  return { num, sym: new SymbolicEngine(num), discrete: new DiscreteEngine() };
}

function esperarCerca(valor, referencia, tolerancia) {
  const D = Decimal.clone({ precision: 60 });
  const diff = new D(valor).minus(referencia).abs();
  expect(
    diff.lessThanOrEqualTo(tolerancia),
    `esperaba ${referencia} ± ${tolerancia}, obtuve ${valor} (diff ${diff})`
  ).toBe(true);
}

describe('Cálculo diferencial: límites (donde float64 colapsa por cancelación)', () => {
  it('lim x→0 de sin(x)/x = 1 — float64 falla cerca de h=1e-8, Decimal no', () => {
    const r = limite(engines(), { expresion: 'sin(x)/x', punto: '0' });
    expect(r.datos.clasificacion).toBe('finito');
    esperarCerca(r.valorNumerico, '1', '1e-10');
  });

  it('lim x→0 de (1 - cos(x))/x^2 = 1/2 — cancelación catastrófica clásica', () => {
    const r = limite(engines(50), { expresion: '(1 - cos(x))/x^2', punto: '0' });
    expect(r.datos.clasificacion).toBe('finito');
    esperarCerca(r.valorNumerico, '0.5', '1e-8');
  });

  it('lim x→0 de 1/x NO existe: laterales +∞ y −∞ reportados explícitamente', () => {
    const r = limite(engines(), { expresion: '1/x', punto: '0' });
    expect(r.datos.existe).toBe(false);
    expect(r.datos.laterales.derecha.clasificacion).toBe('infinito');
    expect(r.datos.laterales.izquierda.clasificacion).toBe('-infinito');
    expect(r.advertencias.length).toBeGreaterThan(0);
  });

  it('lim x→0 de 1/x^2 = +∞ (ambos laterales divergen igual)', () => {
    const r = limite(engines(), { expresion: '1/x^2', punto: '0' });
    expect(r.datos.clasificacion).toBe('infinito');
  });

  it('lim x→0 de abs(x)/x NO existe (laterales -1 y 1 finitos pero distintos)', () => {
    const r = limite(engines(), { expresion: 'abs(x)/x', punto: '0' });
    expect(r.datos.existe).toBe(false);
    esperarCerca(r.datos.laterales.derecha.valor, '1', '1e-20');
    esperarCerca(r.datos.laterales.izquierda.valor, '-1', '1e-20');
  });

  it('lim x→∞ de (1 + 1/x)^x = e (definición del número e)', () => {
    const r = limite(engines(), { expresion: '(1 + 1/x)^x', punto: 'inf' });
    expect(r.datos.clasificacion).toBe('finito');
    esperarCerca(r.valorNumerico, '2.718281828459045235360287471352662', '1e-8');
  });

  it('límite lateral por la derecha de sqrt(x)/x en 0 diverge, sin crashear con el lado indefinido', () => {
    const r = limite(engines(), { expresion: 'sqrt(x)/x', punto: '0', direccion: 'derecha' });
    expect(r.datos.clasificacion).toBe('infinito');
  });
});

describe('Cálculo integral: singularidades dentro del intervalo', () => {
  it('integral de tan(x) en [1, 2] (cruza π/2): advertencia de error alto, jamás un número silencioso', () => {
    const r = calculo.integral(engines(), { expresion: 'tan(x)', a: '1', b: '2', n: 200 });
    expect(r.advertencias.length).toBeGreaterThan(0);
  });

  it('integral de 1/sqrt(x) en [0,1]: singularidad en el borde produce error claro, no NaN', () => {
    expect(() =>
      calculo.integral(engines(), { expresion: '1/sqrt(x)', a: '0', b: '1', n: 100 })
    ).toThrow(/finita|singularidad|división/i);
  });
});

describe('Dominio real: errores claros donde una calculadora devuelve NaN', () => {
  it('sqrt(-4) explica que el resultado es complejo (422), no "NaN"', () => {
    expect(() => calculo.evaluar(engines(), { expresion: 'sqrt(-4)' })).toThrow(/complejo/i);
  });

  it('log(0) reporta no-finito con mensaje claro', () => {
    expect(() => calculo.evaluar(engines(), { expresion: 'log(0)' })).toThrow(/finita|finito|singularidad/i);
  });

  it('división 1/0 en evaluación directa reporta singularidad', () => {
    expect(() => calculo.evaluar(engines(), { expresion: '1/0' })).toThrow(/finita|finito|singularidad/i);
  });
});

describe('Métodos numéricos: raíces múltiples y casos patológicos', () => {
  it('Newton en (x-1)^3: converge Y diagnostica la multiplicidad ≈ 3', () => {
    const r = metodos.newtonRaphson(engines(), {
      expresion: '(x-1)^3',
      x0: '2',
      tolerancia: '1e-12',
      maxIteraciones: 200,
    });
    expect(r.datos.convergio).toBe(true);
    esperarCerca(r.valorNumerico, '1', '1e-10');
    // debe avisar convergencia lineal / raíz múltiple
    expect(r.advertencias.join(' ')).toMatch(/multiplicidad|lineal/i);
  });

  it('Newton en x^2 - 2 (raíz simple): NO genera falsa alarma de multiplicidad', () => {
    const r = metodos.newtonRaphson(engines(50), {
      expresion: 'x^2 - 2',
      x0: '1',
      tolerancia: '1e-45',
    });
    expect(r.datos.convergio).toBe(true);
    expect(r.advertencias.length).toBe(0);
  });

  it('punto fijo divergente (g(x) = 2x) se detiene con advertencia, no ciclo infinito', () => {
    const r = metodos.puntoFijo(engines(), { expresion: '2*x + 1', x0: '1', maxIteraciones: 500 });
    expect(r.datos.convergio).toBe(false);
    expect(r.advertencias.length).toBeGreaterThan(0);
  });
});

describe('Álgebra lineal: eigenvalores (método de la potencia)', () => {
  it('eigenvalor dominante de [[4,1],[2,3]] es 5 (exacto: λ = 5 y 2)', () => {
    const r = algebraLineal.eigenvalores(engines(), { matriz: [['4', '1'], ['2', '3']] });
    expect(r.datos.convergio).toBe(true);
    esperarCerca(r.valorNumerico, '5', '1e-20');
  });

  it('potencia inversa encuentra el eigenvalor de menor magnitud (2)', () => {
    const r = algebraLineal.eigenvalores(engines(), {
      matriz: [['4', '1'], ['2', '3']],
      metodo: 'potencia-inversa',
    });
    expect(r.datos.convergio).toBe(true);
    esperarCerca(r.valorNumerico, '2', '1e-20');
  });

  it('matriz de rotación (eigenvalores complejos): advierte en vez de inventar un real', () => {
    const r = algebraLineal.eigenvalores(engines(), {
      matriz: [['0', '-1'], ['1', '0']],
      maxIteraciones: 100,
    });
    expect(r.datos.convergio).toBe(false);
    expect(r.advertencias.join(' ')).toMatch(/complejos|magnitud/i);
  });

  it('matriz singular con potencia inversa: λ = 0 exacto', () => {
    const r = algebraLineal.eigenvalores(engines(), {
      matriz: [['1', '2'], ['2', '4']],
      metodo: 'potencia-inversa',
    });
    expect(r.valorNumerico).toBe('0');
  });
});

describe('Sistemas numéricos: enteros grandes donde float64 corrompe (arquitectura)', () => {
  const eng = engines();

  it('2^64 decimal → hexadecimal exacto (float64 lo corrompería: 2^64 > 2^53)', () => {
    const r = discretas.bases(eng, { numero: '18446744073709551616', deBase: 10, aBase: 16 });
    expect(r.valorExacto).toBe('10000000000000000');
  });

  it('FF16 → 255 decimal y 11111111 binario', () => {
    expect(discretas.bases(eng, { numero: 'FF', deBase: 16, aBase: 10 }).valorExacto).toBe('255');
    expect(discretas.bases(eng, { numero: 'FF', deBase: 16, aBase: 2 }).valorExacto).toBe('11111111');
  });

  it('dígito inválido para la base produce error claro', () => {
    expect(() => discretas.bases(eng, { numero: '129', deBase: 2, aBase: 10 })).toThrow(/dígito/i);
  });

  it('máscara de red típica: 11111111111111111111111100000000 (bin) = FFFFFF00 (hex)', () => {
    const r = discretas.bases(eng, { numero: '11111111111111111111111100000000', deBase: 2, aBase: 16 });
    expect(r.valorExacto).toBe('FFFFFF00');
  });
});

describe('Teoría de números: criptografía (RSA de juguete sin perder un dígito)', () => {
  const eng = engines();

  it('mcd(48, 18) = 6 con pasos de Euclides', () => {
    const r = discretas.teoriaNumeros(eng, { operacion: 'mcd', a: '48', b: '18' });
    expect(r.valorExacto).toBe('6');
    expect(r.pasos.length).toBeGreaterThan(1);
  });

  it('inverso de 3 mod 7 = 5 (3·5 = 15 ≡ 1)', () => {
    const r = discretas.teoriaNumeros(eng, { operacion: 'inverso-modular', a: '3', modulo: '7' });
    expect(r.valorExacto).toBe('5');
  });

  it('inverso de 4 mod 8 NO existe (no coprimos): error explicativo', () => {
    expect(() =>
      discretas.teoriaNumeros(eng, { operacion: 'inverso-modular', a: '4', modulo: '8' })
    ).toThrow(/coprimos|mcd/i);
  });

  it('potencia modular estilo RSA: 7^560 mod 561 = 1 (561 es pseudoprimo de Carmichael)', () => {
    const r = discretas.teoriaNumeros(eng, {
      operacion: 'potencia-modular',
      a: '7',
      exponente: '560',
      modulo: '561',
    });
    expect(r.valorExacto).toBe('1');
  });

  it('potencia modular con números de 30+ dígitos, exacta', () => {
    const r = discretas.teoriaNumeros(eng, {
      operacion: 'potencia-modular',
      a: '123456789012345678901234567890',
      exponente: '98765432109876543210',
      modulo: '1000000007',
    });
    // verificación independiente con BigInt directo
    let esperado = 1n;
    let b = 123456789012345678901234567890n % 1000000007n;
    let e = 98765432109876543210n;
    while (e > 0n) {
      if (e & 1n) esperado = (esperado * b) % 1000000007n;
      b = (b * b) % 1000000007n;
      e >>= 1n;
    }
    expect(r.valorExacto).toBe(esperado.toString());
  });
});
