import api from './api';
import { getStoredData } from './storageService';
import { aQuery, encargadoParaApi } from './operationApi';

const esNumero = (valor) => /^\d+$/.test(String(valor ?? ''));

const nombreNormalizado = (valor) =>
  String(valor ?? '').trim().toLocaleLowerCase();

function usuarioLocalPorId(id) {
  return (getStoredData().usuarios ?? []).find(
    (usuario) => String(usuario.id) === String(id)
  );
}

function espacioLocalPorId(id) {
  return (getStoredData().espacios ?? []).find(
    (espacio) => String(espacio.id) === String(id)
  );
}

export async function estudianteIdParaApi(usuarioId) {
  if (esNumero(usuarioId)) return Number(usuarioId);

  const usuario = usuarioLocalPorId(usuarioId);
  if (usuario?.rol !== 'estudiante' || !usuario.correo) {
    throw Object.assign(new Error('No se encontró al estudiante de la sesión.'), {
      code: 'SIN_PERMISO',
    });
  }

  const resultado = await api.get(
    `/incidencias/estudiantes/por-correo${aQuery({ correo: usuario.correo })}`
  );

  return Number(resultado.id);
}

export async function actorIdParaApi(usuario) {
  if (usuario?.rol === 'encargado') {
    return encargadoParaApi(usuario.id);
  }
  return estudianteIdParaApi(usuario?.id);
}

export async function espacioIdParaApi(espacioId) {
  if (esNumero(espacioId)) return Number(espacioId);

  const espacioLocal = espacioLocalPorId(espacioId);
  if (!espacioLocal?.codigo) {
    throw Object.assign(new Error('No se encontró el espacio seleccionado.'), {
      campos: { espacioId: 'Selecciona un espacio válido.' },
    });
  }

  const espaciosApi = await api.get('/incidencias/espacios');
  const codigoLocal = nombreNormalizado(espacioLocal.codigo);
  const espacioApi = espaciosApi.find(
    (espacio) => nombreNormalizado(espacio.codigo) === codigoLocal
  );

  if (!espacioApi) {
    throw Object.assign(new Error('El espacio no está disponible en el API.'), {
      campos: { espacioId: 'Selecciona un espacio válido.' },
    });
  }

  return Number(espacioApi.id);
}

export async function obtenerCatalogoIncidenciasApi() {
  const espaciosApi = await api.get('/incidencias/espacios');
  const espaciosLocales = getStoredData().espacios ?? [];

  return espaciosApi.map((espacioApi) => {
    const local = espaciosLocales.find(
      (espacio) =>
        nombreNormalizado(espacio.codigo) === nombreNormalizado(espacioApi.codigo)
    );

    return {
      id: local?.id ?? espacioApi.id,
      codigo: espacioApi.codigo,
      nombre: espacioApi.nombre,
    };
  });
}

const ETIQUETAS_ESTADO = {
  recibida: 'Recibida',
  en_atencion: 'En atención',
  resuelta: 'Resuelta',
  desestimada: 'Desestimada',
};

function textoComentario(comentario) {
  if (comentario.tipo !== 'estado') return comentario.texto;

  const estado = String(comentario.texto ?? '')
    .replace(/^Estado actualizado:\s*/i, '')
    .replace(/\.$/, '')
    .trim();

  return `Estado actualizado: ${ETIQUETAS_ESTADO[estado] ?? estado}.`;
}

export function incidenciaParaVista(incidencia) {
  const usuario = incidencia.usuario;
  const espacioLocal = (getStoredData().espacios ?? []).find(
    (espacio) =>
      nombreNormalizado(espacio.codigo) ===
      nombreNormalizado(incidencia.espacio?.codigo)
  );

  return {
    ...incidencia,
    espacioId: espacioLocal?.id ?? incidencia.espacioId,
    reportante: [usuario?.nombres, usuario?.apellidos].filter(Boolean).join(' ') || 'Usuario',
    comentarios: [...(incidencia.comentarios ?? [])]
      .sort((a, b) => new Date(a.fecha) - new Date(b.fecha))
      .map((comentario) => ({
        ...comentario,
        texto: textoComentario(comentario),
        autor:
          [comentario.autor?.nombres, comentario.autor?.apellidos]
            .filter(Boolean)
            .join(' ') || 'Usuario',
      })),
  };
}
