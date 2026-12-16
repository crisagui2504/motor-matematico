import { Component, inject } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { ApiService } from './core/api.service';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, FormsModule],
  templateUrl: './app.html',
  styleUrl: './app.css',
})
export class App {
  readonly api = inject(ApiService);

  readonly modulos = [
    { ruta: '/calculo', nombre: 'Cálculo', icono: '∫' },
    { ruta: '/algebra-lineal', nombre: 'Álgebra lineal', icono: '⊞' },
    { ruta: '/metodos', nombre: 'Métodos numéricos', icono: '≈' },
    { ruta: '/discretas', nombre: 'Discretas', icono: '⊕' },
    { ruta: '/estadistica', nombre: 'Estadística', icono: 'σ' },
    { ruta: '/graficas', nombre: 'Gráficas', icono: '📈' },
  ];

  actualizarPrecision(valor: number) {
    const p = Math.min(Math.max(Math.trunc(Number(valor) || 34), 4), 200);
    this.api.precision.set(p);
  }
}
