import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { conReintentos } from "./conReintentos";

describe("conReintentos", () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  const falla = { ok: false, codigo: "sin-conexion" };

  it("vuelve a pedir hasta que responde bien, y ahí para", async () => {
    const pedir = vi
      .fn()
      .mockResolvedValueOnce(falla)
      .mockResolvedValueOnce(falla)
      .mockResolvedValue({ ok: true });
    const recibido: unknown[] = [];
    conReintentos(pedir, (r) => recibido.push(r));
    await vi.advanceTimersByTimeAsync(10 * 60_000);
    expect(recibido).toEqual([falla, falla, { ok: true }]);
  });

  it("al cancelar no pide más ni entrega lo que estaba en camino", async () => {
    const pedir = vi.fn().mockResolvedValue(falla);
    const recibir = vi.fn();
    const cancelar = conReintentos(pedir, recibir);
    cancelar();
    await vi.advanceTimersByTimeAsync(10 * 60_000);
    expect(pedir).toHaveBeenCalledTimes(1);
    expect(recibir).not.toHaveBeenCalled();
  });

  it("no insiste con un rechazo por permisos", async () => {
    const pedir = vi.fn().mockResolvedValue({ ok: false, codigo: "sin-licencia" });
    conReintentos(pedir, () => {});
    await vi.advanceTimersByTimeAsync(10 * 60_000);
    expect(pedir).toHaveBeenCalledTimes(1);
  });
});
