// src/services/api.js
//
// Puerta de entrada al API REST (como api.js de la práctica del profesor).
// Cada servicio deja de usar storageService (localStorage) y pide los datos por aquí.
//
// Por defecto apunta al API desplegado en Vercel (como base.js en la clase de despliegue),
// así la web publicada funciona aunque no se configure ninguna variable.
// Para trabajar con tu backend local, crea un archivo .env.local con
// VITE_API_URL=http://localhost:3005 (no se sube a GitHub).
//
// Si el API responde con error, lanza un Error con el `message` del backend y además
// `status`, `code` y `campos` (ver "Capas y errores" en el README del API), así los
// formularios pueden seguir marcando cada campo como hoy.

const API_DESPLEGADO = 'https://proyecto-programa-web-2026-2-api.vercel.app';
const BASE_URL = (import.meta.env.VITE_API_URL || API_DESPLEGADO).replace(/\/$/, '');

const request = async (method, path, body) => {
  const headers = { 'Content-Type': 'application/json' };

  let res;
  try {
    res = await fetch(`${BASE_URL}${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw Object.assign(new Error('No se pudo conectar con el servidor. Inténtalo otra vez.'), {
      code: 'SIN_CONEXION',
    });
  }

  let data = null;
  const text = await res.text();
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = null;
    }
  }

  if (!res.ok) {
    throw Object.assign(new Error(data?.message || `HTTP ${res.status}`), {
      status: res.status,
      code: data?.code ?? null,
      campos: data?.campos ?? null,
    });
  }

  return data;
};

const api = {
  get: (path) => request('GET', path),
  post: (path, body) => request('POST', path, body),
  put: (path, body) => request('PUT', path, body),
  patch: (path, body) => request('PATCH', path, body),
  delete: (path) => request('DELETE', path),
};

export default api;
