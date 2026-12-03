// src/services/spaceCatalogService.js
//
// Servicio del CATÁLOGO DE ESPACIOS (HU-2). Pide los datos al API (/espacios) con api.js
// en lugar de localStorage. Todas las funciones son async: la base y las reglas
// (código único, estado, cancelación de reservas) viven en el servidor; ver
// services/espacios.service.js en el repositorio del API.
//
// Si algo falla, api.js lanza un Error con el `message` del backend (y `code`, `campos`).
import api from './api';
import { aQuery, encargadoParaApi } from './operationApi';

const TYPE_LABELS = {
  sala: 'Sala de estudio grupal',
  laboratorio: 'Laboratorio de cómputo',
  cabina: 'Cabina de grabación',
  auditorio: 'Auditorio',
  sala_reuniones: 'Sala de reuniones',
};

const STATE_LABELS = {
  disponible: 'Disponible',
  mantenimiento: 'Mantenimiento',
  baja: 'De baja',
};

/** Hoy hay una sola sede (Campus Monterrico, id 1 en la base). */
export const SEDE_ID = 1;

/** Respuesta del API → forma que usan las pantallas (etiquetas y lista de fotografías). */
function aEspacio(space) {
  return {
    ...space,
    pabellon: space.pabellon ?? space.ubicacion ?? 'Sin ubicación',
    tipoLabel: TYPE_LABELS[space.tipo] ?? space.tipo,
    estadoLabel: STATE_LABELS[space.estado] ?? space.estado,
    // El API devuelve `fotos` [{ nombre, url }]; las pantallas usan { name, dataUrl }.
    fotografias: (space.fotos ?? []).map((foto) => ({ name: foto.nombre || 'Fotografía', dataUrl: foto.url })),
  };
}

/** Opciones de los filtros del listado, según los espacios cargados. */
export function getSpaceCatalogOptions(spaces = []) {
  const types = [...new Set(spaces.map((space) => space.tipo))];
  const pavilions = [...new Set(spaces.map((space) => space.pabellon).filter(Boolean))];
  return {
    types: types.map((value) => ({ value, label: TYPE_LABELS[value] ?? value })),
    pavilions: pavilions.map((value) => ({ value, label: value })),
  };
}

/** Todos los espacios de la sede, con equipamiento, horario y reservas vigentes. */
export async function getCatalogSpaces() {
  const spaces = await api.get(`/espacios${aQuery({ sedeId: SEDE_ID })}`);
  return spaces.map(aEspacio);
}

/** Un espacio por id numérico. Lanza el error 404 del API si no existe. */
export async function getCatalogSpace(spaceId) {
  return aEspacio(await api.get(`/espacios/${encodeURIComponent(spaceId)}`));
}

/** Un espacio por id numérico o por código ('H-304'), como llega desde la URL. */
export async function getCatalogSpaceByRef(ref) {
  if (/^\d+$/.test(String(ref))) return getCatalogSpace(ref);
  const spaces = await getCatalogSpaces();
  const found = spaces.find((space) => space.codigo.toLowerCase() === String(ref).toLowerCase());
  if (!found) throw Object.assign(new Error('El espacio no existe.'), { status: 404, code: 'NO_ENCONTRADO' });
  return found;
}

/** Los campos del formulario → body del API (sin ids de texto ni datos calculados). */
function aBody(encargadoId, space) {
  const body = {
    encargadoId,
    codigo: space.codigo,
    nombre: space.nombre,
    tipo: space.tipo,
    capacidad: space.capacidad,
    sedeId: SEDE_ID,
    pabellon: space.pabellon,
    piso: space.piso,
    ubicacion: space.ubicacion,
    descripcion: space.descripcion,
  };
  // Solo se mandan las fotos si el formulario las maneja (Datos generales no las toca).
  // El API reemplaza la lista completa: la primera queda como foto principal.
  if (space.fotografias) {
    body.fotos = space.fotografias
      .filter((photo) => photo?.dataUrl)
      .map((photo) => ({ nombre: photo.name, url: photo.dataUrl }));
  }
  return body;
}

export async function createCatalogSpace(space, usuarioId) {
  const encargadoId = await encargadoParaApi(usuarioId);
  return aEspacio(await api.post('/espacios', aBody(encargadoId, space)));
}

export async function updateCatalogSpace(spaceId, changes, usuarioId) {
  const encargadoId = await encargadoParaApi(usuarioId);
  return aEspacio(await api.put(`/espacios/${encodeURIComponent(spaceId)}`, aBody(encargadoId, changes)));
}

export async function saveCatalogSpaceEquipment(spaceId, equipamiento, usuarioId) {
  const encargadoId = await encargadoParaApi(usuarioId);
  return aEspacio(await api.put(`/espacios/${encodeURIComponent(spaceId)}/equipamiento`, {
    encargadoId,
    equipamiento: equipamiento.map(({ nombre, cantidad }) => ({ nombre, cantidad })),
  }));
}

export async function saveCatalogSpaceSchedule(spaceId, horarioAtencion, usuarioId) {
  const encargadoId = await encargadoParaApi(usuarioId);
  return aEspacio(await api.put(`/espacios/${encodeURIComponent(spaceId)}/horario`, {
    encargadoId,
    duracion: horarioAtencion.duracion,
    dias: horarioAtencion.dias.map(({ id, enabled, open, close }) => ({ id, enabled, open, close })),
  }));
}

/**
 * Cambia el estado (disponible, mantenimiento o baja). Si no es "disponible", el API
 * cancela las reservas futuras; la respuesta trae `reservasCanceladas`.
 */
export async function updateCatalogSpaceStatus(spaceId, estado, motivo, { fechaRestablecimiento = '', encargadoId } = {}) {
  const idEncargado = await encargadoParaApi(encargadoId);
  return aEspacio(await api.put(`/espacios/${encodeURIComponent(spaceId)}/estado`, {
    encargadoId: idEncargado,
    estado,
    motivo,
    fechaRestablecimiento: estado === 'mantenimiento' ? fechaRestablecimiento : undefined,
  }));
}

/**
 * Cuántas reservas confirmadas vigentes se cancelarían al cambiar el estado (para avisar
 * en el modal). Con `antesDe` ('YYYY-MM-DD') solo cuenta las anteriores a esa fecha.
 */
export async function getActiveSpaceReservationCount(spaceId, antesDe = null) {
  const { resultados } = await api.get(`/operacion/reservas${aQuery({
    sedeId: SEDE_ID, espacioId: spaceId, estado: 'confirmada',
  })}`);
  const ahora = Date.now();
  return resultados.filter((reserva) => (
    new Date(`${reserva.fecha}T${reserva.horaFin}:00`).getTime() > ahora
    && (!antesDe || reserva.fecha < antesDe)
  )).length;
}
