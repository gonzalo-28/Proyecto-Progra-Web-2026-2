// src/services/operationApi.js
//
// Piezas INTERNAS que comparten los servicios de la HU-5 (operationService y
// blockService) para hablar con el API. Los componentes NO importan este archivo.

import api from './api';
import { getStoredData } from './storageService';
import { formatTime } from '../utils/tolerance';

const esNumero = (valor) => /^\d+$/.test(String(valor ?? ''));

/** Arma "?a=1&b=2" con los valores que no están vacíos. */
export function aQuery(params) {
  const query = new URLSearchParams();
  Object.entries(params).forEach(([clave, valor]) => {
    if (valor !== undefined && valor !== null && valor !== '') query.append(clave, valor);
  });
  const texto = query.toString();
  return texto ? `?${texto}` : '';
}

/**
 * El API identifica la sede por su id numérico (1). Mientras el login (HU-1) siga
 * en localStorage, la sesión trae el código de la primera entrega ('sede_central'):
 * con una sola sede, eso equivale a no filtrar (igual que hace la HU-3).
 */
export const sedeParaApi = (sedeId) => (esNumero(sedeId) ? Number(sedeId) : undefined);

const idsEncargado = new Map(); // 'usr_201' → 2 (para no preguntar en cada acción)

/**
 * Id numérico del encargado para el API.
 * PUENTE TEMPORAL: mientras el login (HU-1) siga en localStorage, el usuario en
 * sesión tiene un id de texto ('usr_201'). Se toma su correo y se pide al API su
 * id real (GET /operacion/encargados?correo=…). Cuando el login use el API, el
 * usuario ya tendrá su id numérico y se devuelve tal cual.
 */
export async function encargadoParaApi(encargadoId) {
  if (esNumero(encargadoId)) return Number(encargadoId);
  if (idsEncargado.has(encargadoId)) return idsEncargado.get(encargadoId);

  const usuario = (getStoredData().usuarios ?? []).find((u) => String(u.id) === String(encargadoId));
  if (!usuario?.correo) {
    throw Object.assign(new Error('Solo un encargado puede hacer esta acción.'), { code: 'SIN_PERMISO' });
  }
  const encargado = await api.get(`/operacion/encargados${aQuery({ correo: usuario.correo })}`);
  idsEncargado.set(encargadoId, encargado.id);
  return encargado.id;
}

/**
 * En desarrollo, la bandeja puede simular la hora con ?hora=10:08; se manda al API
 * para que aplique la misma tolerancia. En producción manda la hora del servidor.
 */
export const horaParaApi = (ahora) => (import.meta.env.DEV && ahora ? formatTime(ahora) : undefined);
