"use strict";

/**
 * Pedido a la API con la sesión del launcher, para correr DENTRO de la página
 * puente (se inyecta como texto: no puede usar nada de afuera de la función).
 *
 * El access token dura una hora: ante un 401 se renueva con la cookie
 * refresh_token y se repite el pedido una vez. La renovación es UNA para toda
 * la página: al arrancar se piden varias cosas juntas y el backend rota el
 * refresh token, así que con dos renovaciones a la vez una fallaba y su
 * pedido se daba por "sin sesión".
 */
async function pedirConSesion(ruta, opciones = {}) {
  const pedir = (token) =>
    fetch(ruta, {
      ...opciones,
      credentials: "include",
      cache: "no-store",
      headers: { ...opciones.headers, ...(token ? { Authorization: "Bearer " + token } : {}) },
    });

  const usado = localStorage.getItem("access_token");
  const res = await pedir(usado);
  if (res.status !== 401) return res;

  // Otro pedido ya renovó mientras éste viajaba: alcanza con repetirlo.
  const actual = localStorage.getItem("access_token");
  if (actual && actual !== usado) return pedir(actual);

  if (!window.__blingRenovacion) {
    window.__blingRenovacion = (async () => {
      try {
        const ref = await fetch("/api/auth/refresh", { method: "POST", credentials: "include" });
        const datos = ref.ok ? await ref.json().catch(() => ({})) : {};
        if (!datos.access_token) return null;
        localStorage.setItem("access_token", datos.access_token);
        return datos.access_token;
      } catch {
        return null;
      } finally {
        window.__blingRenovacion = null;
      }
    })();
  }
  const nuevo = await window.__blingRenovacion;
  return nuevo ? pedir(nuevo) : res;
}

/** El código de la función, para pegarlo al principio de una expresión. */
module.exports = { PEDIR_CON_SESION: `const pedirConSesion = ${pedirConSesion.toString()};` };
