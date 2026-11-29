/**
 * API que expone electron/preload.cjs vía contextBridge.
 * El renderer sólo puede hacer estas cosas.
 */
export type BlingServiceRequest = {
  id: string;
  url: string;
  title: string;
};

/** Versión nueva disponible, tal como la arma el proceso principal. */
export type UpdateInfo = {
  version: string;
  notes: string;
  url: string;
  page: string;
};

export type UpdateCheckResult = {
  status: "available" | "up-to-date";
  current: string;
  update: UpdateInfo | null;
  dismissed: boolean;
  progress: UpdateProgress | null;
  downloaded: boolean;
};

/** Progreso de descarga de la actualización. */
export type UpdateProgress = {
  percent: number;
  transferred: number;
  total: number;
  bytesPerSecond: number;
};

/** Ajustes persistidos por el proceso principal. */
export type Settings = {
  abrirAlIniciar: boolean;
  minimizarBandeja: boolean;
  descargarActualizaciones: boolean;
  /** Aviso nativo de Windows cuando llegan notificaciones nuevas. */
  avisosEscritorio: boolean;
  /** Atajo global que trae el launcher al frente desde cualquier aplicación. */
  atajoGlobal: boolean;
  /** Nivel de zoom del renderer (1.2^zoom; 0 = 100 %). */
  zoom: number;
};

/** Entrada mínima del catálogo que el renderer manda a la bandeja. */
export type CatalogEntry = { id: string; name: string };

/** Perfil de persona, tal como lo devuelve /api/auth/me. */
export type BlingPersona = {
  nombre: string;
  apellido?: string | null;
  alias?: string | null;
  avatar_url?: string | null;
  bio?: string | null;
};

/** Perfil de empresa, tal como lo devuelve /api/auth/me. */
export type BlingEmpresa = {
  nombre_comercial: string;
  nombre_legal?: string;
  alias?: string | null;
  avatar_url?: string | null;
};

/** Sesión activa de Bling (la fuente es el backend, no el renderer). */
export type BlingUser = {
  id: number;
  number?: number;
  email: string;
  account_type: "PERSONA" | "EMPRESA" | "STAFF" | string;
  role: string;
  is_verified: boolean;
  is_active: boolean;
  /** Avatar del perfil (lo devuelve el login con Google/redes). */
  avatar_url?: string | null;
  persona?: BlingPersona | null;
  empresa?: BlingEmpresa | null;
};

/** Respuesta del login nativo: ok con perfil, o error mostrable. */
export type AuthLoginResult = {
  ok: boolean;
  user?: BlingUser | null;
  error?: string;
  necesitaVerificar?: boolean;
};

/** Una notificación, como la muestra el panel del launcher. */
export type NotificacionBling = {
  id: number;
  tipo: string;
  titulo: string;
  cuerpo: string | null;
  leida: boolean;
  /** ISO del backend. */
  fecha: string;
};

export type NotificacionesLista =
  | { ok: true; notificaciones: NotificacionBling[] }
  | { ok: false; codigo: string };

/** Contador de notificaciones sin leer. */
export type NotificationsCount = { count: number; autenticado: boolean };

/** App del catálogo remoto de licencias (GET /api/v1/licenses). */
export type LicenciaApp = {
  key: string;
  name: string;
  description: string;
  requiredTier: string;
  webUrl: string | null;
  hasAccess: boolean;
  /** Última versión activa por plataforma ({"win-x64": "1.2.0"}). */
  versions: Record<string, string>;
  /** Fin del acceso (ISO) o null si no vence o no se conoce. */
  accesoHasta?: string | null;
  enPrueba?: boolean;
  pruebaDias?: number;
};

/** Respuesta del catálogo de licencias desde el proceso principal. */
export type LicenciasCatalogoResult = {
  ok: boolean;
  apps?: LicenciaApp[];
  plataforma?: string;
  /** Motivo cuando ok=false: sin-sesion | sin-conexion | servidor | ... */
  codigo?: string;
};

/** Resultado de pedir la descarga de una app. */
export type LicenciaVersion = {
  version: string;
  /** ISO de cuándo se publicó. */
  publicada: string | null;
  notas: string | null;
  ultima: boolean;
};

export type LicenciaVersionesResult = {
  ok: boolean;
  versiones?: LicenciaVersion[];
  codigo?: string;
};

export type LicenciaDescargaResult = {
  ok: boolean;
  key?: string;
  version?: string;
  archivo?: string;
  /** sin-sesion | sin-licencia | sin-version | sin-descargas | servidor | red | integridad | en-curso */
  codigo?: string;
};

/** Progreso de descarga de una app (push del proceso principal). */
export type LicenciaProgreso = {
  key: string;
  transferidos: number;
  total: number;
  listo?: boolean;
};

/** App descargada en disco, lista para instalar. */
export type LicenciaInstalada = { version: string; archivo: string };

/** Resultado de instalar la app descargada (el main espera a que termine). */
export type LicenciaInstalarResult = {
  ok: boolean;
  /** no-descargada | instalando | cancelada | instalacion */
  codigo?: string;
  /** Terminó y el exe está en la PC: la UI la abre con su ticket. */
  abrir?: boolean;
};

/** Equipo de la persona (límite de equipos por plan). */
export type EquipoCuenta = {
  id: number;
  nombre: string;
  tipo: string;
  plataforma: string | null;
  ultimoUso: string;
  creadoEn: string;
  esEste: boolean;
};

/** Resultado de abrir la app nativa con su ticket de licencia. */
export type LicenciaAbrirResult = {
  ok: boolean;
  /** no-instalada | sin-sesion | sin-licencia | sin-version | servidor | red | limite-equipos */
  codigo?: string;
  /** Con limite-equipos: cuántos permite el plan y cuáles están en uso. */
  limite?: number;
  equipos?: EquipoCuenta[];
};

/** Credenciales del formulario nativo. */
export type AuthCredentials = {
  email: string;
  password: string;
  rememberMe?: boolean;
};

// ── Soporte (chat de tickets) ──

/** Ticket de soporte (GET/POST /api/v1/tickets). */
export type SoporteTicket = {
  id: number;
  /** El ID visible, ej. "BLING-0007". */
  ticket_number: string;
  /** "support" es el chat directo; los tipos viejos son del FeedbackModal. */
  type: "report" | "suggestion" | "bug" | "other" | "support" | string;
  title: string;
  description: string;
  status: "open" | "in_progress" | "resolved" | "closed" | string;
  /** Chat asociado: de ahí salen los mensajes; su estado manda sobre el ticket. */
  chat_id: number | null;
  created_at: string;
  updated_at: string;
};

/** Adjunto de un mensaje (el endpoint de upload ya devuelve AVIF). */
export type SoporteAdjunto = {
  url: string;
  filename: string;
  type: string;
  size: number;
};

/** Mensaje de la conversación de un ticket. */
export type SoporteMensaje = {
  id: number;
  chat_id: number;
  sender_id: number | null;
  content: string;
  attachments: SoporteAdjunto[] | null;
  is_deleted: boolean;
  created_at: string;
  sender_name?: string | null;
  sender_avatar?: string | null;
  is_edited?: boolean;
  edited_at?: string | null;
};

/** Fallo común de cualquier acción de soporte (el detalle suele venir del backend). */
export type SoporteFallo = {
  ok: false;
  /** sin-sesion | sin-licencia | tope | sin-conexion | servidor | capturas | error */
  codigo: string;
  detalle: string | null;
};

export type SoporteListaResult = { ok: true; tickets: SoporteTicket[] } | SoporteFallo;
export type SoporteMensajesResult =
  | { ok: true; mensajes: SoporteMensaje[] }
  | SoporteFallo;
export type SoporteNuevoResult = { ok: true; ticket: SoporteTicket } | SoporteFallo;
export type SoporteResponderResult =
  | { ok: true; mensaje: SoporteMensaje }
  | SoporteFallo;
export type SoporteSubirResult =
  | { ok: true; adjunto: SoporteAdjunto }
  | SoporteFallo;
export type SoporteImagenResult =
  | { ok: true; dataUrl: string }
  | SoporteFallo;
export type SoporteAccionResult = { ok: true } | SoporteFallo;

interface BlingApi {
  openService(service: BlingServiceRequest): Promise<boolean>;
  openExternal(url: string): Promise<void>;
  minimize(): void;
  close(): void;

  /** Ids de servicios usados por última vez, más reciente primero. */
  getRecents(): Promise<string[]>;
  addRecent(id: string): Promise<string[]>;
  clearRecents(): Promise<string[]>;
  /** Veces que se abrió cada servicio, por id. */
  getUsos(): Promise<Record<string, number>>;

  /** Ajustes actuales. */
  getSettings(): Promise<Settings>;
  setSetting<K extends keyof Settings>(
    key: K,
    value: Settings[K],
  ): Promise<Settings>;
  setCatalog(servicios: CatalogEntry[]): void;
  /** El main avisa cuando cambia un ajuste por su cuenta (zoom con Ctrl +/-). */
  onSettingsChanged(callback: (settings: Settings) => void): () => void;
  /**
   * Combinación del atajo global que quedó registrada, o null si está apagado
   * o si otra aplicación ya usaba las combinaciones probadas.
   */
  atajoGlobal(): Promise<string | null>;
  /** Servicio pedido desde afuera (jump list, --abrir=) y todavía sin abrir. */
  takePendingService(): Promise<string | null>;
  onOpenService(callback: (id: string) => void): () => void;
  /** App nativa pedida desde afuera (--abrir-app=contable) y todavía sin abrir. */
  takePendingApp(): Promise<string | null>;
  /** Una app nativa pide abrirse con ticket mientras el launcher ya está abierto. */
  onOpenApp(callback: (key: string) => void): () => void;

  // ── Sesión ──
  /** Perfil de la sesión activa, o null si no hay nadie logueado. */
  authStatus(): Promise<BlingUser | null>;
  /** Login nativo contra bling.uy; las cookies quedan en el jar compartido. */
  authLogin(credenciales: AuthCredentials): Promise<AuthLoginResult>;
  /** Login con Google en el navegador del sistema (usa la cuenta ya abierta). */
  authGoogleSistema(): Promise<AuthLoginResult>;
  /** Entra con la sesión de Bling ya abierta en el navegador del sistema. */
  authNavegador(): Promise<AuthLoginResult>;
  /** Cierra sesión en el backend y borra las cookies locales. */
  authLogout(): Promise<boolean>;
  /** Notificaciones sin leer del usuario logueado. */
  authNotifications(): Promise<NotificationsCount>;
  /** Últimas notificaciones del usuario, para el panel. */
  authNotificationsList(): Promise<NotificacionesLista>;
  /** Marca una (id) o todas (null) como leídas. */
  authNotificationsRead(id: number | null): Promise<boolean>;
  /** El main pide abrir el panel (clic en el aviso nativo). */
  onAbrirNotificaciones(callback: () => void): () => void;
  /** Informa al main el contador: avisos nativos y globito de la barra. */
  reportNotifications(conteo: number): void;
  /** Aviso push del main cuando la sesión cambia. */
  onAuthChanged(callback: (user: BlingUser | null) => void): () => void;

  // ── Licencias de apps ──
  /** Catálogo remoto con los flags de licencia del usuario de la sesión. */
  licenciasCatalogo(): Promise<LicenciasCatalogoResult>;
  /** Baja el binario de una app (URL firmada + verificación sha256); con `version`, una anterior. */
  licenciasDescargar(key: string, version?: string): Promise<LicenciaDescargaResult>;
  /** Versiones publicadas que se pueden instalar (la última primero). */
  licenciasVersiones(key: string): Promise<LicenciaVersionesResult>;
  /** Versión elegida a mano (no se ofrece actualizar), o null. */
  licenciasFijada(key: string): Promise<string | null>;
  /** Fija una versión elegida a mano, o la suelta con null. */
  licenciasFijar(key: string, version: string | null): Promise<boolean>;
  /** Versión descargada en disco de una app, o null. */
  licenciasInstalado(key: string): Promise<LicenciaInstalada | null>;
  /** Instala la app descargada (pasivo; sin desinstalar si es actualización) y espera el fin. */
  licenciasInstalar(key: string): Promise<LicenciaInstalarResult>;
  /** Abre la app nativa instalada con su ticket de licencia. */
  /** reemplazar: id del equipo a liberar para abrir en éste. */
  licenciasAbrir(key: string, reemplazar?: number): Promise<LicenciaAbrirResult>;
  /** ¿Está el ejecutable nativo de la app instalado en la PC? */
  licenciasEjecutable(key: string): Promise<boolean>;
  /** Versión de la app nativa instalada (la del instalador), o null. */
  licenciasVersionInstalada(key: string): Promise<string | null>;
  /** Progreso de descarga de apps (push del proceso principal). */
  onLicenciaProgreso(
    callback: (progreso: LicenciaProgreso | null) => void,
  ): () => void;
  /** Push del main: el exe nativo de la app apareció en la PC. */
  onLicenciaEjecutable(
    callback: (aviso: { key: string; presente: boolean } | null) => void,
  ): () => void;

  // ── Soporte (chat de tickets) ──
  /** Tickets de soporte del usuario. */
  soporteLista(): Promise<SoporteListaResult>;
  /** Conversación de un ticket, más nuevo primero (la UI la da vuelta). */
  soporteMensajes(chatId: number): Promise<SoporteMensajesResult>;
  /** Abre un ticket con el primer mensaje; el título lo deriva el backend. */
  soporteNuevo(payload: {
    mensaje: string;
    /** Consulta o problema (por defecto) o una sugerencia. */
    tipo?: "support" | "suggestion";
    /** Bloque de datos del equipo si el usuario ofreció compartirlos. */
    datosEquipo?: string | null;
    /** Hasta 4 capturas ya subidas con soporteSubir. */
    capturas?: SoporteAdjunto[];
  }): Promise<SoporteNuevoResult>;
  /** Responde en la conversación de un ticket. */
  soporteResponder(payload: {
    chatId: number;
    contenido: string;
    capturas?: SoporteAdjunto[];
  }): Promise<SoporteResponderResult>;
  /** Edita un mensaje propio (queda marcado «editado» con la hora). */
  soporteEditar(payload: { mensajeId: number; contenido: string }): Promise<SoporteAccionResult>;
  /** Cierra el ticket (el estado se deriva del chat). */
  soporteCerrar(chatId: number): Promise<SoporteAccionResult>;
  /** Reabre un ticket resuelto (uno cerrado es definitivo). */
  soporteReabrir(chatId: number): Promise<SoporteAccionResult>;
  /** Sube UNA captura (bytes comprimidos en base64) y devuelve su adjunto. */
  soporteSubir(archivo: {
    nombre: string;
    tipo: string;
    base64: string;
  }): Promise<SoporteSubirResult>;
  /** Baja una captura de /uploads como data URL (para poder mostrarla). */
  soporteImagen(url: string): Promise<SoporteImagenResult>;
  /** Set esencial de datos del equipo, ya armado por el proceso principal. */
  soporteDatosEquipo(): Promise<string>;
  /** Manda la información del sistema que pidió el equipo de Bling. */
  soporteDiagnostico(ticketId: number): Promise<SoporteAccionResult>;

  // ── Diagnóstico ──
  /** Reporte de entorno y últimas líneas del registro, sin datos de la cuenta. */
  getDiagnostics(): Promise<string>;
  /** Guarda el reporte como .txt. Devuelve la ruta elegida, o null. */
  saveDiagnostics(texto: string): Promise<string | null>;
  /** Abre la carpeta del registro en el explorador. */
  openLogsFolder(): Promise<string | null>;

  appVersion(): Promise<string>;
  checkForUpdates(): Promise<UpdateCheckResult>;
  dismissUpdate(version: string): void;
  openUpdateLink(url: string): Promise<void>;
  downloadUpdate(): Promise<UpdateCheckResult>;
  installUpdate(): void;
  onUpdateAvailable(
    callback: (update: UpdateInfo) => void,
  ): () => void;
  onUpdateProgress(
    callback: (progress: UpdateProgress | null) => void,
  ): () => void;
  onUpdateDownloaded(
    callback: (update: UpdateInfo) => void,
  ): () => void;
}

declare global {
  interface Window {
    bling: BlingApi;
  }
}

export {};
