import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../core/api.service';
import { ResultadoMatematico } from '../core/modelos';
import { ResultadoPanel } from '../compartido/resultado-panel';

type Seccion = 'tabla-verdad' | 'combinatoria' | 'grafo' | 'bases' | 'teoria-numeros';

@Component({
  selector: 'app-discretas',
  imports: [FormsModule, ResultadoPanel],
  template: `
    <h2>Matemáticas discretas</h2>

    <nav class="tabs">
      @for (s of secciones; track s.id) {
        <button [class.activa]="seccion() === s.id" (click)="seccion.set(s.id)">{{ s.nombre }}</button>
      }
    </nav>

    <form (ngSubmit)="calcular()" class="formulario">
      @switch (seccion()) {
        @case ('tabla-verdad') {
          <label>
            Expresión lógica
            <input name="expresion" [(ngModel)]="expresionLogica" placeholder="ej. (p -> q) <-> (!p | q)" required />
          </label>
          <p class="ayuda">Operadores: ! (no), &amp; (y), | (o), ^ (xor), -&gt; (implica), &lt;-&gt; (si y sólo si). También ¬ ∧ ∨ → ↔</p>
          <div class="teclado">
            @for (t of tecladoLogico; track t) {
              <button type="button" (click)="expresionLogica = expresionLogica + t">{{ t }}</button>
            }
          </div>
        }
        @case ('combinatoria') {
          <div class="fila">
            <label>
              Operación
              <select name="opComb" [(ngModel)]="operacionCombinatoria">
                <option value="factorial">n!</option>
                <option value="permutaciones">P(n, r)</option>
                <option value="combinaciones">C(n, r)</option>
              </select>
            </label>
            <label>n <input name="n" type="number" [(ngModel)]="n" min="0" required /></label>
            @if (operacionCombinatoria !== 'factorial') {
              <label>r <input name="r" type="number" [(ngModel)]="r" min="0" /></label>
            }
          </div>
          <p class="ayuda">Resultados enteros exactos (BigInt) — sin redondeo aunque tengan miles de dígitos.</p>
        }
        @case ('grafo') {
          <label>
            Aristas (una por línea: origen, destino[, peso])
            <textarea name="aristas" [(ngModel)]="aristasTexto" rows="6" placeholder="A, B, 1&#10;B, D, 2&#10;A, C, 4&#10;C, D, 1"></textarea>
          </label>
          <div class="fila">
            <label>
              Algoritmo
              <select name="algoritmo" [(ngModel)]="algoritmo">
                <option value="dijkstra">Dijkstra (ruta más corta)</option>
                <option value="bfs">BFS</option>
                <option value="dfs">DFS</option>
              </select>
            </label>
            <label>Origen <input name="origen" [(ngModel)]="origen" required /></label>
            @if (algoritmo === 'dijkstra') {
              <label>Destino <input name="destino" [(ngModel)]="destino" /></label>
            }
            <label class="check"><input name="dirigido" type="checkbox" [(ngModel)]="dirigido" /> Dirigido</label>
          </div>
        }
        @case ('bases') {
          <div class="fila">
            <label>Número <input name="numeroBase" [(ngModel)]="numeroBase" placeholder="ej. FF, 1010, 255" required /></label>
            <label>
              De base
              <select name="deBase" [(ngModel)]="deBase">
                @for (b of basesComunes; track b.valor) {
                  <option [value]="b.valor">{{ b.nombre }}</option>
                }
              </select>
            </label>
            <label>
              A base
              <select name="aBase" [(ngModel)]="aBase">
                @for (b of basesComunes; track b.valor) {
                  <option [value]="b.valor">{{ b.nombre }}</option>
                }
              </select>
            </label>
          </div>
          <p class="ayuda">Conversión exacta con enteros de precisión ilimitada — funciona con direcciones de 64 bits y más.</p>
        }
        @case ('teoria-numeros') {
          <div class="fila">
            <label>
              Operación
              <select name="opTeoria" [(ngModel)]="operacionTeoria">
                <option value="mcd">MCD (Euclides)</option>
                <option value="mcm">MCM</option>
                <option value="potencia-modular">Potencia modular aᵇ mod m</option>
                <option value="inverso-modular">Inverso modular a⁻¹ mod m</option>
              </select>
            </label>
            <label>a <input name="ta" [(ngModel)]="teoriaA" required /></label>
            @if (operacionTeoria === 'mcd' || operacionTeoria === 'mcm') {
              <label>b <input name="tb" [(ngModel)]="teoriaB" required /></label>
            }
            @if (operacionTeoria === 'potencia-modular') {
              <label>exponente <input name="texp" [(ngModel)]="teoriaExponente" required /></label>
            }
            @if (operacionTeoria === 'potencia-modular' || operacionTeoria === 'inverso-modular') {
              <label>módulo m <input name="tmod" [(ngModel)]="teoriaModulo" required /></label>
            }
          </div>
        }
      }

      <button type="submit" class="principal" [disabled]="cargando()">
        {{ cargando() ? 'Calculando…' : 'Calcular' }}
      </button>
    </form>

    <app-resultado-panel [resultado]="resultado()" [error]="error()" />
  `,
  styles: `
    .ayuda { color: var(--texto-suave); margin: 0.25rem 0; }
    .check { flex-direction: row; align-items: center; gap: 0.5rem; }
  `,
})
export class Discretas {
  private readonly api = inject(ApiService);

  readonly secciones: { id: Seccion; nombre: string }[] = [
    { id: 'tabla-verdad', nombre: 'Tablas de verdad' },
    { id: 'combinatoria', nombre: 'Combinatoria' },
    { id: 'grafo', nombre: 'Grafos' },
    { id: 'bases', nombre: 'Bases (bin/oct/hex)' },
    { id: 'teoria-numeros', nombre: 'Teoría de números' },
  ];

  readonly tecladoLogico = ['¬', '∧', '∨', '→', '↔', '⊕', '(', ')'];

  readonly seccion = signal<Seccion>('tabla-verdad');
  readonly cargando = signal(false);
  readonly resultado = signal<ResultadoMatematico | null>(null);
  readonly error = signal<string | null>(null);

  expresionLogica = '';
  operacionCombinatoria = 'combinaciones';
  n = 10;
  r = 4;
  aristasTexto = '';
  algoritmo = 'dijkstra';
  origen = '';
  destino = '';
  dirigido = false;
  numeroBase = '';
  deBase = 10;
  aBase = 2;
  operacionTeoria = 'mcd';
  teoriaA = '';
  teoriaB = '';
  teoriaExponente = '';
  teoriaModulo = '';

  readonly basesComunes = [
    { valor: 2, nombre: 'Binario (2)' },
    { valor: 8, nombre: 'Octal (8)' },
    { valor: 10, nombre: 'Decimal (10)' },
    { valor: 16, nombre: 'Hexadecimal (16)' },
  ];

  async calcular() {
    this.cargando.set(true);
    this.error.set(null);
    this.resultado.set(null);
    try {
      let resultado: ResultadoMatematico;
      switch (this.seccion()) {
        case 'tabla-verdad':
          resultado = await this.api.calcular('discretas/tabla-verdad', { expresion: this.expresionLogica });
          break;
        case 'combinatoria':
          resultado = await this.api.calcular('discretas/combinatoria', {
            operacion: this.operacionCombinatoria,
            n: this.n,
            r: this.r,
          });
          break;
        case 'bases':
          resultado = await this.api.calcular('discretas/bases', {
            numero: this.numeroBase,
            deBase: Number(this.deBase),
            aBase: Number(this.aBase),
          });
          break;
        case 'teoria-numeros':
          resultado = await this.api.calcular('discretas/teoria-numeros', {
            operacion: this.operacionTeoria,
            a: this.teoriaA,
            b: this.teoriaB,
            exponente: this.teoriaExponente,
            modulo: this.teoriaModulo,
          });
          break;
        default: {
          const aristas = this.aristasTexto
            .split('\n')
            .map((l) => l.trim())
            .filter(Boolean)
            .map((l) => {
              const [de, a, peso] = l.split(/[,;\s]+/).map((s) => s.trim());
              return peso !== undefined ? { de, a, peso: Number(peso) } : { de, a };
            });
          const nodos = [...new Set(aristas.flatMap((ar) => [ar.de, ar.a]))];
          resultado = await this.api.calcular('discretas/grafo', {
            algoritmo: this.algoritmo,
            grafo: { nodos, aristas, dirigido: this.dirigido },
            origen: this.origen,
            destino: this.algoritmo === 'dijkstra' && this.destino ? this.destino : undefined,
          });
        }
      }
      this.resultado.set(resultado);
    } catch (e) {
      this.error.set((e as Error).message);
    } finally {
      this.cargando.set(false);
    }
  }
}
