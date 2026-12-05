// src/services/authService.js
//
// Servicio de autenticación (HU-1) conectado a la API REST (/usuarios).
// Mantiene exactamente las mismas firmas y estructura de errores que esperaba
// AuthProvider y los formularios del frontend.

import api from './api';
import {
  INSTITUTIONAL_DOMAIN,
  isBlank,
  isInstitutionalEmail,
  isPasswordValid,
  isValidEmail,
  PASSWORD_REQUIREMENTS_TEXT,
} from '../utils/validators';

/* ------------------------------ Configuración ----------------------------- */

export const MAX_INTENTOS_LOGIN = 5;
const SESSION_KEY = 'app_session';

export const ROLES = { estudiante: 'estudiante', encargado: 'encargado' };
export const ESTADOS = {
  activo: 'activo',
  pendiente: 'pendiente',
  inactivo: 'inactivo',
};

/* -------------------------------- Utilidades ------------------------------ */

const crearError = (message, extra = {}) =>
  Object.assign(new Error(message), extra);

const errorValidacion = (campos) =>
  crearError('Revisa los campos marcados.', { code: 'VALIDACION', campos });

const normalizarCorreo = (correo) => String(correo ?? '').trim().toLowerCase();

const leerJSON = (storage, key, fallback) => {
  try {
    const raw = storage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
};

const escribirJSONOFallar = (storage, key, value) => {
  try {
    storage.setItem(key, JSON.stringify(value));
  } catch {
    throw crearError('No se pudo guardar la sesión en el navegador.', { code: 'ERROR_GUARDADO' });
  }
};

const borrar = (storage, key) => {
  try {
    storage.removeItem(key);
  } catch {
    /* nada que hacer */
  }
};

/* ---------------------------------- Sesión -------------------------------- */

const guardarSesion = (id, recordar) => {
  borrar(localStorage, SESSION_KEY);
  borrar(sessionStorage, SESSION_KEY);
  escribirJSONOFallar(recordar ? localStorage : sessionStorage, SESSION_KEY, {
    id: Number(id),
  });
};

const limpiarSesion = () => {
  borrar(localStorage, SESSION_KEY);
  borrar(sessionStorage, SESSION_KEY);
};

export const obtenerSesionActual = async () => {
  const sesion =
    leerJSON(sessionStorage, SESSION_KEY, null) ??
    leerJSON(localStorage, SESSION_KEY, null);
  if (!sesion?.id) return null;

  try {
    const { usuario } = await api.get(`/usuarios/${sesion.id}`);
    if (!usuario || usuario.estado !== ESTADOS.activo) {
      limpiarSesion();
      return null;
    }
    return usuario;
  } catch {
    limpiarSesion();
    return null;
  }
};

export const logout = async () => {
  limpiarSesion();
};

/* ---------------------------------- Login --------------------------------- */

export const login = async (correo, contrasena, recordar = false) => {
  const campos = {};
  if (isBlank(correo)) campos.correo = 'Ingresa tu correo institucional.';
  if (isBlank(contrasena)) campos.contrasena = 'Ingresa tu contraseña.';
  if (Object.keys(campos).length > 0) throw errorValidacion(campos);

  const { usuario } = await api.post('/usuarios/login', {
    correo: normalizarCorreo(correo),
    contrasena,
  });

  guardarSesion(usuario.id, Boolean(recordar));
  return usuario;
};

/* --------------------------------- Registro ------------------------------- */

const validarRegistro = (datos) => {
  const campos = {};

  if (isBlank(datos.nombres)) campos.nombres = 'Ingresa tus nombres.';
  if (isBlank(datos.apellidos)) campos.apellidos = 'Ingresa tus apellidos.';

  if (isBlank(datos.correo)) {
    campos.correo = 'Ingresa tu correo institucional.';
  } else if (!isValidEmail(datos.correo)) {
    campos.correo = 'Ingresa un correo válido.';
  } else if (!isInstitutionalEmail(datos.correo)) {
    campos.correo = `El correo debe terminar en ${INSTITUTIONAL_DOMAIN}`;
  }

  if (!isPasswordValid(datos.contrasena)) campos.contrasena = PASSWORD_REQUIREMENTS_TEXT;

  if (datos.rol === ROLES.estudiante) {
    if (isBlank(datos.carrera)) campos.carrera = 'Selecciona tu carrera.';
    const ciclo = Number(datos.ciclo);
    if (!Number.isInteger(ciclo) || ciclo < 1 || ciclo > 10) campos.ciclo = 'Selecciona tu ciclo.';
  } else if (datos.rol === ROLES.encargado) {
    if (!datos.sedeAsignadaId) campos.sedeAsignadaId = 'Selecciona la sede asignada.';
  } else {
    throw crearError('Tipo de cuenta no válido.', { code: 'ROL_INVALIDO' });
  }

  if (Object.keys(campos).length > 0) throw errorValidacion(campos);
};

export const registro = async (datos) => {
  validarRegistro(datos);

  const esEstudiante = datos.rol === ROLES.estudiante;
  const payload = {
    nombres: datos.nombres.trim(),
    apellidos: datos.apellidos.trim(),
    correo: normalizarCorreo(datos.correo),
    contrasena: datos.contrasena,
    rol: datos.rol,
    carrera: esEstudiante ? datos.carrera.trim() : null,
    ciclo: esEstudiante ? Number(datos.ciclo) : null,
    sedeAsignadaId: esEstudiante ? null : Number(datos.sedeAsignadaId),
  };

  const { usuario } = await api.post('/usuarios', payload);
  return usuario;
};

/* --------------------------------- Perfil --------------------------------- */

export const actualizarPerfil = async (id, nuevosDatos) => {
  const cambios = {};
  const campos = {};

  if ('nombres' in nuevosDatos) {
    if (isBlank(nuevosDatos.nombres)) campos.nombres = 'Ingresa tus nombres.';
    else cambios.nombres = nuevosDatos.nombres.trim();
  }
  if ('apellidos' in nuevosDatos) {
    if (isBlank(nuevosDatos.apellidos)) campos.apellidos = 'Ingresa tus apellidos.';
    else cambios.apellidos = nuevosDatos.apellidos.trim();
  }
  if ('carrera' in nuevosDatos && nuevosDatos.carrera !== null) {
    if (isBlank(nuevosDatos.carrera)) campos.carrera = 'Selecciona tu carrera.';
    else cambios.carrera = nuevosDatos.carrera.trim();
  }
  if ('ciclo' in nuevosDatos && nuevosDatos.ciclo !== null) {
    const ciclo = Number(nuevosDatos.ciclo);
    if (!Number.isInteger(ciclo) || ciclo < 1 || ciclo > 10) campos.ciclo = 'Selecciona tu ciclo.';
    else cambios.ciclo = ciclo;
  }

  if (Object.keys(campos).length > 0) throw errorValidacion(campos);

  const { usuario } = await api.put(`/usuarios/${id}`, cambios);
  return usuario;
};

/* ---------------------------- Cambio de contraseña ------------------------ */

export const cambiarContrasena = async (id, contrasenaActual, contrasenaNueva) => {
  const campos = {};
  if (isBlank(contrasenaActual)) campos.contrasenaActual = 'Ingresa tu contraseña actual.';
  if (!isPasswordValid(contrasenaNueva)) {
    campos.contrasenaNueva = PASSWORD_REQUIREMENTS_TEXT;
  } else if (contrasenaNueva === contrasenaActual) {
    campos.contrasenaNueva = 'La nueva contraseña debe ser distinta de la actual.';
  }
  if (Object.keys(campos).length > 0) throw errorValidacion(campos);

  await api.put(`/usuarios/${id}/contrasena`, {
    contrasenaActual,
    contrasenaNueva,
  });
};

/* ------------------------- Recuperación de contraseña --------------------- */

export const solicitarRecuperacion = async (correo) => {
  if (isBlank(correo)) throw errorValidacion({ correo: 'Ingresa tu correo institucional.' });
  if (!isValidEmail(correo)) throw errorValidacion({ correo: 'Ingresa un correo válido.' });

  const correoNormalizado = normalizarCorreo(correo);
  const data = await api.post('/usuarios/recuperacion', { correo: correoNormalizado });

  return {
    correo: correoNormalizado,
    enviado: true,
    token: data.token ?? null,
    expiraEn: data.expiraEn ?? null,
  };
};

export const verificarTokenRecuperacion = async (token) => {
  return await api.get(`/usuarios/recuperacion/${token}`);
};

export const restablecerContrasena = async (token, contrasenaNueva) => {
  if (!isPasswordValid(contrasenaNueva)) {
    throw errorValidacion({ contrasenaNueva: PASSWORD_REQUIREMENTS_TEXT });
  }

  await api.put(`/usuarios/recuperacion/${token}`, { contrasenaNueva });
};