import { Routes } from '@angular/router';

export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'calculo' },
  { path: 'calculo', loadComponent: () => import('./paginas/calculo').then((m) => m.Calculo) },
  { path: 'algebra-lineal', loadComponent: () => import('./paginas/algebra').then((m) => m.Algebra) },
  { path: 'metodos', loadComponent: () => import('./paginas/metodos').then((m) => m.Metodos) },
  { path: 'discretas', loadComponent: () => import('./paginas/discretas').then((m) => m.Discretas) },
  { path: 'estadistica', loadComponent: () => import('./paginas/estadistica').then((m) => m.Estadistica) },
  { path: 'graficas', loadComponent: () => import('./paginas/graficas').then((m) => m.Graficas) },
  { path: '**', redirectTo: 'calculo' },
];
