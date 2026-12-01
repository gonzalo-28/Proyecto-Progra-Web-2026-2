// src/services/operationService.js
//
// Servicio de la HU-5 (operación diaria del encargado). Pide los datos al API
// REST (repositorio de la API: rutas /operacion) con api.js; ya no usa localStorage.
//
//   - Bandeja del día     → GET  /operacion/bandeja?sedeId&fecha
//   - Registrar llegada   → PUT  /operacion/reservas/:id/llegada
//   - Marcar inasistencia → PUT  /operacion/reservas/:id/inasistencia
//   - Cancelar            → PUT  /operacion/reservas/:id/cancelar
//   - Búsqueda            → GET  /operacion/reservas?sedeId&texto&espacioId&estado
//   - Espacios de la sede → GET  /operacion/espacios?sedeId
//
// Las funciones mantienen las mismas firmas que en la primera entrega, así los
// componentes y el DailyTrayProvider no cambian. Las reglas (tolerancia, motivos,
// sede del encargado) las valida el API; si algo falla, api.js lanza un Error con
// el `message` del backend (y `campos` para marcar los inputs).

import api from './api';
import { aQuery, encargadoParaApi, horaParaApi, sedeParaApi } from './operationApi';

/** Mínimo de caracteres para buscar por texto (el API valida lo mismo). */
export const MIN_CARACTERES_BUSQUEDA = 2;

/**
 * Reservas de un día en los espacios de una sede, agrupadas por espacio, con
 * contadores por estado y el historial de la operación del día.
 *
 * @param {{ sedeId, fecha: string }} filtros  fecha 'YYYY-MM-DD'
 * @returns {Promise<{ contadores, grupos, historial }>}
 */
export const obtenerBandejaDelDia = async ({ sedeId, fecha }) =>
  await api.get(`/operacion/bandeja${aQuery({ sedeId: sedeParaApi(sedeId), fecha })}`);

/**
 * Registra la llegada del estudiante (reserva → 'atendida').
 * @returns {Promise<{ codigo: string, hora: string, tardia: boolean }>}
 */
export const registrarLlegada = async (reservaId, { encargadoId, ahora }) =>
  await api.put(`/operacion/reservas/${reservaId}/llegada`, {
    encargadoId: await encargadoParaApi(encargadoId),
    hora: horaParaApi(ahora),
  });

/**
 * Marca la inasistencia (reserva → 'inasistencia'), vencida la tolerancia.
 * @returns {Promise<{ codigo: string, estudiante: string }>}
 */
export const marcarInasistencia = async (reservaId, { encargadoId, ahora }) =>
  await api.put(`/operacion/reservas/${reservaId}/inasistencia`, {
    encargadoId: await encargadoParaApi(encargadoId),
    hora: horaParaApi(ahora),
  });

/**
 * Cancela una reserva como encargado (mockup 5.6). motivo = código ('corte_energia', 'otro'…).
 * @returns {Promise<{ codigo: string, estudiante: string }>}
 */
export const cancelarPorEncargado = async (reservaId, { encargadoId, motivo, detalle = '', ahora }) =>
  await api.put(`/operacion/reservas/${reservaId}/cancelar`, {
    encargadoId: await encargadoParaApi(encargadoId),
    motivo,
    detalle,
    hora: horaParaApi(ahora),
  });

/**
 * Espacios de una sede, para el filtro "Espacio" de la búsqueda y el formulario de bloqueos.
 * @returns {Promise<{ value: number, label: string }[]>}
 */
export const obtenerEspaciosDeSede = async (sedeId) =>
  await api.get(`/operacion/espacios${aQuery({ sedeId: sedeParaApi(sedeId) })}`);

/**
 * Búsqueda de reservas por código, estudiante, correo o código de alumno (mockup 5.5).
 * @returns {Promise<{ resultados: Object[], total: number, truncado: boolean }>}
 */
export const buscarReservas = async ({ sedeId, texto = '', espacioId = '', estado = '' }) =>
  await api.get(
    `/operacion/reservas${aQuery({ sedeId: sedeParaApi(sedeId), texto: texto.trim(), espacioId, estado })}`
  );
