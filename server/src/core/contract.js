/**
 * Contrato JSON único para "resultado matemático".
 * Todos los módulos del sistema devuelven esta forma, para que el frontend
 * tenga UN solo tipo que renderizar.
 *
 * - valorExacto:   representación simbólica/exacta (string o null)
 * - valorNumerico: valor numérico como STRING (nunca Number nativo, para no
 *                  perder dígitos al serializar). Puede ser null (p. ej.
 *                  resultados puramente simbólicos o estructuras discretas).
 * - latex:         { entrada, resultado } para renderizar con KaTeX
 * - pasos:         lista de pasos legibles (pedagógico)
 * - advertencias:  p. ej. matriz mal condicionada, convergencia lenta
 * - datos:         payload estructurado específico del módulo (tablas de
 *                  iteración, matrices, tablas de verdad, puntos de gráfica…)
 */
export function mathResult({
  tipo,
  entrada,
  valorExacto = null,
  valorNumerico = null,
  latex = null,
  pasos = [],
  advertencias = [],
  datos = null,
  precision,
}) {
  return {
    ok: true,
    tipo,
    entrada,
    valorExacto,
    valorNumerico,
    latex,
    pasos,
    advertencias,
    datos,
    precision,
  };
}
