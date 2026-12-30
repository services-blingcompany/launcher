/** Esperas entre intentos; la última se repite. */
const ESPERAS_MS = [5_000, 15_000, 30_000, 60_000];

/** Respuestas que no cambian por insistir. */
const DEFINITIVAS = new Set(["sin-licencia"]);

/**
 * Pide algo y, si falla, vuelve a pedirlo cada vez más espaciado hasta que
 * responda bien. Cada respuesta se entrega en `recibir`. Devuelve cómo cortar.
 */
export function conReintentos<R extends { ok: boolean; codigo?: string }>(
  pedir: () => Promise<R>,
  recibir: (r: R) => void,
): () => void {
  let vivo = true;
  let reloj: ReturnType<typeof setTimeout> | undefined;

  const intentar = async (n: number) => {
    const r = await pedir();
    if (!vivo) return;
    recibir(r);
    if (r.ok || DEFINITIVAS.has(r.codigo ?? "")) return;
    reloj = setTimeout(() => void intentar(n + 1), ESPERAS_MS[Math.min(n, ESPERAS_MS.length - 1)]);
  };
  void intentar(0);

  return () => {
    vivo = false;
    clearTimeout(reloj);
  };
}
