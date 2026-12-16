import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../core/api.service';
import { ResultadoMatematico } from '../core/modelos';
import { ResultadoPanel } from '../compartido/resultado-panel';
import { EntradaMath } from '../compartido/entrada-math';

type Seccion = 'raiz' | 'edo' | 'interpolacion' | 'minimos-cuadrados';

@Component({
  selector: 'app-metodos',
  imports: [FormsModule, ResultadoPanel, EntradaMath],
  template: `
    <h2>Métodos numéricos</h2>

    <nav class="tabs">
      @for (s of secciones; track s.id) {
        <button [class.activa]="seccion() === s.id" (click)="cambiarSeccion(s.id)">{{ s.nombre }}</button>
      }
    </nav>

    <form (ngSubmit)="calcular()" class="formulario">
      @switch (seccion()) {
        @case ('raiz') {
          <p class="etiqueta-editor">f(x) = 0, con f(x)</p>
          <app-entrada-math (expresionChange)="expresion = $event" placeholder="\text{ej. } x^3 - x - 2" />
          <div class="fila">
            <label>
              Método
              <select name="metodoRaiz" [(ngModel)]="metodoRaiz">
                <option value="newton">Newton-Raphson</option>
                <option value="biseccion">Bisección</option>
                <option value="secante">Secante</option>
                <option value="punto-fijo">Punto fijo (x = g(x))</option>
              </select>
            </label>
            @if (metodoRaiz === 'biseccion') {
              <label>a <input name="ra" [(ngModel)]="a" required /></label>
              <label>b <input name="rb" [(ngModel)]="b" required /></label>
            } @else if (metodoRaiz === 'secante') {
              <label>x₀ <input name="rx0" [(ngModel)]="x0" required /></label>
              <label>x₁ <input name="rx1" [(ngModel)]="x1" required /></label>
            } @else {
              <label>x₀ <input name="rx0" [(ngModel)]="x0" required /></label>
            }
            <label>Tolerancia <input name="tol" [(ngModel)]="tolerancia" /></label>
            <label>Máx. iteraciones <input name="maxIter" type="number" [(ngModel)]="maxIteraciones" min="1" max="1000" /></label>
          </div>
        }
        @case ('edo') {
          <p class="etiqueta-editor">y' = f(x, y)</p>
          <app-entrada-math (expresionChange)="expresion = $event" placeholder="\text{ej. } x + y" />
          <div class="fila">
            <label>x₀ <input name="ex0" [(ngModel)]="x0" required /></label>
            <label>y₀ <input name="ey0" [(ngModel)]="y0" required /></label>
            <label>x final <input name="exf" [(ngModel)]="xFinal" required /></label>
            <label>Pasos <input name="pasos" type="number" [(ngModel)]="pasosEdo" min="1" max="10000" /></label>
            <label>
              Método
              <select name="metodoEdo" [(ngModel)]="metodoEdo">
                <option value="rk4">Runge-Kutta 4</option>
                <option value="euler">Euler</option>
              </select>
            </label>
          </div>
        }
        @case ('interpolacion') {
          <label>
            Puntos (uno por línea: x, y)
            <textarea name="puntos" [(ngModel)]="puntosTexto" rows="5" placeholder="1, 2&#10;2, 5&#10;4, 17"></textarea>
          </label>
          <div class="fila">
            <label>Evaluar en x = <input name="xi" [(ngModel)]="xEvaluar" required /></label>
            <label>
              Método
              <select name="metodoInterp" [(ngModel)]="metodoInterpolacion">
                <option value="lagrange">Lagrange</option>
                <option value="newton">Newton (dif. divididas)</option>
              </select>
            </label>
          </div>
        }
        @case ('minimos-cuadrados') {
          <label>
            Puntos (uno por línea: x, y)
            <textarea name="puntosMc" [(ngModel)]="puntosTexto" rows="5" placeholder="0, 1&#10;1, 3&#10;2, 5"></textarea>
          </label>
          <div class="fila">
            <label>Grado del polinomio <input name="grado" type="number" [(ngModel)]="grado" min="1" max="10" /></label>
          </div>
        }
      }

      <button type="submit" class="principal" [disabled]="cargando()">
        {{ cargando() ? 'Calculando…' : 'Calcular' }}
      </button>
    </form>

    <app-resultado-panel [resultado]="resultado()" [error]="error()" />
  `,
})
export class Metodos {
  private readonly api = inject(ApiService);

  readonly secciones: { id: Seccion; nombre: string }[] = [
    { id: 'raiz', nombre: 'Raíces de ecuaciones' },
    { id: 'edo', nombre: 'EDOs (Euler / RK4)' },
    { id: 'interpolacion', nombre: 'Interpolación' },
    { id: 'minimos-cuadrados', nombre: 'Mínimos cuadrados' },
  ];

  readonly seccion = signal<Seccion>('raiz');
  readonly cargando = signal(false);
  readonly resultado = signal<ResultadoMatematico | null>(null);
  readonly error = signal<string | null>(null);

  expresion = '';
  metodoRaiz = 'newton';
  x0 = '1';
  x1 = '2';
  a = '0';
  b = '2';
  tolerancia = '1e-15';
  maxIteraciones = 100;
  y0 = '1';
  xFinal = '1';
  pasosEdo = 50;
  metodoEdo = 'rk4';
  puntosTexto = '';
  xEvaluar = '';
  metodoInterpolacion = 'lagrange';
  grado = 1;

  cambiarSeccion(id: Seccion) {
    this.seccion.set(id);
    // el editor matemático de cada sección arranca vacío
    this.expresion = '';
    this.resultado.set(null);
    this.error.set(null);
  }

  async calcular() {
    const seccion = this.seccion();
    if ((seccion === 'raiz' || seccion === 'edo') && !this.expresion.trim()) {
      this.error.set('Escribe una expresión válida en el editor.');
      this.resultado.set(null);
      return;
    }
    this.cargando.set(true);
    this.error.set(null);
    this.resultado.set(null);
    try {
      let resultado: ResultadoMatematico;
      switch (this.seccion()) {
        case 'raiz':
          resultado = await this.api.calcular('metodos/raiz', {
            metodo: this.metodoRaiz,
            expresion: this.expresion,
            x0: this.x0,
            x1: this.x1,
            a: this.a,
            b: this.b,
            tolerancia: this.tolerancia,
            maxIteraciones: this.maxIteraciones,
          });
          break;
        case 'edo':
          resultado = await this.api.calcular('metodos/edo', {
            expresion: this.expresion,
            x0: this.x0,
            y0: this.y0,
            xFinal: this.xFinal,
            pasos: this.pasosEdo,
            metodo: this.metodoEdo,
          });
          break;
        case 'interpolacion':
          resultado = await this.api.calcular('metodos/interpolacion', {
            puntos: this.parsearPuntos(),
            x: this.xEvaluar,
            metodo: this.metodoInterpolacion,
          });
          break;
        default:
          resultado = await this.api.calcular('metodos/minimos-cuadrados', {
            puntos: this.parsearPuntos(),
            grado: this.grado,
          });
      }
      this.resultado.set(resultado);
    } catch (e) {
      this.error.set((e as Error).message);
    } finally {
      this.cargando.set(false);
    }
  }

  private parsearPuntos(): string[][] {
    return this.puntosTexto
      .split('\n')
      .map((linea) => linea.trim())
      .filter(Boolean)
      .map((linea) => linea.split(/[,;\s]+/).map((v) => v.trim()));
  }
}
