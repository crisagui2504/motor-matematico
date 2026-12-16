import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../core/api.service';
import { ResultadoMatematico } from '../core/modelos';
import { ResultadoPanel } from '../compartido/resultado-panel';

type Seccion = 'descriptiva' | 'distribucion' | 'regresion';

@Component({
  selector: 'app-estadistica',
  imports: [FormsModule, ResultadoPanel],
  template: `
    <h2>Probabilidad y estadística</h2>

    <nav class="tabs">
      @for (s of secciones; track s.id) {
        <button [class.activa]="seccion() === s.id" (click)="seccion.set(s.id)">{{ s.nombre }}</button>
      }
    </nav>

    <form (ngSubmit)="calcular()" class="formulario">
      @switch (seccion()) {
        @case ('descriptiva') {
          <label>
            Datos (separados por coma, espacio o salto de línea)
            <textarea name="datos" [(ngModel)]="datosTexto" rows="4" placeholder="2.5, 3.1, 2.8, 4.0, 3.3"></textarea>
          </label>
        }
        @case ('distribucion') {
          <div class="fila">
            <label>
              Distribución
              <select name="dist" [(ngModel)]="tipoDistribucion">
                <option value="normal">Normal</option>
                <option value="binomial">Binomial</option>
                <option value="poisson">Poisson</option>
              </select>
            </label>
            @switch (tipoDistribucion) {
              @case ('normal') {
                <label>x <input name="x" [(ngModel)]="x" required /></label>
                <label>μ <input name="media" [(ngModel)]="media" /></label>
                <label>σ <input name="desviacion" [(ngModel)]="desviacion" /></label>
              }
              @case ('binomial') {
                <label>n <input name="nb" type="number" [(ngModel)]="nBinomial" min="0" /></label>
                <label>k <input name="kb" type="number" [(ngModel)]="k" min="0" /></label>
                <label>p <input name="pb" [(ngModel)]="p" /></label>
              }
              @case ('poisson') {
                <label>λ <input name="lambda" [(ngModel)]="lambda" /></label>
                <label>k <input name="kp" type="number" [(ngModel)]="k" min="0" /></label>
              }
            }
          </div>
        }
        @case ('regresion') {
          <label>
            Puntos (uno por línea: x, y)
            <textarea name="puntos" [(ngModel)]="puntosTexto" rows="5" placeholder="0, 1&#10;1, 3&#10;2, 5"></textarea>
          </label>
          <div class="fila">
            <label>Grado <input name="grado" type="number" [(ngModel)]="grado" min="1" max="10" /></label>
          </div>
        }
      }

      <button type="submit" class="principal" [disabled]="cargando()">
        {{ cargando() ? 'Calculando…' : 'Calcular' }}
      </button>
    </form>

    @if (estadisticos(); as est) {
      <section class="estadisticos">
        @for (item of est; track item.nombre) {
          <div class="tarjeta">
            <span class="nombre">{{ item.nombre }}</span>
            <code>{{ item.valor }}</code>
          </div>
        }
      </section>
    }

    <app-resultado-panel [resultado]="resultado()" [error]="error()" />
  `,
  styles: `
    .estadisticos { display: grid; grid-template-columns: repeat(auto-fill, minmax(210px, 1fr)); gap: 0.6rem; margin-top: 1rem; }
    .tarjeta {
      background: var(--superficie);
      border: 1px solid var(--borde);
      border-radius: 10px;
      padding: 0.6rem 0.9rem;
      display: grid;
      gap: 0.25rem;
    }
    .tarjeta .nombre { color: var(--texto-suave); font-size: 0.85rem; }
    .tarjeta code { word-break: break-all; color: var(--acento); }
  `,
})
export class Estadistica {
  private readonly api = inject(ApiService);

  readonly secciones: { id: Seccion; nombre: string }[] = [
    { id: 'descriptiva', nombre: 'Descriptiva' },
    { id: 'distribucion', nombre: 'Distribuciones' },
    { id: 'regresion', nombre: 'Regresión' },
  ];

  readonly seccion = signal<Seccion>('descriptiva');
  readonly cargando = signal(false);
  readonly resultado = signal<ResultadoMatematico | null>(null);
  readonly error = signal<string | null>(null);

  datosTexto = '';
  tipoDistribucion = 'normal';
  x = '';
  media = '0';
  desviacion = '1';
  nBinomial = 10;
  k = 5;
  p = '0.5';
  lambda = '3';
  puntosTexto = '';
  grado = 1;

  readonly estadisticos = signal<{ nombre: string; valor: string }[] | null>(null);

  async calcular() {
    this.cargando.set(true);
    this.error.set(null);
    this.resultado.set(null);
    this.estadisticos.set(null);
    try {
      let resultado: ResultadoMatematico;
      switch (this.seccion()) {
        case 'descriptiva': {
          const datos = this.datosTexto.split(/[,;\s]+/).map((s) => s.trim()).filter(Boolean);
          resultado = await this.api.calcular('estadistica/descriptiva', { datos });
          const d = resultado.datos as Record<string, string>;
          this.estadisticos.set([
            { nombre: 'n', valor: String(d['n']) },
            { nombre: 'Media', valor: d['media'] },
            { nombre: 'Mediana', valor: d['mediana'] },
            { nombre: 'Desv. estándar (muestral)', valor: d['desviacionMuestral'] },
            { nombre: 'Varianza (muestral)', valor: d['varianzaMuestral'] },
            { nombre: 'Mínimo', valor: d['minimo'] },
            { nombre: 'Máximo', valor: d['maximo'] },
            { nombre: 'Rango', valor: d['rango'] },
          ]);
          break;
        }
        case 'distribucion':
          resultado = await this.api.calcular('estadistica/distribucion', {
            tipo: this.tipoDistribucion,
            x: this.x,
            media: this.media,
            desviacion: this.desviacion,
            n: this.nBinomial,
            k: this.k,
            p: this.p,
            lambda: this.lambda,
          });
          break;
        default:
          resultado = await this.api.calcular('estadistica/regresion', {
            puntos: this.puntosTexto
              .split('\n')
              .map((l) => l.trim())
              .filter(Boolean)
              .map((l) => l.split(/[,;\s]+/).map((v) => v.trim())),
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
}
