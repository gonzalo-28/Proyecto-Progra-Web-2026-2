// src/services/blockService.js
//
// Bloqueos por mantenimiento o evento institucional (HU-5, mockup 5.4).
// Pide los datos al API REST con api.js; ya no usa localStorage.
//
//   - Bloques horarios  → GET    /bloques-horarios
//   - Vista previa      → GET    /bloqueos/preview?espacioId&desde&hasta&bloqueIds
//   - Bloqueos vigentes → GET    /bloqueos?sedeId
//   - Crear             → POST   /bloqueos   (cancela las reservas afectadas)
//   - Eliminar          → DELETE /bloqueos/:id?encargadoId
//
// Al crear un bloqueo, el API cancela en la misma transacción las reservas
// confirmadas que caen dentro (sin inasistencia y con el motivo visible).

import api from './api';
import { aQuery, encargadoParaApi, sedeParaApi } from './operationApi';
import { formatShortDate, listDays } from '../utils/dates';
import { etiquetaTipoBloqueo } from '../utils/reglasOperacion';

let bloquesEnMemoria = null; // el catálogo de bloques casi no cambia: se pide una vez

/** Bloques horarios del catálogo, ordenados por hora (para los chips del formulario). */
export const obtenerBloquesHorarios = async () => {
  if (!bloquesEnMemoria) {
    const bloques = await api.get('/bloques-horarios');
    bloquesEnMemoria = bloques.map((b) => ({ id: b.id, horaInicio: b.horaInicio, horaFin: b.horaFin }));
  }
  return bloquesEnMemoria;
};

/**
 * Vista previa del bloqueo (mockup 5.4, columna derecha).
 * @param {{ espacioId, desde, hasta, bloqueIds }} datos  bloqueIds vacío = todo el día
 * @returns {Promise<{ dias: string[], bloques: Object[], afectadas: Object[] }>}
 *          afectadas = reservas confirmadas que se cancelarían
 */
export const previsualizarBloqueo = async ({ espacioId, desde, hasta, bloqueIds = [] }) => {
  const [{ afectadas }, bloques] = await Promise.all([
    api.get(`/bloqueos/preview${aQuery({ espacioId, desde, hasta, bloqueIds: bloqueIds.join(',') })}`),
    obtenerBloquesHorarios(),
  ]);
  return { dias: listDays(desde, hasta), bloques, afectadas };
};

/** Vista de un bloqueo del API para la lista de "Bloqueos vigentes". */
function aVistaBloqueo(bloqueo) {
  return {
    id: bloqueo.id,
    tipo: bloqueo.tipo,
    tipoLabel: etiquetaTipoBloqueo(bloqueo.tipo),
    espacio: bloqueo.espacio?.nombre ?? 'Espacio',
    rango:
      bloqueo.desde === bloqueo.hasta
        ? formatShortDate(bloqueo.desde)
        : `${formatShortDate(bloqueo.desde)} – ${formatShortDate(bloqueo.hasta)}`,
    bloques: bloqueo.bloques.length ? bloqueo.bloques.map((b) => b.horaInicio).join(' · ') : 'Todo el día',
    motivo: bloqueo.motivo,
    canceladas: bloqueo.canceladas ?? 0,
  };
}

/**
 * Bloqueos vigentes (que terminan hoy o después) de los espacios de una sede.
 * @returns {Promise<Object[]>}
 */
export const obtenerBloqueosVigentes = async ({ sedeId }) => {
  const bloqueos = await api.get(`/bloqueos${aQuery({ sedeId: sedeParaApi(sedeId) })}`);
  return bloqueos.map(aVistaBloqueo);
};

/**
 * Crea un bloqueo; el API cancela las reservas confirmadas que caen dentro.
 * @param {{ encargadoId, tipo, espacioId, desde, hasta, alcance, bloqueIds, motivo }} datos
 * @returns {Promise<{ bloqueo: Object, canceladas: number }>}
 */
export const crearBloqueo = async ({ encargadoId, tipo, espacioId, desde, hasta, alcance, bloqueIds = [], motivo }) =>
  await api.post('/bloqueos', {
    encargadoId: await encargadoParaApi(encargadoId),
    tipo,
    espacioId: Number(espacioId) || espacioId,
    desde,
    hasta,
    alcance,
    bloqueIds,
    motivo,
  });

/**
 * Elimina un bloqueo (los bloques vuelven a estar libres). Las reservas que ya
 * se cancelaron NO se reactivan: el estudiante ya fue avisado.
 */
export const eliminarBloqueo = async (bloqueoId, { encargadoId }) =>
  await api.delete(`/bloqueos/${bloqueoId}${aQuery({ encargadoId: await encargadoParaApi(encargadoId) })}`);
