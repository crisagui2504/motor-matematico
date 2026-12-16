/**
 * Contrato JSON único del backend (ver server/src/core/contract.js).
 * valorNumerico SIEMPRE llega como string para no perder dígitos:
 * JSON.parse lo dejaría en float64 si fuera número.
 */
/** Un paso puede ser texto plano o texto + ecuación LaTeX (resolución explicada). */
export type Paso = string | { texto: string; latex?: string | null };

export interface ResultadoMatematico {
  ok: true;
  tipo: string;
  entrada: string;
  valorExacto: string | null;
  valorNumerico: string | null;
  latex: { entrada: string; resultado: string } | null;
  pasos: Paso[];
  advertencias: string[];
  datos: Record<string, unknown> | null;
  precision: number | null;
}

export interface ErrorApi {
  ok: false;
  error: string;
}

export interface FilaIteracion {
  iteracion?: number;
  paso?: number;
  [columna: string]: string | number | undefined;
}
