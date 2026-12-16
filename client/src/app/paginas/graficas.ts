import { Component, ElementRef, inject, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../core/api.service';
import { EntradaMath } from '../compartido/entrada-math';

@Component({
  selector: 'app-graficas',
  imports: [FormsModule, EntradaMath],
  template: `
    <h2>Gráficas</h2>

    <form (ngSubmit)="graficar()" class="formulario">
      <p class="etiqueta-editor">Función f(x)</p>
      <app-entrada-math (expresionChange)="expresion = $event" placeholder="\\text{ej. } \\frac{\\sin(x)}{x}" />

      <div class="fila">
        <label>x mínimo <input name="xMin" [(ngModel)]="xMin" required /></label>
        <label>x máximo <input name="xMax" [(ngModel)]="xMax" required /></label>
        <label>Puntos <input name="puntos" type="number" [(ngModel)]="puntos" min="10" max="2000" /></label>
        <label class="check">
          <input name="derivada" type="checkbox" [(ngModel)]="incluirDerivada" /> Superponer f'(x)
        </label>
      </div>

      <button type="submit" class="principal" [disabled]="cargando()">
        {{ cargando() ? 'Calculando…' : 'Graficar' }}
      </button>
    </form>

    @if (error(); as e) {
      <section class="panel-error"><p>❌ {{ e }}</p></section>
    }
    @if (advertencia(); as adv) {
      <p class="advertencia">⚠️ {{ adv }}</p>
    }

    <div #lienzo class="lienzo" [class.visible]="hayGrafica()"></div>
  `,
  styles: `
    .lienzo { margin-top: 1rem; min-height: 0; }
    .lienzo.visible {
      min-height: 480px;
      background: var(--superficie);
      border: 1px solid var(--borde);
      border-radius: 12px;
      padding: 0.5rem;
    }
    .panel-error {
      background: var(--superficie);
      border: 1px solid #b3404a;
      color: #ff8a93;
      border-radius: 12px;
      padding: 1rem;
      margin-top: 1rem;
    }
    .advertencia { color: #ffd97a; margin: 0.75rem 0 0; }
    .check { flex-direction: row; align-items: center; gap: 0.5rem; }
  `,
})
export class Graficas {
  private readonly api = inject(ApiService);
  private readonly lienzo = viewChild.required<ElementRef<HTMLDivElement>>('lienzo');

  readonly cargando = signal(false);
  readonly error = signal<string | null>(null);
  readonly advertencia = signal<string | null>(null);
  readonly hayGrafica = signal(false);

  expresion = '';
  xMin = '-10';
  xMax = '10';
  puntos = 500;
  incluirDerivada = false;

  async graficar() {
    if (!this.expresion.trim()) {
      this.error.set('Escribe una función válida en el editor.');
      return;
    }
    this.cargando.set(true);
    this.error.set(null);
    this.advertencia.set(null);
    try {
      const r = await this.api.calcular('graficas/funcion', {
        expresion: this.expresion,
        xMin: this.xMin,
        xMax: this.xMax,
        puntos: this.puntos,
        incluirDerivada: this.incluirDerivada,
      });
      this.advertencia.set(r.advertencias[0] ?? null);

      const datos = r.datos as { x: number[]; series: { nombre: string; y: (number | null)[] }[] };
      // Plotly se carga bajo demanda: no pesa en el arranque de la app
      const Plotly = (await import('plotly.js-dist-min')).default as {
        newPlot: (el: HTMLElement, data: unknown[], layout: unknown, config: unknown) => Promise<unknown>;
      };
      const trazas = datos.series.map((s, i) => ({
        x: datos.x,
        y: s.y,
        name: s.nombre,
        mode: 'lines',
        connectgaps: false,
        line: { width: 2.5, color: i === 0 ? '#6ea8fe' : '#ffb86b', dash: i === 0 ? 'solid' : 'dot' },
      }));
      await Plotly.newPlot(
        this.lienzo().nativeElement,
        trazas,
        {
          paper_bgcolor: 'transparent',
          plot_bgcolor: 'transparent',
          font: { color: '#e2e5ec' },
          margin: { t: 30, r: 20, b: 45, l: 55 },
          xaxis: { gridcolor: '#2a2f3d', zerolinecolor: '#8b92a5', title: { text: 'x' } },
          yaxis: { gridcolor: '#2a2f3d', zerolinecolor: '#8b92a5' },
          legend: { orientation: 'h', y: 1.1 },
          height: 480,
        },
        { responsive: true, displaylogo: false }
      );
      this.hayGrafica.set(true);
    } catch (e) {
      this.error.set((e as Error).message);
    } finally {
      this.cargando.set(false);
    }
  }
}
