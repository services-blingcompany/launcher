import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { SERVICES } from "./services";
import { PAGINAS } from "../lib/cuenta";
import { ICONOS_SERVICIO } from "../components/ServiceActions";

/**
 * Contrato del catálogo con el proceso principal: todo URL que el launcher
 * pueda abrir tiene que estar en la allowlist de electron/main.cjs, o la
 * ventana se abre vacía y nadie se entera hasta que un usuario lo reporta.
 */
function hostsPermitidos(): string[] {
  const main = readFileSync("electron/main.cjs", "utf8");
  const declaracion = /const ALLOWED_HOSTS = new Set\(\[([^\]]*)\]\)/.exec(main);
  return [...(declaracion?.[1] ?? "").matchAll(/"([^"]+)"/g)].map((m) => m[1]);
}

describe("catálogo de servicios", () => {
  it("no repite ids", () => {
    const ids = SERVICES.map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("lo que está disponible tiene URL https del sitio (o su subdominio)", () => {
    for (const servicio of SERVICES.filter((s) => s.status === "available")) {
      expect(servicio.url, `${servicio.id} dice disponible y no tiene URL`).toMatch(
        /^https:\/\/([a-z0-9-]+\.)?bling\.uy(\/|$)/i,
      );
    }
  });

  it("lo que falta no tiene URL (tarjeta Próximamente)", () => {
    for (const servicio of SERVICES.filter((s) => s.status === "soon")) {
      expect(servicio.url, `${servicio.id} dice próximamente y tiene URL`).toBeUndefined();
    }
  });

  it("cada servicio tiene ícono; Contable y Jobs, el propio de la app", () => {
    for (const servicio of SERVICES) {
      expect(ICONOS_SERVICIO[servicio.icon], `${servicio.id} no tiene ícono`).toBeDefined();
    }
    const icono = (clave: "app-contable" | "app-jobs", size: number) =>
      renderToStaticMarkup(createElement(ICONOS_SERVICIO[clave], { size }));
    expect(SERVICES.find((s) => s.id === "contable")?.icon).toBe("app-contable");
    expect(SERVICES.find((s) => s.id === "jobs")?.icon).toBe("app-jobs");
    // La fila usa 17 px: Jobs respeta el tamaño, Contable no baja de 20.
    expect(icono("app-jobs", 17)).toMatch(/^<svg[^>]*width="17"/);
    expect(icono("app-contable", 17)).toMatch(/^<svg[^>]*width="20"/);
    expect(icono("app-contable", 24)).toMatch(/^<svg[^>]*width="24"/);
  });

  it("una sola tarjeta es la destacada", () => {
    expect(SERVICES.filter((s) => s.featured)).toHaveLength(1);
  });

  it("los acentos son rgb listos para usar en CSS", () => {
    for (const servicio of SERVICES) {
      expect(servicio.accentRgb, `${servicio.id} tiene un accentRgb raro`).toMatch(
        /^\d{1,3}, \d{1,3}, \d{1,3}$/,
      );
    }
  });
});

describe("servicios con licencia", () => {
  const licenciados = SERVICES.filter((s) => s.licenseKey);

  it("el contable está en el catálogo y se habilita por licencia", () => {
    expect(licenciados.map((s) => s.licenseKey)).toContain("contable");
  });

  it("las keys de licencia son únicas y de un solo producto", () => {
    const keys = licenciados.map((s) => s.licenseKey);
    expect(new Set(keys).size).toBe(keys.length);
    for (const key of keys) {
      expect(key).toMatch(/^[a-z0-9][a-z0-9-]*$/);
    }
  });

  it("todo servicio con licencia está disponible y tiene URL", () => {
    for (const servicio of licenciados) {
      expect(servicio.status, `${servicio.id} tiene licencia y no está disponible`).toBe(
        "available",
      );
      expect(servicio.url, `${servicio.id} tiene licencia y no tiene URL`).toBeTruthy();
    }
  });
});

describe("allowlist del proceso principal", () => {
  const permitidos = hostsPermitidos();

  it("la allowlist se pudo leer (si no, este test no protege nada)", () => {
    expect(permitidos.length).toBeGreaterThan(0);
  });

  it("cada página que el launcher puede abrir tiene su host permitido", () => {
    const abribles = [
      ...SERVICES.filter((s) => s.url),
      ...Object.values(PAGINAS),
    ];
    for (const pagina of abribles) {
      const host = new URL(pagina.url as string).hostname;
      expect(permitidos, `${pagina.id} (${host}) no está en ALLOWED_HOSTS`).toContain(host);
    }
  });

  it("las páginas de cuenta viven en el dashboard, con https", () => {
    for (const pagina of Object.values(PAGINAS)) {
      expect(pagina.url).toMatch(/^https:\/\/dashboard\.bling\.uy\//);
    }
  });

  it("no repite ids de páginas de cuenta", () => {
    const ids = Object.values(PAGINAS).map((p) => p.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});
