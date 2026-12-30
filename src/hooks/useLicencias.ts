import { useCallback, useEffect, useState } from "react";
import type {
  BlingUser,
  EquipoCuenta,
  LicenciaApp,
  LicenciaInstalada,
  LicenciaProgreso,
} from "../bling";
import { conReintentos } from "../lib/conReintentos";

/** Progreso visible de una descarga en curso. */
export type EstadoDescarga = { percent: number; transferidos: number; total: number };

/** Mensajes para cada código de error que puede devolver el proceso principal. */
const MENSAJES: Record<string, string> = {
  "sin-sesion": "Iniciá sesión para descargar o abrir.",
  "sin-licencia": "Tu plan no incluye esta app.",
  "sin-version": "Todavía no hay versión para tu sistema.",
  "sin-descargas": "Las descargas no están disponibles todavía.",
  servidor: "Bling está tardando en responder. Probá en un rato.",
  red: "No se pudo descargar. Revisá tu conexión.",
  integridad: "El archivo no pasó la verificación y se descartó.",
  "en-curso": "Ya se está descargando.",
  "no-instalada": "La app todavía no está instalada en tu PC.",
  "no-descargada": "Descargá la app antes de instalarla.",
  instalando: "Ya se está instalando.",
  instalacion: "La instalación no terminó. Probá de nuevo.",
  "limite-equipos": "Tu plan no permite abrir la app en más equipos.",
  "escritorio-remoto":
    "Con tu plan, las apps no se abren por Escritorio Remoto. Abrila sentado en la PC.",
};

/** La cuenta llegó al límite de equipos de su plan al abrir una app. */
export type LimiteEquipos = { key: string; limite: number; equipos: EquipoCuenta[] };

export function mensajeDeError(codigo: string): string {
  return MENSAJES[codigo] ?? "No se pudo descargar la app.";
}

/**
 * Licencias de apps del launcher: catálogo remoto (qué apps existen y si el
 * usuario de la sesión tiene licencia), descarga de binarios con progreso y
 * apps ya guardadas en disco.
 *
 * El catálogo se refresca cuando cambia la sesión: quien entra ve sus
 * apps desbloqueadas; quien sale, vuelve al catálogo sin licencias.
 */
export function useLicencias(user: BlingUser | null) {
  const [apps, setApps] = useState<Record<string, LicenciaApp>>({});
  const [plataforma, setPlataforma] = useState("win-x64");
  const [descargas, setDescargas] = useState<Record<string, EstadoDescarga>>({});
  const [bajando, setBajando] = useState<Record<string, boolean>>({});
  /** Apps cuyo instalador está corriendo (el main espera a que termine). */
  const [instalando, setInstalando] = useState<Record<string, boolean>>({});
  const [errores, setErrores] = useState<Record<string, string>>({});
  const [guardadas, setGuardadas] = useState<Record<string, LicenciaInstalada>>({});
  const [ejecutables, setEjecutables] = useState<Record<string, boolean>>({});
  /** Versión instalada de cada app nativa (para ofrecer «Actualizar»). */
  const [versionesInstaladas, setVersionesInstaladas] = useState<Record<string, string>>({});
  /** Versión elegida a mano de cada app (para volver atrás): no se ofrece actualizar. */
  const [fijadas, setFijadas] = useState<Record<string, string>>({});

  const userId = user?.id ?? null;

  // ── Catálogo: al entrar y con cada cambio de sesión ──
  // Si falla (sin conexión, Bling que no responde) se vuelve a pedir solo: antes
  // las apps quedaban sin licencia hasta reabrir el launcher.
  useEffect(() => {
    if (userId === null) {
      setApps({});
      setGuardadas({});
      setEjecutables({});
      return;
    }
    return conReintentos(window.bling.licenciasCatalogo, (r) => {
      if (!r.ok) {
        setApps({});
        return;
      }
      const porKey: Record<string, LicenciaApp> = {};
      for (const app of r.apps ?? []) porKey[app.key] = app;
      setApps(porKey);
      setPlataforma(r.plataforma ?? "win-x64");
    });
  }, [userId]);

  // ── Qué hay ya descargado en disco (por cada app con binarios) ──
  useEffect(() => {
    let vivo = true;
    const claves = Object.values(apps)
      .filter((a) => a.hasAccess && a.versions && Object.keys(a.versions).length > 0)
      .map((a) => a.key);
    for (const key of claves) {
      void window.bling.licenciasInstalado(key).then((i) => {
        if (!vivo) return;
        setGuardadas((prev) => {
          if (!i) {
            if (!(key in prev)) return prev;
            const { [key]: _sacada, ...resto } = prev;
            return resto;
          }
          return { ...prev, [key]: i };
        });
      });
    }
  }, [apps]);

  // ── Versiones elegidas a mano (volver atrás) ──
  useEffect(() => {
    let vivo = true;
    for (const key of Object.values(apps).filter((a) => a.hasAccess).map((a) => a.key)) {
      void window.bling.licenciasFijada(key).then((v) => {
        if (!vivo) return;
        setFijadas((prev) => {
          if (!v) {
            if (!(key in prev)) return prev;
            const { [key]: _sacada, ...resto } = prev;
            return resto;
          }
          return prev[key] === v ? prev : { ...prev, [key]: v };
        });
      });
    }
    return () => {
      vivo = false;
    };
  }, [apps]);

  // ── Apps con ejecutable nativo ya instalado en la PC ──
  useEffect(() => {
    let vivo = true;
    const claves = Object.values(apps)
      .filter((a) => a.hasAccess)
      .map((a) => a.key);
    for (const key of claves) {
      void window.bling.licenciasEjecutable(key).then((presente) => {
        if (!vivo || !presente) return;
        setEjecutables((prev) => ({ ...prev, [key]: true }));
      });
    }
    return () => {
      vivo = false;
    };
  }, [apps]);

  // ── Versión instalada de las apps nativas ──
  // Se relee al aparecer el exe y cada vez que el launcher vuelve a primer
  // plano: tras correr el instalador de una actualización, el exe ya estaba
  // y lo único que cambia es la versión.
  const releerVersiones = useCallback((claves: string[]) => {
    for (const key of claves) {
      void window.bling.licenciasVersionInstalada(key).then((v) => {
        setVersionesInstaladas((prev) => {
          if (!v) {
            if (!(key in prev)) return prev;
            const { [key]: _sacada, ...resto } = prev;
            return resto;
          }
          return prev[key] === v ? prev : { ...prev, [key]: v };
        });
      });
    }
  }, []);

  useEffect(() => {
    const claves = Object.keys(ejecutables).filter((k) => ejecutables[k]);
    if (!claves.length) return;
    releerVersiones(claves);
    const alVolver = () => releerVersiones(claves);
    window.addEventListener("focus", alVolver);
    return () => window.removeEventListener("focus", alVolver);
  }, [ejecutables, releerVersiones]);

  // ── El main avisa cuando el exe aparece (tras instalar) ──
  useEffect(() => {
    const off = window.bling.onLicenciaEjecutable((aviso) => {
      if (!aviso) return;
      setEjecutables((prev) =>
        aviso.presente ? { ...prev, [aviso.key]: true } : prev,
      );
    });
    return off;
  }, []);

  // ── Progreso que empuja el proceso principal ──
  useEffect(() => {
    const off = window.bling.onLicenciaProgreso((p: LicenciaProgreso | null) => {
      if (!p) return;
      if (p.listo) {
        setDescargas((prev) => {
          const { [p.key]: _sacada, ...resto } = prev;
          return resto;
        });
        setBajando((prev) => ({ ...prev, [p.key]: false }));
        return;
      }
      const percent =
        p.total > 0 ? Math.min(100, Math.round((p.transferidos / p.total) * 100)) : 0;
      setDescargas((prev) => ({
        ...prev,
        [p.key]: { percent, transferidos: p.transferidos, total: p.total },
      }));
    });
    return off;
  }, []);

  /** Pide la descarga del binario de una app (URL firmada + sha256). */
  const descargar = useCallback(async (key: string, version?: string) => {
    setBajando((prev) => ({ ...prev, [key]: true }));
    setErrores((prev) => ({ ...prev, [key]: "" }));
    const r = await window.bling.licenciasDescargar(key, version);
    setBajando((prev) => ({ ...prev, [key]: false }));
    if (!r.ok) {
      setErrores((prev) => ({ ...prev, [key]: mensajeDeError(r.codigo ?? "red") }));
      return r;
    }
    // Ya quedó en disco: el botón pasa a "Instalar".
    const instalada = await window.bling.licenciasInstalado(key);
    if (instalada) setGuardadas((prev) => ({ ...prev, [key]: instalada }));
    return r;
  }, []);

  /**
   * Abre la app nativa instalada en la PC con su ticket de licencia (el
   * main pide el ticket, monta el canal local y la spawnea).
   */
  const [limiteEquipos, setLimiteEquipos] = useState<LimiteEquipos | null>(null);
  const abrir = useCallback(async (key: string, reemplazar?: number) => {
    setErrores((prev) => ({ ...prev, [key]: "" }));
    const r = await window.bling.licenciasAbrir(key, reemplazar);
    if (!r.ok && r.codigo === "limite-equipos") {
      // No es un error de la fila: se ofrece cerrar otro equipo (diálogo).
      setLimiteEquipos({ key, limite: r.limite ?? 1, equipos: r.equipos ?? [] });
      return r;
    }
    setLimiteEquipos(null);
    if (!r.ok) {
      setErrores((prev) => ({ ...prev, [key]: mensajeDeError(r.codigo ?? "red") }));
    }
    return r;
  }, []);

  /**
   * Instala la app descargada y espera a que el instalador termine (el main
   * lo corre en modo pasivo y, si ya estaba instalada, sin desinstalar la
   * versión vieja). Al terminar la abre con su ticket.
   */
  const instalar = useCallback(
    async (key: string) => {
      setInstalando((prev) => ({ ...prev, [key]: true }));
      setErrores((prev) => ({ ...prev, [key]: "" }));
      try {
        const r = await window.bling.licenciasInstalar(key);
        if (!r.ok) {
          // Cancelar el aviso de «la app está abierta» no es un error.
          if (r.codigo !== "cancelada") {
            setErrores((prev) => ({ ...prev, [key]: mensajeDeError(r.codigo ?? "instalacion") }));
          }
          return r;
        }
        releerVersiones([key]);
        if (r.abrir) {
          setEjecutables((prev) => ({ ...prev, [key]: true }));
          await abrir(key);
        }
        return r;
      } finally {
        setInstalando((prev) => ({ ...prev, [key]: false }));
      }
    },
    [abrir, releerVersiones],
  );

  /**
   * Baja e instala una versión elegida (por ejemplo, una anterior si la nueva
   * falla). Una anterior queda fijada; volver a la última la suelta.
   */
  const instalarVersion = useCallback(
    async (key: string, version: string, ultima: boolean) => {
      const r = await descargar(key, version);
      if (!r.ok) return r;
      await window.bling.licenciasFijar(key, ultima ? null : version);
      setFijadas((prev) => {
        if (!ultima) return { ...prev, [key]: version };
        const { [key]: _sacada, ...resto } = prev;
        return resto;
      });
      await instalar(key);
      return r;
    },
    [descargar, instalar],
  );

  const cerrarLimiteEquipos = useCallback(() => setLimiteEquipos(null), []);

  return {
    apps,
    plataforma,
    descargas,
    bajando,
    instalando,
    errores,
    guardadas,
    ejecutables,
    versionesInstaladas,
    fijadas,
    descargar,
    instalar,
    instalarVersion,
    abrir,
    limiteEquipos,
    cerrarLimiteEquipos,
  };
}
