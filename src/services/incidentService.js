import api from './api';
import { aQuery, encargadoParaApi } from './operationApi';
import {
  actorIdParaApi,
  estudianteIdParaApi,
  espacioIdParaApi,
  obtenerCatalogoIncidenciasApi,
  incidenciaParaVista,
} from './incidentApi';

export const TIPOS_INCIDENCIA = [
  { value: 'equipo_fallas', label: 'Equipo con fallas' },
  { value: 'limpieza', label: 'Limpieza' },
  { value: 'mobiliario_danado', label: 'Mobiliario dañado' },
  { value: 'falta_equipamiento', label: 'Falta de equipamiento' },
  { value: 'otro', label: 'Otro' },
];

// Tipos heredados: se conservan disponibles para filtrar registros anteriores.
export const FILTROS_TIPO_INCIDENCIA = [
  ...TIPOS_INCIDENCIA,
  { value: 'equipamiento', label: 'Equipamiento (anterior)' },
  { value: 'infraestructura', label: 'Infraestructura (anterior)' },
  { value: 'seguridad', label: 'Seguridad (anterior)' },
];

export const ESTADOS_INCIDENCIA = [
  { value: 'recibida', label: 'Recibida' },
  { value: 'en_atencion', label: 'En atención' },
  { value: 'resuelta', label: 'Resuelta' },
  { value: 'desestimada', label: 'Desestimada' },
];

const texto = (valor) => String(valor ?? '').trim();

export async function listarMisIncidencias(usuarioId) {
  const idApi = await estudianteIdParaApi(usuarioId);
  const incidencias = await api.get(`/incidencias/usuario/${idApi}`);
  return incidencias.map(incidenciaParaVista);
}

export async function listarIncidencias(filtros = {}, encargadoLocalId) {
  const encargadoId = await encargadoParaApi(encargadoLocalId);
  const espacioId = filtros.espacioId
    ? await espacioIdParaApi(filtros.espacioId)
    : undefined;

  const incidencias = await api.get(
    `/incidencias${aQuery({
      encargadoId,
      espacioId,
      tipo: filtros.tipo,
      estado: filtros.estado,
    })}`
  );

  const lista = incidencias.map(incidenciaParaVista);
  const busqueda = texto(filtros.busqueda).toLocaleLowerCase();

  if (!busqueda) return lista;

  return lista.filter((incidencia) =>
    [
      incidencia.id,
      incidencia.descripcion,
      incidencia.equipamientoAfectado,
      incidencia.espacio?.nombre,
      incidencia.espacio?.codigo,
      incidencia.reportante,
    ].some((valor) => String(valor ?? '').toLocaleLowerCase().includes(busqueda))
  );
}

export async function crearIncidencia(datos) {
  const usuarioId = await estudianteIdParaApi(datos.usuarioId);
  const espacioId = await espacioIdParaApi(datos.espacioId);

  const incidencia = await api.post('/incidencias', {
    usuarioId,
    espacioId,
    tipo: datos.tipo,
    descripcion: texto(datos.descripcion),
    equipamientoAfectado: texto(datos.equipamientoAfectado) || null,
    detectadaEn: new Date(datos.detectadaEn).toISOString(),
  });

  return incidenciaParaVista(incidencia);
}

export async function agregarComentario(incidenciaId, actor, contenido) {
  const autorId = await actorIdParaApi(actor);

  const incidencia = await api.post(
    `/incidencias/${incidenciaId}/comentarios`,
    {
      autorId,
      texto: texto(contenido),
    }
  );

  return incidenciaParaVista(incidencia);
}

export async function actualizarEstado(incidenciaId, actor, estado, solucion = '') {
  const encargadoId = await actorIdParaApi(actor);

  const incidencia = await api.put(
    `/incidencias/${incidenciaId}/estado`,
    {
      encargadoId,
      estado,
      solucion: texto(solucion),
    }
  );

  return incidenciaParaVista(incidencia);
}

export async function obtenerCatalogoIncidencias() {
  return obtenerCatalogoIncidenciasApi();
}
