import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { ResultadoMatematico } from './modelos';

@Injectable({ providedIn: 'root' })
export class ApiService {
  private readonly http = inject(HttpClient);

  /** Precisión global de la sesión (dígitos significativos), editable en la barra superior. */
  readonly precision = signal(34);

  /**
   * POST al motor matemático. Adjunta la precisión de la sesión a cada
   * request (el backend crea motores aislados por request con ella).
   */
  async calcular(ruta: string, cuerpo: Record<string, unknown>): Promise<ResultadoMatematico> {
    try {
      return await firstValueFrom(
        this.http.post<ResultadoMatematico>(`/api/${ruta}`, {
          ...cuerpo,
          precision: this.precision(),
        })
      );
    } catch (e) {
      const err = e as HttpErrorResponse;
      const mensaje = err.error?.error ?? 'No se pudo contactar al motor matemático. ¿Está corriendo el servidor (npm run dev en /server)?';
      throw new Error(mensaje);
    }
  }
}
