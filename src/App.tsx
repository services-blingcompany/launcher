import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Search, Globe, X, Settings as SettingsIcon, LifeBuoy } from "lucide-react";
import TitleBar from "./components/TitleBar";
import Rail from "./components/Rail";
import FeaturedCard from "./components/FeaturedCard";
import ServiceRow from "./components/ServiceRow";
import UpdateToast, { UpdateBadge } from "./components/UpdateToast";
import SettingsPanel from "./components/SettingsPanel";
import SupportPanel from "./components/SupportPanel";
import UserMenu from "./components/UserMenu";
import LoginDialog from "./components/LoginDialog";
import LimiteEquiposDialog from "./components/LimiteEquiposDialog";
import VersionesDialog from "./components/VersionesDialog";
import AccountPanel from "./components/AccountPanel";
import { datosDeUsuario, useSession } from "./hooks/useSession";
import { useLicencias } from "./hooks/useLicencias";
import { SERVICES } from "./data/services";
import { elegirDestacado } from "./lib/destacado";
import { normalizar } from "./lib/normalizar";
import { nivelDeTeclaZoom } from "./lib/zoom";
import { EVENTO_NOTIFICACIONES } from "./lib/cuenta";
import NotificationsPanel from "./components/NotificationsPanel";
import type { Service } from "./data/services";
import type {
  Settings,
  UpdateInfo,
  UpdateProgress,
  UpdateCheckResult,
} from "./bling";

const DEFAULT_SETTINGS: Settings = {
  abrirAlIniciar: false,
  minimizarBandeja: false,
  descargarActualizaciones: true,
  avisosEscritorio: true,
  atajoGlobal: false,
  zoom: 0,
};

/**
 * A dónde van los usuarios sin licencia de una app: el catálogo público
 * de planes (/planes en bling.uy). Un solo lugar para cambiarlo.
 */
const URL_PLANES = "https://www.bling.uy/planes";

/**
 * Pantalla del launcher (layout horizontal): rail con campana + reloj a
 * la izquierda; a la derecha, buscador, servicio destacado y filas.
 * El catálogo vive en src/data/services.ts.
 *
 * Teclado: "/" enfoca el buscador, ↑↓ recorre los servicios y Enter
 * abre el seleccionado.
 */
export default function App() {
  const [query, setQuery] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  // ── Servicios usados por última vez ──
  const [recents, setRecents] = useState<string[]>([]);
  const [usos, setUsos] = useState<Record<string, number>>({});

  // ── Actualizaciones ──
  const [version, setVersion] = useState("");
  const [update, setUpdate] = useState<UpdateInfo | null>(null);
  const [progress, setProgress] = useState<UpdateProgress | null>(null);
  const [descargado, setDescargado] = useState(false);
  const [toastVisible, setToastVisible] = useState(false);
  const [buscando, setBuscando] = useState(false);
  const [ultimoResultado, setUltimoResultado] =
    useState<UpdateCheckResult | null>(null);

  // ── Ajustes ──
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [ajustesAbiertos, setAjustesAbiertos] = useState(false);

  // ── Soporte: chat de tickets, vista propia bajo la barra de título ──
  const [soporteAbierto, setSoporteAbierto] = useState(false);

  // ── Sesión de Bling (login nativo + jar compartido con los servicios) ──
  const { user, cargando, sinLeer, refrescarSinLeer, login, logout } = useSession();

  // Panel de notificaciones: lo abren la campana, el menú de cuenta y el clic
  // en el aviso de Windows (que llega del main por IPC).
  const [verNotificaciones, setVerNotificaciones] = useState(false);
  useEffect(() => {
    const abrirPanel = () => setVerNotificaciones(true);
    window.addEventListener(EVENTO_NOTIFICACIONES, abrirPanel);
    const off = window.bling.onAbrirNotificaciones(abrirPanel);
    return () => {
      window.removeEventListener(EVENTO_NOTIFICACIONES, abrirPanel);
      off();
    };
  }, []);
  const [loginAbierto, setLoginAbierto] = useState(false);
  /** App de PC cuyas otras versiones se están mirando (volver atrás). */
  const [versionesDe, setVersionesDe] = useState<Service | null>(null);

  // ── Licencias de apps (catálogo remoto + descargas de escritorio) ──
  const licencias = useLicencias(user);

  // Si la sesión aparece por otro lado —la ventana del auth que abrió el
  // botón de Google, por ejemplo— el diálogo de login ya no tiene sentido.
  useEffect(() => {
    if (user) setLoginAbierto(false);
  }, [user]);

  /**
   * Una app nativa (el Contable) pidió volver a entrar con --abrir-app=: se
   * abre con su ticket. Sin sesión, se pide el login y el pedido queda
   * guardado hasta que la persona entre; cualquier otro motivo (sin
   * licencia, no instalada) queda a la vista en su fila del catálogo.
   */
  const appPedida = useRef<string | null>(null);
  const abrirAppPedida = useCallback(
    async (key: string) => {
      appPedida.current = key;
      // authStatus renueva el token si venció: así un token viejo no se
      // confunde con «sin sesión» y no salta el login de más.
      const sesion = await window.bling.authStatus().catch(() => null);
      const r = sesion ? await licencias.abrir(key) : { ok: false, codigo: "sin-sesion" };
      if (r.ok || r.codigo !== "sin-sesion") appPedida.current = null;
      else setLoginAbierto(true);
    },
    [licencias.abrir],
  );
  useEffect(() => {
    if (user && appPedida.current) void abrirAppPedida(appPedida.current);
  }, [user, abrirAppPedida]);
  useEffect(() => {
    void window.bling.takePendingApp().then((key) => {
      if (key) void abrirAppPedida(key);
    });
    return window.bling.onOpenApp((key) => void abrirAppPedida(key));
  }, [abrirAppPedida]);

  useEffect(() => {
    void window.bling.appVersion().then(setVersion);
    void window.bling.getRecents().then(setRecents);
    void window.bling.getUsos().then(setUsos);
    void window.bling.getSettings().then(setSettings);

    // La bandeja necesita el catálogo para su submenú de servicios.
    window.bling.setCatalog(
      SERVICES.map((s) => ({ id: s.id, name: s.name })),
    );

    // El main avisa cuando aparece una versión más nueva (a los 5 s y
    // luego cada 4 h). Si el usuario ya la descartó, no vuelve a saltar.
    const offAvailable = window.bling.onUpdateAvailable((nueva) => {
      setUpdate(nueva);
      setToastVisible(true);
    });
    const offProgress = window.bling.onUpdateProgress((p) => {
      setProgress(p);
      if (p) setDescargado(false);
    });
    const offDownloaded = window.bling.onUpdateDownloaded((nueva) => {
      setUpdate(nueva);
      setProgress(null);
      setDescargado(true);
      setToastVisible(true);
    });
    // La bandeja pide abrir un servicio concreto.
    const offTray = window.bling.onOpenService((id) => {
      const svc = SERVICES.find((s) => s.id === id);
      if (svc) abrir(svc);
    });
    // El main también cambia ajustes por su cuenta: Ctrl +/- es zoom.
    const offAjustes = window.bling.onSettingsChanged(setSettings);

    // Un servicio pedido antes de que existiera esta ventana (jump list o
    // --abrir=) se abre apenas se monta.
    void window.bling.takePendingService().then((id) => {
      const svc = SERVICES.find((s) => s.id === id);
      if (svc) abrir(svc);
    });

    return () => {
      offAvailable();
      offProgress();
      offDownloaded();
      offTray();
      offAjustes();
    };
  }, []);

  /**
   * Ctrl + / Ctrl − / Ctrl 0: tamaño de la interfaz. En el hub se atiende acá
   * (y no en el proceso principal) para que el zoom y lo que muestra el panel
   * de ajustes salgan siempre del mismo estado. Las ventanas de servicio, que
   * son páginas ajenas, sí lo resuelven en el main.
   */
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (!e.ctrlKey && !e.metaKey) return;
      const nivel = nivelDeTeclaZoom(e.key, settings.zoom);
      if (nivel === null) return;
      e.preventDefault();
      void window.bling.setSetting("zoom", nivel).then(setSettings);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [settings.zoom]);

  async function revisarActualizaciones() {
    if (buscando) return;
    setBuscando(true);
    try {
      const res = await window.bling.checkForUpdates();
      setUltimoResultado(res);
      if (res.status === "available" && res.update) {
        setUpdate(res.update);
        setDescargado(res.downloaded);
        setProgress(res.progress);
        // Aunque la haya descartado antes, un chequeo manual la muestra.
        setToastVisible(true);
      } else {
        // Nada nuevo: mensaje breve de "estás al día".
        setUpdate(null);
        setProgress(null);
        setDescargado(false);
        setToastVisible(false);
        flashAlDia();
      }
    } finally {
      setBuscando(false);
    }
  }

  /** Cambia un ajuste y guarda el estado que devuelve el proceso principal. */
  const setAjuste = useCallback(
    <K extends keyof Settings>(key: K, value: Settings[K]) => {
      void window.bling.setSetting(key, value).then(setSettings);
    },
    [],
  );

  const borrarRecientes = useCallback(() => {
    void window.bling.clearRecents().then(setRecents);
    setUsos({});
  }, []);

  const [alDia, setAlDia] = useState(false);
  function flashAlDia() {
    setAlDia(true);
    setTimeout(() => setAlDia(false), 2600);
  }

  function descartarAviso() {
    if (update) window.bling.dismissUpdate(update.version);
    setToastVisible(false);
  }

  /** Pide bajar la versión disponible; el progreso llega por push. */
  function descargarActualizacion() {
    void window.bling.downloadUpdate();
  }

  /** Cierra la app y lanza el instalador ya descargado. */
  function instalarActualizacion() {
    window.bling.installUpdate();
  }

  /** Registra un uso del servicio (recientes + contador para el destacado). */
  const registrarUso = useCallback((id: string) => {
    void window.bling
      .addRecent(id)
      .then(setRecents)
      .then(() => window.bling.getUsos())
      .then(setUsos)
      .catch(() => {});
  }, []);

  /**
   * Versión web de un servicio: siempre en el navegador del sistema, con el
   * pase de sesión del launcher (ver paseNavegador.cjs). Antes el clic abría
   * la web en una ventana del launcher, que parecía «el navegador» sin serlo:
   * ahora hay sólo dos caminos, la app de PC o el navegador.
   */
  const abrir = useCallback(
    (service: Service) => {
      if (service.status !== "available" || !service.url) return;
      // Sin licencia vigente no se abre: el camino son los planes.
      if (service.licenseKey && service.licencia && !service.licencia.hasAccess) {
        void window.bling.openExternal(URL_PLANES);
        return;
      }
      void window.bling.openExternal(service.url);
      registrarUso(service.id);
    },
    [registrarUso],
  );

  /** Descarga el binario de una app con licencia a la carpeta del launcher. */
  const descargarApp = useCallback(
    (service: Service) => {
      if (service.licenseKey) void licencias.descargar(service.licenseKey);
    },
    [licencias.descargar],
  );

  /** Ejecuta el instalador ya descargado. */
  const instalarApp = useCallback(
    (service: Service) => {
      if (service.licenseKey) void licencias.instalar(service.licenseKey);
    },
    [licencias.instalar],
  );

  /** Abre la app nativa instalada en la PC, con su ticket de licencia. */
  const abrirApp = useCallback(
    (service: Service) => {
      if (!service.licenseKey) return;
      void licencias.abrir(service.licenseKey);
      registrarUso(service.id);
    },
    [licencias.abrir, registrarUso],
  );

  /** Página de planes en el navegador del sistema. */
  const verPlanes = useCallback(() => {
    void window.bling.openExternal(URL_PLANES);
  }, []);

  /**
   * Catálogo visible: el estático del launcher con el estado de licencia del
   * catálogo remoto pisado encima (por key de producto). Sin sesión o sin
   * respuesta, los servicios con licencia quedan sin `licencia` y la fila
   * se comporta como una web más (el gate de la propia app resuelve).
   */
  const servicios = useMemo(
    () =>
      SERVICES.map((s) => {
        if (!s.licenseKey) return s;
        const licencia = licencias.apps[s.licenseKey];
        return licencia ? { ...s, licencia } : s;
      }),
    [licencias.apps],
  );

  // Contable por defecto, o la app de escritorio instalada que más se usa.
  const destacado = useMemo(() => {
    const instaladas = new Set(
      servicios
        .filter((s) => s.licenseKey && licencias.ejecutables[s.licenseKey])
        .map((s) => s.id),
    );
    return elegirDestacado(servicios, instaladas, usos);
  }, [servicios, licencias.ejecutables, usos]);

  const { recientesVisibles, disponibles, proximos, navegables } =
    useMemo(() => {
      const q = normalizar(query);
      const coincidencias = servicios.filter(
        (s) =>
          s.id !== destacado.id &&
          (!q ||
            normalizar(s.name).includes(q) ||
            normalizar(s.tagline).includes(q)),
      );

      // Los recientes sólo se muestran sin búsqueda activa, y nunca el
      // destacado (ya está arriba, no tiene sentido repetirlo).
      const idsRecientes = q ? [] : recents.filter((id) => id !== destacado.id);
      const enRecientes = new Set(idsRecientes);

      const recientesVisibles = idsRecientes
        .map((id) => coincidencias.find((s) => s.id === id))
        .filter(
          (s): s is Service => !!s && s.status === "available",
        );

      const disponibles = coincidencias.filter(
        (s) => s.status === "available" && !enRecientes.has(s.id),
      );
      const proximos = coincidencias.filter((s) => s.status === "soon");

      // Orden visual exacto, para que ↑↓ siga lo que se ve en pantalla.
      const navegables = [
        ...(!q && destacado.status === "available" ? [destacado] : []),
        ...recientesVisibles,
        ...disponibles,
      ];

      return { recientesVisibles, disponibles, proximos, navegables };
    }, [query, recents, destacado, servicios]);

  // ── Selección con teclado ──
  const [seleccion, setSeleccion] = useState<string | null>(null);

  // Re-seleccionar el primero sólo si la selección actual ya no existe
  // (p. ej. al buscar, o si un servicio pasó a "recientes" y cambió de
  // sección): así Enter no salta a otro sitio tras abrir algo.
  useEffect(() => {
    setSeleccion((prev) =>
      prev && navegables.some((s) => s.id === prev) ? prev : (navegables[0]?.id ?? null),
    );
  }, [navegables]);

  // Mantener a la vista el seleccionado al moverlo con ↑↓.
  useEffect(() => {
    if (!seleccion) return;
    document
      .querySelector(`[data-sid="${CSS.escape(seleccion)}"]`)
      ?.scrollIntoView({ block: "nearest" });
  }, [seleccion]);

  // Atajos de teclado de todo el launcher.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const enBuscador = document.activeElement === inputRef.current;
      // Con un diálogo encima (ajustes, soporte, login) los atajos del
      // catálogo quedan apagados: escribir en un chat no tiene que mover la
      // selección ni lanzar servicios. Escape lo resuelve cada diálogo.
      const hayDialogo = document.querySelector('[role="dialog"]') !== null;

      if (e.key === "/" && !enBuscador && !hayDialogo) {
        e.preventDefault();
        inputRef.current?.focus();
        return;
      }
      if (e.key === "Escape" && enBuscador) {
        inputRef.current?.blur();
        setQuery("");
        return;
      }
      if (hayDialogo) return;

      // ↑↓ recorren los resultados aunque el foco esté en el buscador
      // (como en Spotlight o Raycast).
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        const total = navegables.length;
        if (!total) return;
        e.preventDefault();
        const i = navegables.findIndex((s) => s.id === seleccion);
        const siguiente =
          e.key === "ArrowDown"
            ? (i + 1) % total
            : i <= 0
              ? total - 1
              : i - 1;
        setSeleccion(navegables[siguiente].id);
        return;
      }

      if (e.key === "Enter") {
        const sel = navegables.find((s) => s.id === seleccion);
        if (sel) {
          e.preventDefault();
          // Misma acción que el clic en la fila (app de escritorio si la hay).
          const fila = document.querySelector<HTMLElement>(`[data-sid="${CSS.escape(sel.id)}"]`);
          if (fila) fila.click();
          else abrir(sel);
        }
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [navegables, seleccion, abrir]);

  // Presentación de la cabecera: si hay sesión, saluda por su nombre.
  const cuenta = user ? datosDeUsuario(user) : null;
  const saludo = cuenta
    ? `Buenas, ${cuenta.nombre.split(" ")[0]}`
    : "Servicios de Bling";
  const bajada = cuenta
    ? "Tu sesión está activa: cada servicio se abre con vos adentro."
    : "Entrás una vez y te conoce todo el ecosistema.";
  const totalDisponibles = servicios.filter(
    (s) => s.status === "available",
  ).length;

  /**
   * Props de licencia de una fila del catálogo: versión para la plataforma
   * actual, descarga en curso, versión guardada, exe nativo en la PC y
   * acciones, todo armado desde el estado del hook de licencias.
   */
  const propsLicencia = (s: Service) => ({
    version: s.licenseKey
      ? licencias.apps[s.licenseKey]?.versions?.[licencias.plataforma] ?? null
      : null,
    guardada: s.licenseKey
      ? licencias.guardadas[s.licenseKey]?.version ?? null
      : null,
    ejecutable: s.licenseKey ? !!licencias.ejecutables[s.licenseKey] : false,
    instalada: s.licenseKey ? licencias.versionesInstaladas[s.licenseKey] ?? null : null,
    fijada: s.licenseKey ? licencias.fijadas[s.licenseKey] ?? null : null,
    descarga: s.licenseKey && licencias.descargas[s.licenseKey]
      ? { percent: licencias.descargas[s.licenseKey].percent }
      : null,
    bajando: s.licenseKey ? !!licencias.bajando[s.licenseKey] : false,
    instalando: s.licenseKey ? !!licencias.instalando[s.licenseKey] : false,
    error: s.licenseKey ? licencias.errores[s.licenseKey] || null : null,
    onDescargar: descargarApp,
    onInstalar: instalarApp,
    onAbrir: abrirApp,
    onVerPlanes: verPlanes,
    onVersiones: (svc: Service) => setVersionesDe(svc),
  });

  return (
    <div className="flex h-full flex-col bg-[#09090b] text-white antialiased">
      <TitleBar />

      {verNotificaciones && user && (
        <NotificationsPanel
          onCerrar={() => setVerNotificaciones(false)}
          onCambio={refrescarSinLeer}
        />
      )}

      <div className="flex min-h-0 flex-1">
        <Rail />

        <main className="flex min-w-0 flex-1 flex-col">
          {/* ── Barra superior: identidad + accesos ── */}
          <div className="flex items-center gap-3 border-b border-white/5 px-7 py-3.5">
            <span className="font-mono text-[9px] tracking-widest uppercase text-white/30">
              Bling Launcher
            </span>
            <span aria-hidden className="h-3 w-px bg-white/10" />
            <span className="font-mono text-[9px] tracking-widest uppercase text-white/25">
              v{version || "…"}
            </span>

            <div className="ml-auto flex items-center gap-2">
              {update && !toastVisible && (
                <UpdateBadge update={update} onOpen={() => setToastVisible(true)} />
              )}

              <button
                type="button"
                onClick={() => setSoporteAbierto(true)}
                aria-label="Soporte"
                title="Soporte"
                className="inline-flex items-center justify-center rounded-lg border border-white/10 bg-white/5 p-2 text-white/60 transition-colors hover:border-[#ffcc00]/40 hover:text-white"
              >
                <LifeBuoy size={13} />
              </button>

              <button
                type="button"
                onClick={() => setAjustesAbiertos(true)}
                aria-label="Ajustes"
                title="Ajustes"
                className="inline-flex items-center justify-center rounded-lg border border-white/10 bg-white/5 p-2 text-white/60 transition-colors hover:border-white/25 hover:text-white"
              >
                <SettingsIcon size={13} />
              </button>

              <button
                type="button"
                onClick={() => void window.bling.openExternal("https://www.bling.uy")}
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-3 py-2 font-mono text-[9px] tracking-widest uppercase text-white/60 transition-colors hover:border-white/25 hover:text-white"
              >
                <Globe size={11} />
                bling.uy
              </button>

              <UserMenu
                user={user}
                cargando={cargando}
                sinLeer={sinLeer}
                onAbrirLogin={() => setLoginAbierto(true)}
                onCerrarSesion={() => void logout()}
              />
            </div>
          </div>

          {/* ── Contenido: columna principal + cuenta ── */}
          <div className="flex-1 overflow-y-auto px-7 py-7">
            <div className="mx-auto flex w-full max-w-2xl gap-9 xl:max-w-[1040px]">
              <div className="min-w-0 flex-1">
                {/* Encabezado: quién sos + qué podés abrir */}
                <p className="flex items-center gap-2 font-mono text-[9px] tracking-widest uppercase text-white/30">
                  <span
                    aria-hidden
                    className={`h-1.5 w-1.5 rounded-full ${
                      cargando
                        ? "animate-pulse bg-white/30"
                        : user
                          ? "bg-[#ffcc00]"
                          : "bg-white/20"
                    }`}
                  />
                  {cargando
                    ? "Buscando sesión"
                    : user
                      ? "Sesión activa"
                      : "Sin sesión"}
                </p>
                <h1 className="mt-2.5 font-[var(--font-montserrat)] text-3xl font-extralight leading-tight tracking-tight text-white">
                  {saludo}
                  <span className="text-[#ffcc00]">.</span>
                </h1>
                <p className="mt-1.5 text-xs font-light text-white/50">
                  {bajada}
                </p>

                {/* Buscador: el protagonista del launcher */}
                <div className="relative mt-6">
                  <Search
                    size={15}
                    className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-white/35"
                  />
                  <input
                    ref={inputRef}
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="¿Qué querés abrir?"
                    className="w-full rounded-xl border border-white/10 bg-white/[0.04] py-3.5 pl-11 pr-14 text-sm text-white outline-none transition-colors placeholder:text-white/35 hover:border-white/20 hover:bg-white/[0.05] focus:border-[#ffcc00]/40 focus:bg-white/[0.06]"
                  />
                  {query ? (
                    <button
                      type="button"
                      onClick={() => setQuery("")}
                      aria-label="Limpiar búsqueda"
                      className="absolute right-3 top-1/2 -translate-y-1/2 rounded p-1 text-white/40 transition-colors hover:text-white"
                    >
                      <X size={13} />
                    </button>
                  ) : (
                    <kbd className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 rounded border border-white/10 bg-white/5 px-1.5 py-0.5 font-mono text-[9px] text-white/40">
                      /
                    </kbd>
                  )}
                </div>
                <p className="mt-2 flex items-center justify-end gap-1.5 font-mono text-[9px] tracking-widest uppercase text-white/25">
                  <span>↑↓</span> recorrer
                  <span aria-hidden className="text-white/15">·</span>
                  <span>Enter</span> abrir
                </p>

                {/* Destacado */}
                {!query && (
                  <div className="mt-5">
                    <FeaturedCard
                      service={destacado}
                      selected={destacado.id === seleccion}
                      {...propsLicencia(destacado)}
                      onWeb={abrir}
                    />
                  </div>
                )}

                {/* Recientes */}
                {!query && recientesVisibles.length > 0 && (
                  <section className="mt-8">
                    <SectionHeader label="Recientes" />
                    <div className="mt-3 space-y-2.5">
                      {recientesVisibles.map((s) => (
                        <ServiceRow
                          key={s.id}
                          service={s}
                          selected={s.id === seleccion}
                          {...propsLicencia(s)}
                          onWeb={abrir}
                        />
                      ))}
                    </div>
                  </section>
                )}

                {/* Servicios */}
                {disponibles.length > 0 && (
                  <section className="mt-8">
                    <SectionHeader label="Disponibles" />
                    <div className="mt-3 space-y-2.5">
                      {disponibles.map((s) => (
                        <ServiceRow
                          key={s.id}
                          service={s}
                          selected={s.id === seleccion}
                          {...propsLicencia(s)}
                          onWeb={abrir}
                        />
                      ))}
                    </div>
                  </section>
                )}

                {/* Próximamente */}
                {proximos.length > 0 && (
                  <section className="mt-8">
                    <SectionHeader label="Próximamente" />
                    <div className="mt-3 space-y-2.5">
                      {proximos.map((s) => (
                        <ServiceRow
                          key={s.id}
                          service={s}
                          selected={false}
                          onWeb={abrir}
                        />
                      ))}
                    </div>
                  </section>
                )}

                {/* Sin resultados */}
                {query && navegables.length === 0 && (
                  <div className="mt-8 rounded-xl border border-dashed border-white/10 px-5 py-8 text-center">
                    <p className="text-xs font-light text-white/45">
                      Ningún servicio coincide con «{query}».
                    </p>
                    <p className="mt-1.5 font-mono text-[9px] tracking-widest uppercase text-white/25">
                      Probá con otro nombre
                    </p>
                  </div>
                )}

                {/* ── Pie ── */}
                <div className="mt-9 flex items-center justify-between border-t border-white/10 pt-4">
                  <span className="font-mono text-[9px] tracking-widest uppercase text-white/35">
                    Bling Company · Uruguay
                  </span>
                  {/* Con el panel a la vista, la versión y su chequeo viven ahí. */}
                  <button
                    type="button"
                    onClick={() => void revisarActualizaciones()}
                    disabled={buscando}
                    title="Buscar actualizaciones"
                    className="font-mono text-[9px] tracking-widest uppercase text-white/35 transition-colors hover:text-white/70 disabled:opacity-60 xl:hidden"
                  >
                    {buscando
                      ? "Buscando…"
                      : alDia
                        ? "Estás al día ✦"
                        : `v${version || "…"}`}
                  </button>
                </div>
              </div>

              {/* Columna derecha: cuenta + estado (sólo con ancho de sobra) */}
              <AccountPanel
                user={user}
                cargando={cargando}
                sinLeer={sinLeer}
                version={version}
                disponibles={totalDisponibles}
                total={servicios.length}
                update={update}
                alDia={alDia}
                buscando={buscando}
                onAbrirLogin={() => setLoginAbierto(true)}
                onBuscarActualizaciones={() => void revisarActualizaciones()}
                onVerNovedades={() => setToastVisible(true)}
              />
            </div>
          </div>
        </main>
      </div>

      {/* ── Aviso de nueva versión ── */}
      {update && toastVisible && (
        <div className="pointer-events-none fixed bottom-5 right-5 z-50">
          <UpdateToast
            update={update}
            progress={progress}
            downloaded={descargado}
            onDismiss={descartarAviso}
            onDownload={descargarActualizacion}
            onInstall={instalarActualizacion}
          />
        </div>
      )}

      {versionesDe?.licenseKey && (
        <VersionesDialog
          appKey={versionesDe.licenseKey}
          nombre={versionesDe.name}
          instalada={licencias.versionesInstaladas[versionesDe.licenseKey] ?? null}
          fijada={licencias.fijadas[versionesDe.licenseKey] ?? null}
          onInstalar={(version, ultima) => licencias.instalarVersion(versionesDe.licenseKey!, version, ultima)}
          onCerrar={() => setVersionesDe(null)}
        />
      )}

      {/* ── Login nativo ── */}
      {licencias.limiteEquipos && (
        <LimiteEquiposDialog
          limite={licencias.limiteEquipos.limite}
          equipos={licencias.limiteEquipos.equipos}
          onReemplazar={(id) => licencias.abrir(licencias.limiteEquipos!.key, id)}
          onCerrar={licencias.cerrarLimiteEquipos}
        />
      )}
      {loginAbierto && (
        <LoginDialog onCerrar={() => setLoginAbierto(false)} onLogin={login} />
      )}

      {/* ── Soporte: chat de tickets ── */}
      {soporteAbierto && (
        <SupportPanel
          userId={user?.id ?? null}
          onCerrar={() => setSoporteAbierto(false)}
        />
      )}

      {/* ── Panel de ajustes ── */}
      {ajustesAbiertos && (
        <SettingsPanel
          settings={settings}
          onSet={setAjuste}
          version={version}
          buscando={buscando}
          onBuscarActualizaciones={() => void revisarActualizaciones()}
          onBorrarRecientes={borrarRecientes}
          onCerrar={() => setAjustesAbiertos(false)}
          ultimoResultado={ultimoResultado}
        />
      )}
    </div>
  );
}

function SectionHeader({ label }: { label: string }) {
  return (
    <div className="flex items-center gap-3">
      <span className="font-mono text-[9px] tracking-widest uppercase text-white/40">
        {label}
      </span>
      <span className="h-px flex-1 bg-white/10" />
    </div>
  );
}
