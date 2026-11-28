import { describe, expect, it } from "vitest";
import logica from "./licenciasLogica.cjs";

const {
  plataformaDe,
  esClaveValida,
  nombreArchivo,
  codigoDeEstado,
  integridadOk,
  parsearManifest,
  ejecutablesPara,
  argumentosInstalador,
  resultadoInstalador,
  exeEnTasklist,
  exeDe,
  argumentoTicket,
  appDeArgumentos,
} = logica;

describe("plataformaDe", () => {
  it("mapea el proceso actual a la convención del backend", () => {
    expect(plataformaDe("win32", "x64")).toBe("win-x64");
    expect(plataformaDe("win32", "arm64")).toBe("win-arm64");
    expect(plataformaDe("darwin", "arm64")).toBe("mac-arm64");
    expect(plataformaDe("darwin", "x64")).toBe("mac-x64");
    expect(plataformaDe("linux", "x64")).toBe("linux-x64");
  });

  it("cualquier arquitectura desconocida cae a x64", () => {
    expect(plataformaDe("linux", "ia32")).toBe("linux-x64");
  });
});

describe("esClaveValida", () => {
  it("acepta las keys del catálogo (letras, números y guiones)", () => {
    expect(esClaveValida("contable")).toBe(true);
    expect(esClaveValida("bling-contable-2")).toBe(true);
  });

  it("rechaza claves que podrían salirse de la carpeta de apps", () => {
    expect(esClaveValida("../otracosa")).toBe(false);
    expect(esClaveValida("a/b")).toBe(false);
    expect(esClaveValida("")).toBe(false);
    expect(esClaveValida(null)).toBe(false);
    expect(esClaveValida(123)).toBe(false);
  });
});

describe("nombreArchivo", () => {
  it("usa el nombre real del artefacto, que está en la URL firmada", () => {
    expect(
      nombreArchivo({
        url: "https://cuentas.r2.cloudflarestorage.com/apps/contable/1.2.0/Contable-Setup-1.2.0.exe?X-Amz-Signature=abc",
        key: "contable",
        version: "1.2.0",
      }),
    ).toBe("Contable-Setup-1.2.0.exe");
  });

  it("falla con un nombre armado si la URL no da pista", () => {
    expect(nombreArchivo({ url: "no-es-url", key: "contable", version: "1.2.0" })).toBe(
      "Bling-contable-1.2.0.exe",
    );
  });
});

describe("codigoDeEstado", () => {
  it("traduce los estados del backend a los códigos que entiende el renderer", () => {
    expect(codigoDeEstado(401)).toBe("sin-sesion");
    expect(codigoDeEstado(403)).toBe("sin-licencia");
    expect(codigoDeEstado(404)).toBe("sin-version");
    expect(codigoDeEstado(503)).toBe("sin-descargas");
    expect(codigoDeEstado(500)).toBe("servidor");
    expect(codigoDeEstado(0)).toBe("servidor");
  });
});

describe("integridadOk", () => {
  const sha = "a".repeat(64);

  it("acepta el mismo sha256 (con cualquier capitalización)", () => {
    expect(integridadOk(sha, sha)).toBe(true);
    expect(integridadOk(sha.toUpperCase(), sha)).toBe(true);
  });

  it("rechaza cualquier cosa que no cierre", () => {
    expect(integridadOk("b".repeat(64), sha)).toBe(false);
    expect(integridadOk("", sha)).toBe(false);
    expect(integridadOk("abc", sha)).toBe(false);
    expect(integridadOk(sha, undefined)).toBe(false);
  });
});

describe("parsearManifest", () => {
  it("lee un manifest válido", () => {
    const m = parsearManifest(
      JSON.stringify({ version: "1.2.0", archivo: "Contable-Setup-1.2.0.exe" }),
    );
    expect(m.version).toBe("1.2.0");
  });

  it("un manifest corrupto o incompleto da null (no lanza)", () => {
    expect(parsearManifest("roto{")).toBe(null);
    expect(parsearManifest("{}")).toBe(null);
    expect(parsearManifest(JSON.stringify({ version: "1.0.0" }))).toBe(null);
    expect(parsearManifest(null)).toBe(null);
  });
});

describe("ejecutablesPara", () => {
  it("cruza las raíces de instalación con las carpetas posibles de la app", () => {
    expect(
      ejecutablesPara("contable", ["C:/Users/x/AppData/Local/Programs", "C:/Program Files"]),
    ).toEqual([
      "C:/Users/x/AppData/Local/Programs/Bling Contable/Bling Contable.exe",
      "C:/Users/x/AppData/Local/Programs/bling-contable/Bling Contable.exe",
      "C:/Program Files/Bling Contable/Bling Contable.exe",
      "C:/Program Files/bling-contable/Bling Contable.exe",
    ]);
  });

  it("claves sin app nativa no tienen dónde buscar", () => {
    expect(ejecutablesPara("noticias", ["C:/x"])).toEqual([]);
    expect(ejecutablesPara("../etc", ["C:/x"])).toEqual([]);
    expect(ejecutablesPara("", ["C:/x"])).toEqual([]);
  });
});

describe("argumentosInstalador", () => {
  it("una actualización corre pasiva y sin pasar por el desinstalador (/UPDATE)", () => {
    expect(argumentosInstalador(true)).toEqual(["/P", "/UPDATE"]);
  });

  it("la primera instalación es pasiva pero sin /UPDATE (que saltea WebView2)", () => {
    expect(argumentosInstalador(false)).toEqual(["/P"]);
  });
});

describe("resultadoInstalador", () => {
  it("sólo la salida 0 es una instalación terminada", () => {
    expect(resultadoInstalador(0)).toEqual({ ok: true });
    expect(resultadoInstalador(1)).toEqual({ ok: false, codigo: "instalacion" });
    expect(resultadoInstalador(2)).toEqual({ ok: false, codigo: "instalacion" });
    expect(resultadoInstalador(null)).toEqual({ ok: false, codigo: "instalacion" });
  });
});

describe("exeEnTasklist", () => {
  it("encuentra la fila CSV del exe (sin importar mayúsculas)", () => {
    const salida = '"Bling Contable.exe","10432","Console","1","98.120 K"\r\n';
    expect(exeEnTasklist(salida, "Bling Contable.exe")).toBe(true);
    expect(exeEnTasklist(salida.toUpperCase(), "Bling Contable.exe")).toBe(true);
  });

  it("el aviso de «no hay tareas» no cuenta, en cualquier idioma", () => {
    expect(
      exeEnTasklist("INFO: No tasks are running which match the specified criteria.", "Bling Contable.exe"),
    ).toBe(false);
    expect(
      exeEnTasklist(
        "INFORMACIÓN: no hay tareas ejecutándose que coincidan con los criterios especificados.",
        "Bling Contable.exe",
      ),
    ).toBe(false);
    expect(exeEnTasklist("", "Bling Contable.exe")).toBe(false);
    expect(exeEnTasklist(null, "Bling Contable.exe")).toBe(false);
  });

  it("otro exe con nombre parecido no cuenta", () => {
    const salida = '"Bling Contable Helper.exe","10432","Console","1","9.120 K"';
    expect(exeEnTasklist(salida, "Bling Contable.exe")).toBe(false);
  });
});

describe("exeDe", () => {
  it("da el exe de las apps nativas y null para las demás", () => {
    expect(exeDe("contable")).toBe("Bling Contable.exe");
    expect(exeDe("noticias")).toBe(null);
  });
});

describe("argumentoTicket", () => {
  it("arma el par puerto:nonce que el contable parsea con el prefijo", () => {
    expect(argumentoTicket(45123, "abc123")).toBe("--bling-ticket=45123:abc123");
  });
});

describe("appDeArgumentos", () => {
  it("toma la key que pide otra app de Bling (--abrir-app=contable)", () => {
    expect(appDeArgumentos(["Bling Launcher.exe", "--abrir-app=contable"])).toBe("contable");
  });

  it("sin el argumento no hay pedido", () => {
    expect(appDeArgumentos(["Bling Launcher.exe", "--abrir=contable"])).toBe(null);
    expect(appDeArgumentos([])).toBe(null);
    expect(appDeArgumentos(undefined)).toBe(null);
  });

  it("rechaza keys que podrían salir de la carpeta de apps", () => {
    expect(appDeArgumentos(["--abrir-app=../../Windows"])).toBe(null);
    expect(appDeArgumentos(["--abrir-app="])).toBe(null);
  });
});

describe("versión instalada (registro de Windows)", () => {
  it("arma la clave de desinstalación del productName", () => {
    expect(logica.claveDesinstalacion("contable")).toBe(
      "Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\Bling Contable",
    );
    expect(logica.claveDesinstalacion("no-existe")).toBeNull();
  });

  it("lee DisplayVersion de la salida de reg query", () => {
    const salida = [
      "",
      "HKEY_CURRENT_USER\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\Bling Contable",
      "    DisplayVersion    REG_SZ    1.2.1",
      "",
    ].join("\r\n");
    expect(logica.leerDisplayVersion(salida)).toBe("1.2.1");
  });

  it("sin el valor, o con basura, devuelve null", () => {
    expect(logica.leerDisplayVersion("ERROR: no se encontró la clave")).toBeNull();
    expect(logica.leerDisplayVersion("    DisplayVersion    REG_SZ    beta")).toBeNull();
    expect(logica.leerDisplayVersion(undefined)).toBeNull();
  });
});
