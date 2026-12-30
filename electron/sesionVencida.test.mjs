import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createRequire } from "node:module";
import Module from "node:module";
import vm from "node:vm";

/**
 * Arranque con el access token vencido (la PC estuvo apagada más de una hora):
 * se corren los módulos reales del proceso principal contra una página de
 * mentira. El servidor rota el refresh token como el backend: cada uno sirve
 * UNA vez, así que dos renovaciones a la vez dejan a una de las dos afuera.
 */
const require = createRequire(import.meta.url);
const MODULOS = ["./auth.cjs", "./licencias.cjs", "./soporte.cjs"];

const APPS = [{ key: "contable", hasAccess: true }];

function armarServidor({ refreshVale = true } = {}) {
  let vigente = "nuevo-0";
  let refresh = "r-0";
  let cookie = refreshVale ? "r-0" : "vencido";
  const pedidos = [];
  const responder = (status, datos) => ({
    status,
    ok: status >= 200 && status < 300,
    headers: { get: () => "application/json" },
    json: async () => datos,
  });
  const fetch = async (ruta, opciones = {}) => {
    pedidos.push(`${opciones.method || "GET"} ${ruta}`);
    const cookieEnviada = cookie;
    await new Promise((r) => setTimeout(r, 5));
    if (ruta === "/api/auth/refresh") {
      if (cookieEnviada !== refresh) return responder(401, { detail: "revocado" });
      const n = Number(refresh.slice(2)) + 1;
      refresh = `r-${n}`;
      cookie = refresh;
      vigente = `nuevo-${n}`;
      return responder(200, { access_token: vigente });
    }
    const autorizado = (opciones.headers || {}).Authorization === `Bearer ${vigente}`;
    if (!autorizado) return responder(401, { detail: "token vencido" });
    if (ruta === "/api/auth/me") return responder(200, { id: 7, email: "a@b.uy" });
    if (ruta === "/api/v1/licenses") return responder(200, { apps: APPS });
    if (ruta === "/api/v1/tickets") return responder(200, { tickets: [{ id: 1 }] });
    if (ruta === "/api/v1/notifications/count") return responder(200, { unread_count: 3 });
    if (ruta.startsWith("/api/v1/notifications?")) return responder(200, { notifications: [] });
    return responder(404, null);
  };
  const veces = (pedido) => pedidos.filter((p) => p === pedido).length;
  return { fetch, veces };
}

/** Carga los módulos reales con un `electron` cuya ventana puente es un vm. */
function cargar(servidor) {
  const guardado = new Map([["access_token", "vencido"]]);
  const pagina = {
    fetch: servidor.fetch,
    localStorage: {
      getItem: (k) => guardado.get(k) ?? null,
      setItem: (k, v) => guardado.set(k, String(v)),
      removeItem: (k) => guardado.delete(k),
    },
  };
  pagina.window = pagina;
  vm.createContext(pagina);

  class BrowserWindow {
    static getAllWindows() {
      return [];
    }
    webContents = {
      executeJavaScript: (expresion) => vm.runInContext(expresion, pagina),
      setWindowOpenHandler() {},
      on() {},
      once() {},
    };
    on() {}
    isDestroyed() {
      return false;
    }
    loadURL() {
      return Promise.resolve();
    }
  }
  const manejadores = {};
  const electron = {
    app: { isPackaged: false, getPath: () => "/no-existe", getVersion: () => "0.0.0", on() {} },
    ipcMain: { handle: (canal, fn) => (manejadores[canal] = fn), on() {} },
    BrowserWindow,
    session: {},
    shell: {},
    dialog: {},
    net: {},
  };

  const original = Module._load;
  Module._load = function (pedido, ...resto) {
    return pedido === "electron" ? electron : original.call(this, pedido, ...resto);
  };
  try {
    for (const m of [...MODULOS, "./diagnostics.cjs"]) delete require.cache[require.resolve(m)];
    // El registro escribe a disco: en la prueba no hace falta.
    const diagnostics = require("./diagnostics.cjs");
    diagnostics.escribir = () => {};
    diagnostics.attach = () => {};
    const auth = require("./auth.cjs");
    const licencias = require("./licencias.cjs");
    const soporte = require("./soporte.cjs");
    auth.init({ getHub: () => null });
    soporte.init?.();
    return { licencias, manejadores };
  } finally {
    Module._load = original;
  }
}

describe("arranque con la sesión vencida", () => {
  let servidor;
  let main;

  beforeEach(() => {
    servidor = armarServidor();
    main = cargar(servidor);
  });

  afterEach(() => {
    for (const m of MODULOS) delete require.cache[require.resolve(m)];
  });

  it("el catálogo renueva la sesión en vez de darla por cerrada", async () => {
    expect(await main.licencias.catalogo()).toMatchObject({ ok: true, apps: APPS });
  });

  it("todo lo que se pide junto al arrancar llega, con una sola renovación", async () => {
    const [usuario, catalogo, avisos, campanita, tickets] = await Promise.all([
      main.manejadores["auth:status"](),
      main.licencias.catalogo(),
      main.manejadores["auth:notifications"](),
      main.manejadores["auth:notifications-list"](),
      main.manejadores["soporte:lista"](),
    ]);
    expect(usuario).toMatchObject({ id: 7 });
    expect(catalogo.ok).toBe(true);
    expect(avisos).toEqual({ count: 3, autenticado: true });
    expect(campanita.ok).toBe(true);
    expect(tickets.ok).toBe(true);
    expect(servidor.veces("POST /api/auth/refresh")).toBe(1);
  });

  it("si la sesión no se puede renovar, dice que no hay sesión y no insiste", async () => {
    servidor = armarServidor({ refreshVale: false });
    main = cargar(servidor);
    expect(await main.licencias.catalogo()).toEqual({ ok: false, codigo: "sin-sesion" });
    expect(servidor.veces("POST /api/auth/refresh")).toBe(1);
    expect(servidor.veces("GET /api/v1/licenses")).toBe(1);
  });
});
