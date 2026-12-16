import { Component, computed, input } from '@angular/core';
import { Paso, ResultadoMatematico } from '../core/modelos';
import { TexDirective } from './tex.directive';

/**
 * Panel único de resultados: entiende el contrato JSON del backend y sabe
 * renderizar valor exacto/numérico (KaTeX), pasos, advertencias y las
 * estructuras comunes en `datos` (historial de iteraciones, matrices,
 * vectores solución, tablas de verdad).
 */
@Component({
  selector: 'app-resultado-panel',
  imports: [TexDirective],
  template: `
    @if (resultado(); as r) {
      <section class="panel">
        @if (r.advertencias.length > 0) {
          <div class="advertencias">
            @for (a of r.advertencias; track a) {
              <p>⚠️ {{ a }}</p>
            }
          </div>
        }

        @if (r.latex) {
          <div class="latex-bloque">
            <div class="tex" [appTex]="r.latex.entrada"></div>
            @if (r.latex.resultado) {
              <div class="flecha">=</div>
              <div class="tex" [appTex]="r.latex.resultado"></div>
            }
          </div>
        }

        @if (r.valorExacto && !r.latex) {
          <p class="valor"><span class="etiqueta">Exacto:</span> <code>{{ r.valorExacto }}</code></p>
        }
        @if (r.valorNumerico) {
          <p class="valor">
            <span class="etiqueta">Valor numérico ({{ r.precision }} dígitos):</span>
            <code class="numero">{{ r.valorNumerico }}</code>
          </p>
        }

        @if (solucion(); as sol) {
          <div class="vector">
            @for (v of sol; track $index) {
              <p>x<sub>{{ $index + 1 }}</sub> = <code>{{ v }}</code></p>
            }
          </div>
        }

        @if (matriz(); as m) {
          <table class="matriz">
            <tbody>
              @for (fila of m; track $index) {
                <tr>
                  @for (celda of fila; track $index) {
                    <td><code>{{ celda }}</code></td>
                  }
                </tr>
              }
            </tbody>
          </table>
        }

        @if (historial(); as hist) {
          <details open>
            <summary>Historial de iteraciones ({{ hist.filas.length }})</summary>
            <div class="tabla-scroll">
              <table>
                <thead>
                  <tr>
                    @for (col of hist.columnas; track col) {
                      <th>{{ col }}</th>
                    }
                  </tr>
                </thead>
                <tbody>
                  @for (fila of hist.filas; track $index) {
                    <tr>
                      @for (col of hist.columnas; track col) {
                        <td><code>{{ recortar(fila[col]) }}</code></td>
                      }
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          </details>
        }

        @if (tablaVerdad(); as tv) {
          <table class="tabla-verdad">
            <thead>
              <tr>
                @for (v of tv.variables; track v) {
                  <th>{{ v }}</th>
                }
                <th class="resultado-col">Resultado</th>
              </tr>
            </thead>
            <tbody>
              @for (fila of tv.filas; track $index) {
                <tr>
                  @for (valor of fila.valores; track $index) {
                    <td>{{ valor ? 'V' : 'F' }}</td>
                  }
                  <td class="resultado-col" [class.verdadero]="fila.resultado === 1">
                    {{ fila.resultado ? 'V' : 'F' }}
                  </td>
                </tr>
              }
            </tbody>
          </table>
        }

        @if (r.pasos.length > 0) {
          <details [open]="tienePasosDetallados()">
            <summary>Resolución paso a paso ({{ r.pasos.length }})</summary>
            <div class="pasos">
              @for (p of r.pasos; track $index) {
                <div class="paso" [style.margin-left.rem]="sangria(p)">
                  <p>{{ textoPaso(p) }}</p>
                  @if (latexPaso(p); as lx) {
                    <div class="paso-tex" [appTex]="lx"></div>
                  }
                </div>
              }
            </div>
          </details>
        }
      </section>
    }
    @if (error(); as e) {
      <section class="panel error"><p>❌ {{ e }}</p></section>
    }
  `,
  styles: `
    .panel {
      background: var(--superficie);
      border: 1px solid var(--borde);
      border-radius: 12px;
      padding: 1.25rem;
      margin-top: 1rem;
      display: grid;
      gap: 0.75rem;
    }
    .panel.error { border-color: #b3404a; color: #ff8a93; }
    .advertencias {
      background: #3d3117;
      border: 1px solid #8a6d1a;
      border-radius: 8px;
      padding: 0.5rem 0.75rem;
      color: #ffd97a;
    }
    .advertencias p { margin: 0.25rem 0; }
    .latex-bloque { display: flex; align-items: center; gap: 1rem; flex-wrap: wrap; overflow-x: auto; }
    .flecha { font-size: 1.4rem; color: var(--acento); }
    .etiqueta { color: var(--texto-suave); margin-right: 0.5rem; }
    .valor code { word-break: break-all; }
    code.numero { color: var(--acento); font-size: 1.05rem; }
    table { border-collapse: collapse; width: 100%; }
    th, td { border: 1px solid var(--borde); padding: 0.35rem 0.6rem; text-align: left; }
    th { background: var(--fondo); color: var(--texto-suave); font-weight: 600; }
    .tabla-scroll { overflow-x: auto; max-height: 340px; overflow-y: auto; }
    .matriz { width: auto; }
    .matriz td { text-align: right; }
    .tabla-verdad { width: auto; }
    .tabla-verdad td { text-align: center; }
    .tabla-verdad .resultado-col { background: var(--fondo); font-weight: 700; }
    .tabla-verdad td.verdadero { color: #7ee787; }
    details summary { cursor: pointer; color: var(--texto-suave); }
    .pasos { display: grid; gap: 0.35rem; margin-top: 0.6rem; }
    .paso { border-left: 2px solid var(--borde); padding: 0.3rem 0 0.3rem 0.8rem; }
    .paso p { margin: 0; }
    .paso-tex { overflow-x: auto; padding: 0.35rem 0 0.1rem; }
    .paso-tex .katex { font-size: 1.05rem; }
    .vector p { margin: 0.2rem 0; }
  `,
})
export class ResultadoPanel {
  readonly resultado = input<ResultadoMatematico | null>(null);
  readonly error = input<string | null>(null);

  readonly historial = computed(() => {
    const hist = this.resultado()?.datos?.['historial'] as Record<string, string | number>[] | undefined;
    if (!Array.isArray(hist) || hist.length === 0) return null;
    return { columnas: Object.keys(hist[0]), filas: hist };
  });

  readonly matriz = computed(() => {
    const m = this.resultado()?.datos?.['matriz'];
    return Array.isArray(m) ? (m as string[][]) : null;
  });

  readonly solucion = computed(() => {
    const s = this.resultado()?.datos?.['solucion'];
    return Array.isArray(s) ? (s as string[]) : null;
  });

  readonly tablaVerdad = computed(() => {
    const d = this.resultado()?.datos;
    if (!d || !Array.isArray(d['variables']) || !Array.isArray(d['filas'])) return null;
    return d as unknown as { variables: string[]; filas: { valores: number[]; resultado: number }[] };
  });

  /** Los Decimal largos se recortan visualmente en tablas (el valor completo vive en el resultado). */
  recortar(valor: string | number | undefined): string {
    const s = String(valor ?? '');
    return s.length > 24 ? s.slice(0, 21) + '…' : s;
  }

  textoPaso(p: Paso): string {
    return typeof p === 'string' ? p : p.texto.trimStart();
  }

  latexPaso(p: Paso): string | null {
    return typeof p === 'string' ? null : (p.latex ?? null);
  }

  /** Los pasos anidados (regla dentro de regla) llegan con espacios al inicio. */
  sangria(p: Paso): number {
    if (typeof p === 'string') return 0;
    const espacios = p.texto.length - p.texto.trimStart().length;
    return Math.min(espacios, 4) * 0.9;
  }

  /** Abre la sección automáticamente cuando hay resolución explicada (pasos con LaTeX). */
  readonly tienePasosDetallados = computed(() =>
    (this.resultado()?.pasos ?? []).some((p) => typeof p !== 'string' && p.latex)
  );
}
