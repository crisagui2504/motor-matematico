import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../core/api.service';
import { ResultadoMatematico } from '../core/modelos';
import { ResultadoPanel } from '../compartido/resultado-panel';

type OperacionAlgebra = 'resolver' | 'determinante' | 'inversa' | 'eigenvalores' | 'operacion';

@Component({
  selector: 'app-algebra',
  imports: [FormsModule, ResultadoPanel],
  template: `
    <h2>Álgebra lineal</h2>

    <nav class="tabs">
      @for (op of operaciones; track op.id) {
        <button [class.activa]="operacion() === op.id" (click)="operacion.set(op.id)">{{ op.nombre }}</button>
      }
    </nav>

    <form (ngSubmit)="calcular()" class="formulario">
      <div class="fila">
        <label>Filas <input name="filas" type="number" [ngModel]="filas()" (ngModelChange)="redimensionar($event, columnas())" min="1" max="12" /></label>
        <label>Columnas <input name="cols" type="number" [ngModel]="columnas()" (ngModelChange)="redimensionar(filas(), $event)" min="1" max="12" /></label>
      </div>

      <p class="ayuda">Matriz A {{ esCuadradaRequerida() ? '(cuadrada)' : '' }} — acepta fracciones como "1/3" y expresiones como "sqrt(2)"</p>
      <div class="rejilla" [style.grid-template-columns]="'repeat(' + columnas() + ', minmax(70px, 110px))'">
        @for (fila of celdasA(); track $index; let i = $index) {
          @for (celda of fila; track $index; let j = $index) {
            <input
              [name]="'a' + i + '_' + j"
              [ngModel]="celdasA()[i][j]"
              (ngModelChange)="setCelda('A', i, j, $event)"
              placeholder="0"
            />
          }
        }
      </div>

      @if (operacion() === 'resolver') {
        <p class="ayuda">Vector b</p>
        <div class="rejilla" [style.grid-template-columns]="'repeat(1, minmax(70px, 110px))'">
          @for (v of vectorB(); track $index; let i = $index) {
            <input [name]="'b' + i" [ngModel]="vectorB()[i]" (ngModelChange)="setVector(i, $event)" placeholder="0" />
          }
        </div>
      }

      @if (operacion() === 'eigenvalores') {
        <div class="fila">
          <label>
            Método
            <select name="metodoEigen" [(ngModel)]="metodoEigen">
              <option value="potencia">Potencia (λ dominante)</option>
              <option value="potencia-inversa">Potencia inversa (λ de menor magnitud)</option>
            </select>
          </label>
        </div>
      }

      @if (operacion() === 'operacion') {
        <div class="fila">
          <label>
            Operación
            <select name="tipoOp" [(ngModel)]="tipoOperacion">
              <option value="suma">A + B</option>
              <option value="resta">A − B</option>
              <option value="multiplicacion">A × B</option>
              <option value="transpuesta">Aᵀ</option>
            </select>
          </label>
        </div>
        @if (tipoOperacion !== 'transpuesta') {
          <p class="ayuda">Matriz B ({{ filas() }}×{{ columnas() }})</p>
          <div class="rejilla" [style.grid-template-columns]="'repeat(' + columnas() + ', minmax(70px, 110px))'">
            @for (fila of celdasB(); track $index; let i = $index) {
              @for (celda of fila; track $index; let j = $index) {
                <input
                  [name]="'bm' + i + '_' + j"
                  [ngModel]="celdasB()[i][j]"
                  (ngModelChange)="setCelda('B', i, j, $event)"
                  placeholder="0"
                />
              }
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
    .rejilla { display: grid; gap: 0.4rem; }
    .rejilla input { text-align: center; }
    .ayuda { color: var(--texto-suave); margin: 0.5rem 0 0.25rem; }
  `,
})
export class Algebra {
  private readonly api = inject(ApiService);

  readonly operaciones: { id: OperacionAlgebra; nombre: string }[] = [
    { id: 'resolver', nombre: 'Resolver Ax = b' },
    { id: 'determinante', nombre: 'Determinante' },
    { id: 'inversa', nombre: 'Inversa' },
    { id: 'eigenvalores', nombre: 'Eigenvalores' },
    { id: 'operacion', nombre: 'Operaciones (+, −, ×, ᵀ)' },
  ];

  readonly operacion = signal<OperacionAlgebra>('resolver');
  readonly filas = signal(3);
  readonly columnas = signal(3);
  readonly celdasA = signal<string[][]>(crearMatriz(3, 3));
  readonly celdasB = signal<string[][]>(crearMatriz(3, 3));
  readonly vectorB = signal<string[]>(['', '', '']);
  readonly cargando = signal(false);
  readonly resultado = signal<ResultadoMatematico | null>(null);
  readonly error = signal<string | null>(null);

  tipoOperacion = 'suma';
  metodoEigen = 'potencia';

  esCuadradaRequerida(): boolean {
    return this.operacion() !== 'operacion';
  }

  redimensionar(filas: number, columnas: number) {
    const f = Math.min(Math.max(Number(filas) || 1, 1), 12);
    // para resolver/det/inversa la matriz es cuadrada: columnas = filas
    const c = this.esCuadradaRequerida() ? f : Math.min(Math.max(Number(columnas) || 1, 1), 12);
    this.filas.set(f);
    this.columnas.set(c);
    this.celdasA.set(redimensionarMatriz(this.celdasA(), f, c));
    this.celdasB.set(redimensionarMatriz(this.celdasB(), f, c));
    const vector = this.vectorB().slice(0, f);
    while (vector.length < f) vector.push('');
    this.vectorB.set(vector);
  }

  setCelda(matriz: 'A' | 'B', i: number, j: number, valor: string) {
    const objetivo = matriz === 'A' ? this.celdasA : this.celdasB;
    const copia = objetivo().map((fila) => fila.slice());
    copia[i][j] = valor;
    objetivo.set(copia);
  }

  setVector(i: number, valor: string) {
    const copia = this.vectorB().slice();
    copia[i] = valor;
    this.vectorB.set(copia);
  }

  async calcular() {
    this.cargando.set(true);
    this.error.set(null);
    this.resultado.set(null);
    try {
      const matriz = this.celdasA().map((fila) => fila.map((v) => v.trim() || '0'));
      let resultado: ResultadoMatematico;
      switch (this.operacion()) {
        case 'resolver':
          resultado = await this.api.calcular('algebra-lineal/resolver', {
            matriz,
            vector: this.vectorB().map((v) => v.trim() || '0'),
          });
          break;
        case 'determinante':
          resultado = await this.api.calcular('algebra-lineal/determinante', { matriz });
          break;
        case 'inversa':
          resultado = await this.api.calcular('algebra-lineal/inversa', { matriz });
          break;
        case 'eigenvalores':
          resultado = await this.api.calcular('algebra-lineal/eigenvalores', { matriz, metodo: this.metodoEigen });
          break;
        default:
          resultado = await this.api.calcular('algebra-lineal/operacion', {
            matrizA: matriz,
            matrizB: this.celdasB().map((fila) => fila.map((v) => v.trim() || '0')),
            operacion: this.tipoOperacion,
          });
      }
      this.resultado.set(resultado);
    } catch (e) {
      this.error.set((e as Error).message);
    } finally {
      this.cargando.set(false);
    }
  }
}

function crearMatriz(filas: number, columnas: number): string[][] {
  return Array.from({ length: filas }, () => Array.from({ length: columnas }, () => ''));
}

function redimensionarMatriz(actual: string[][], filas: number, columnas: number): string[][] {
  return Array.from({ length: filas }, (_, i) =>
    Array.from({ length: columnas }, (_, j) => actual[i]?.[j] ?? '')
  );
}
