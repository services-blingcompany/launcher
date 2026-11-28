"use strict";

const { contextBridge, ipcRenderer } = require("electron");

// API mínima y tipada hacia el renderer. Sin nodeIntegration: el renderer
// sólo puede pedir estas cosas.
contextBridge.exposeInMainWorld("bling", {
  openService: (service) => ipcRenderer.invoke("bling:open-service", service),
  openExternal: (url) => ipcRenderer.invoke("bling:open-external", url),
  minimize: () => ipcRenderer.send("bling:minimize"),
  close: () => ipcRenderer.send("bling:close"),

  // ── Recientes ──
  /** Ids de servicios abiertos por última vez, más reciente primero. */
  getRecents: () => ipcRenderer.invoke("bling:recents"),
  /** Registra un servicio como usado. Devuelve la lista ya actualizada. */
  addRecent: (id) => ipcRenderer.invoke("bling:recents-add", id),
  /** Vacía la lista de recientes. Devuelve la lista (vacía). */
  clearRecents: () => ipcRenderer.invoke("bling:recents-clear"),
  /** Veces que se abrió cada servicio ({ contable: 12 }). */
  getUsos: () => ipcRenderer.invoke("bling:usos"),

  // ── Ajustes ──
  getSettings: () => ipcRenderer.invoke("bling:settings-get"),
  /** Cambia un ajuste booleano. Devuelve los ajustes ya actualizados. */
  setSetting: (key, value) =>
    ipcRenderer.invoke("bling:settings-set", key, value),
  /** Manda el catálogo al proceso principal (para el menú de bandeja). */
  setCatalog: (servicios) => ipcRenderer.send("bling:set-catalog", servicios),
  /** Combinación del atajo global activo (null si no hay ninguno). */
  atajoGlobal: () => ipcRenderer.invoke("bling:atajo-global"),
  /** El proceso principal avisa cuando cambia un ajuste por su cuenta. */
  onSettingsChanged: (callback) => {
    const listener = (_event, ajustes) => callback(ajustes);
    ipcRenderer.on("bling:settings", listener);
    return () => ipcRenderer.removeListener("bling:settings", listener);
  },
  /** Servicio pedido desde afuera (jump list, --abrir=) y todavía sin abrir. */
  takePendingService: () => ipcRenderer.invoke("bling:servicio-pendiente"),
  /** App nativa pedida desde afuera (--abrir-app=) y todavía sin abrir. */
  takePendingApp: () => ipcRenderer.invoke("bling:app-pendiente"),
  /** Una app nativa ya instalada pide abrirse con ticket (launcher abierto). */
  onOpenApp: (callback) => {
    const listener = (_event, key) => callback(key);
    ipcRenderer.on("bling:abrir-app", listener);
    return () => ipcRenderer.removeListener("bling:abrir-app", listener);
  },
  /** El proceso principal pide abrir un servicio vía bandeja. */
  onOpenService: (callback) => {
    const listener = (_event, id) => callback(id);
    ipcRenderer.on("tray:open-service", listener);
    return () => ipcRenderer.removeListener("tray:open-service", listener);
  },

  // ── Sesión ──
  /** Perfil de la sesión activa, o null si no hay nadie logueado. */
  authStatus: () => ipcRenderer.invoke("auth:status"),
  /** Login nativo. Devuelve { ok, user?, error?, necesitaVerificar? }. */
  authLogin: (credenciales) => ipcRenderer.invoke("auth:login", credenciales),
  /** Login con Google en el navegador del sistema. */
  authGoogleSistema: () => ipcRenderer.invoke("auth:google-sistema"),
  /** Entra con la sesión de Bling ya abierta en el navegador del sistema. */
  authNavegador: () => ipcRenderer.invoke("auth:navegador"),
  /** Cierra sesión en el backend y borra las cookies del jar compartido. */
  authLogout: () => ipcRenderer.invoke("auth:logout"),
  /** Contador de notificaciones sin leer (0 sin sesión). */
  authNotifications: () => ipcRenderer.invoke("auth:notifications"),
  /** Últimas notificaciones, para el panel del launcher. */
  authNotificationsList: () => ipcRenderer.invoke("auth:notifications-list"),
  /** Marca una notificación (id) o todas (null) como leídas. */
  authNotificationsRead: (id) => ipcRenderer.invoke("auth:notifications-read", id ?? null),
  /** El main pide abrir el panel de notificaciones (clic en el aviso de Windows). */
  onAbrirNotificaciones: (callback) => {
    const listener = () => callback();
    ipcRenderer.on("bling:abrir-notificaciones", listener);
    return () => ipcRenderer.removeListener("bling:abrir-notificaciones", listener);
  },
  /**
   * Le cuenta al main las notificaciones sin leer: con eso decide si hay
   * que mostrar un aviso nativo y marcar el icono de la barra de tareas.
   */
  reportNotifications: (conteo) =>
    ipcRenderer.send("bling:notificaciones", conteo),
  /** El main avisa cuando la sesión cambia (login, expiración o cierre). */
  onAuthChanged: (callback) => {
    const listener = (_event, user) => callback(user);
    ipcRenderer.on("auth:changed", listener);
    return () => ipcRenderer.removeListener("auth:changed", listener);
  },

  // ── Licencias de apps ──
  /** Catálogo remoto con los flags de licencia del usuario ({ ok, apps?, codigo? }). */
  licenciasCatalogo: () => ipcRenderer.invoke("licencias:catalogo"),
  /** Baja el binario de una app (URL firmada + verificación sha256). */
  licenciasDescargar: (key, version) => ipcRenderer.invoke("licencias:descargar", key, version),
  licenciasVersiones: (key) => ipcRenderer.invoke("licencias:versiones", key),
  licenciasFijada: (key) => ipcRenderer.invoke("licencias:fijada", key),
  licenciasFijar: (key, version) => ipcRenderer.invoke("licencias:fijar", key, version),
  /** Versión descargada en disco de una app ({ version, archivo } o null). */
  licenciasInstalado: (key) => ipcRenderer.invoke("licencias:instalado", key),
  /** Instala la app descargada y espera a que termine ({ ok, codigo?, abrir? }). */
  licenciasInstalar: (key) => ipcRenderer.invoke("licencias:instalar", key),
  /** Abre la app nativa instalada con su ticket de licencia. */
  licenciasAbrir: (key, reemplazar) => ipcRenderer.invoke("licencias:abrir", key, reemplazar),
  /** ¿Está el ejecutable nativo de la app en la PC? */
  licenciasEjecutable: (key) => ipcRenderer.invoke("licencias:ejecutable", key),
  /** Versión de la app nativa instalada (registro de Windows), o null. */
  licenciasVersionInstalada: (key) => ipcRenderer.invoke("licencias:version-instalada", key),
  /** Progreso de descarga de apps (push del proceso principal). */
  onLicenciaProgreso: (callback) => {
    const listener = (_event, payload) => callback(payload);
    ipcRenderer.on("licencias:progreso", listener);
    return () => ipcRenderer.removeListener("licencias:progreso", listener);
  },
  /** El main avisa que el exe nativo de la app apareció en la PC. */
  onLicenciaEjecutable: (callback) => {
    const listener = (_event, payload) => callback(payload);
    ipcRenderer.on("licencias:ejecutable", listener);
    return () => ipcRenderer.removeListener("licencias:ejecutable", listener);
  },

  // ── Soporte (chat de tickets) ──
  /** Tickets de soporte del usuario ({ ok, tickets?, codigo?, detalle? }). */
  soporteLista: () => ipcRenderer.invoke("soporte:lista"),
  /** Conversación de un ticket ({ ok, mensajes?, ... }), más nuevo primero. */
  soporteMensajes: (chatId) => ipcRenderer.invoke("soporte:mensajes", chatId),
  /** Abre un ticket con el primer mensaje (+ capturas ya subidas). */
  soporteNuevo: (payload) => ipcRenderer.invoke("soporte:nuevo", payload),
  /** Responde en la conversación de un ticket. */
  soporteResponder: (payload) => ipcRenderer.invoke("soporte:responder", payload),
  /** Edita un mensaje propio (queda marcado «editado» con la hora). */
  soporteEditar: (payload) => ipcRenderer.invoke("soporte:editar", payload),
  /** Cierra el ticket (el estado se deriva del chat). */
  soporteCerrar: (chatId) => ipcRenderer.invoke("soporte:cerrar", chatId),
  /** Reabre un ticket cerrado. */
  soporteReabrir: (chatId) => ipcRenderer.invoke("soporte:reabrir", chatId),
  /** Sube UNA captura (el backend la convierte a AVIF). */
  soporteSubir: (archivo) => ipcRenderer.invoke("soporte:subir", archivo),
  /** Baja una captura de /uploads como data URL (por el reto de Cloudflare). */
  soporteImagen: (url) => ipcRenderer.invoke("soporte:imagen", url),
  /** Set esencial de datos del equipo (para el bloque opcional). */
  soporteDatosEquipo: () => ipcRenderer.invoke("soporte:datos-equipo"),
  /** Manda la información del sistema que pidió el equipo de Bling. */
  soporteDiagnostico: (ticketId) => ipcRenderer.invoke("soporte:diagnostico", ticketId),

  // ── Diagnóstico ──
  /** Reporte de entorno y últimas líneas del registro, sin datos de la cuenta. */
  getDiagnostics: () => ipcRenderer.invoke("bling:diagnostico"),
  /** Guarda el reporte como .txt. Devuelve la ruta elegida, o null. */
  saveDiagnostics: (texto) =>
    ipcRenderer.invoke("bling:diagnostico-guardar", texto),
  /** Abre la carpeta del registro en el explorador. */
  openLogsFolder: () => ipcRenderer.invoke("bling:diagnostico-carpeta"),

  // ── Actualizaciones ──
  appVersion: () => ipcRenderer.invoke("bling:app-version"),
  checkForUpdates: () => ipcRenderer.invoke("update:check"),
  dismissUpdate: (version) => ipcRenderer.send("update:dismiss", version),
  openUpdateLink: (url) => ipcRenderer.invoke("update:open", url),
  /** Descarga la versión disponible (no instala todavía). */
  downloadUpdate: () => ipcRenderer.invoke("update:download"),
  /** Cierra la app y lanza el instalador ya descargado. */
  installUpdate: () => ipcRenderer.send("update:install"),
  /** Suscripción al aviso push que emite el main al encontrar versión. */
  onUpdateAvailable: (callback) => {
    const listener = (_event, payload) => callback(payload);
    ipcRenderer.on("update:available", listener);
    return () => ipcRenderer.removeListener("update:available", listener);
  },
  /** Progreso de descarga (null cuando no hay descarga en curso). */
  onUpdateProgress: (callback) => {
    const listener = (_event, payload) => callback(payload);
    ipcRenderer.on("update:progress", listener);
    return () => ipcRenderer.removeListener("update:progress", listener);
  },
  /** La versión nueva ya bajó y está lista para instalar. */
  onUpdateDownloaded: (callback) => {
    const listener = (_event, payload) => callback(payload);
    ipcRenderer.on("update:downloaded", listener);
    return () => ipcRenderer.removeListener("update:downloaded", listener);
  },
});
