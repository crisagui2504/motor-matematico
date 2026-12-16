import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../core/api.service';
import { ResultadoMatematico } from '../core/modelos';
import { ResultadoPanel } from '../compartido/resultado-panel';
import { EntradaMath } from '../compartido/entrada-math';

type Operacion = 'evaluar' | 'derivada' | 'integral' | 'taylor' | 'limite';

@Component({
  selector: 'app-calculo',
  imports: [FormsModule, ResultadoPanel, EntradaMath],
  template: `
    <h2>Cálculo diferencial e integral</h2>

    <nav class="tabs">
      @for (op of operaciones; track op.id) {
        <button [class.activa]="operacion() === op.id" (click)="operacion.set(op.id)">
          {{ op.nombre }}
        </button>
      }
    </nav>

    <form (ngSubmit)="calcular()" class="formulario">
      <p class="etiqueta-editor">Expresión f(x)</p>
      <app-entrada-math (expresionChange)="expresion = $event" placeholder="\text{escribe aquí, ej. } \frac{\sin(x)}{x}" />

      @switch (operacion()) {
        @case ('derivada') {
          <div class="fila">
            <label>Orden <input name="orden" type="number" [(ngModel)]="orden" min="1" max="10" /></label>
            <label>Evaluar en x = <input name="punto" [(ngModel)]="punto" placeholder="opcional, ej. 2" /></label>
          </div>
        }
        @case ('integral') {
          <div class="fila">
            <label>a <input name="a" [(ngModel)]="a" required placeholder="0" /></label>
            <label>b <input name="b" [(ngModel)]="b" required placeholder="1" /></label>
            <label>Subintervalos <input name="n" type="number" [(ngModel)]="n" min="2" max="100000" /></label>
            <label>
              Método
              <select name="metodoIntegral" [(ngModel)]="metodoIntegral">
                <option value="simpson">Simpson 1/3</option>
                <option value="trapecio">Trapecio</option>
              </select>
            </label>
          </div>
        }
        @case ('taylor') {
          <div class="fila">
            <label>Centro x₀ <input name="x0" [(ngModel)]="x0" placeholder="0" /></label>
            <label>Términos <input name="terminos" type="number" [(ngModel)]="terminos" min="1" max="20" /></label>
            <label>Evaluar en <input name="evaluarEn" [(ngModel)]="evaluarEn" placeholder="opcional" /></label>
          </div>
        }
        @case ('limite') {
          <div class="fila">
            <label>x tiende a <input name="puntoLimite" [(ngModel)]="puntoLimite" placeholder='ej. 0, 2, "inf" o "-inf"' required /></label>
            <label>
              Dirección
              <select name="direccion" [(ngModel)]="direccion">
                <option value="ambos">Bilateral</option>
                <option value="derecha">Por la derecha (x₀⁺)</option>
                <option value="izquierda">Por la izquierda (x₀⁻)</option>
              </select>
            </label>
          </div>
        }
        @case ('evaluar') {
          <div class="fila">
            <label>Variables (ej. x=2, y=3) <input name="variables" [(ngModel)]="variablesTexto" placeholder="opcional" /></label>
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
export class Calculo {
  private readonly api = inject(ApiService);

  readonly operaciones: { id: Operacion; nombre: string }[] = [
    { id: 'evaluar', nombre: 'Evaluar / Simplificar' },
    { id: 'derivada', nombre: 'Derivada' },
    { id: 'integral', nombre: 'Integral' },
    { id: 'taylor', nombre: 'Serie de Taylor' },
    { id: 'limite', nombre: 'Límite' },
  ];

  readonly operacion = signal<Operacion>('derivada');
  readonly cargando = signal(false);
  readonly resultado = signal<ResultadoMatematico | null>(null);
  readonly error = signal<string | null>(null);

  expresion = '';
  orden = 1;
  punto = '';
  a = '0';
  b = '1';
  n = 100;
  metodoIntegral = 'simpson';
  x0 = '0';
  terminos = 6;
  evaluarEn = '';
  variablesTexto = '';
  puntoLimite = '0';
  direccion = 'ambos';

  async calcular() {
    if (!this.expresion.trim()) {
      this.error.set('Escribe una expresión válida en el editor (revisa el aviso bajo el campo si hay un símbolo no soportado).');
      this.resultado.set(null);
      return;
    }
    this.cargando.set(true);
    this.error.set(null);
    this.resultado.set(null);
    try {
      const op = this.operacion();
      let cuerpo: Record<string, unknown>;
      switch (op) {
        case 'derivada':
          cuerpo = { expresion: this.expresion, orden: this.orden, punto: this.punto || null };
          break;
        case 'integral':
          cuerpo = { expresion: this.expresion, a: this.a, b: this.b, n: this.n, metodo: this.metodoIntegral };
          break;
        case 'taylor':
          cuerpo = { expresion: this.expresion, x0: this.x0, terminos: this.terminos, evaluarEn: this.evaluarEn || null };
          break;
        case 'limite':
          cuerpo = { expresion: this.expresion, punto: this.puntoLimite, direccion: this.direccion };
          break;
        default:
          cuerpo = { expresion: this.expresion, variables: this.parsearVariables() };
      }
      this.resultado.set(await this.api.calcular(`calculo/${op}`, cuerpo));
    } catch (e) {
      this.error.set((e as Error).message);
    } finally {
      this.cargando.set(false);
    }
  }

  private parsearVariables(): Record<string, string> {
    const variables: Record<string, string> = {};
    for (const par of this.variablesTexto.split(',')) {
      const [nombre, valor] = par.split('=').map((s) => s.trim());
      if (nombre && valor) variables[nombre] = valor;
    }
    return variables;
  }
}
