// src/services/reservationService.js
//
// Servicio de RESERVAS (HU-4). Pide los datos al API (/reservas) con api.js,
// en lugar de leer y escribir localStorage. Las reglas (bloque ocupado, solapamiento,
// tope semanal, aforo, cancelación tardía…) las aplica el servidor: ver
// services/reservas.service.js en el repositorio del API.
//
// Las funciones se llaman IGUAL y devuelven lo MISMO que en la primera entrega
// (la reserva "enriquecida" con espacio, horas, estadoVisible, puedeCancelar…),
// así las páginas y componentes de la HU-4 no cambian.
//
// Si algo falla, api.js lanza un Error con el `message` del backend y además
// `code` ('TOPE_EXCEDIDO', 'SOLAPAMIENTO', 'VALIDACION'…) y `campos` (errores por campo).
import api from './api';

/**
 * { estado: 'todos', desde: '', texto: 'sala' } → '?estado=todos&texto=sala'
 * Los valores vacíos se omiten.
 */
function aQuery(params) {
    const query = new URLSearchParams();
    Object.entries(params).forEach(([clave, valor]) => {
        if (valor !== undefined && valor !== null && valor !== '') query.append(clave, String(valor));
    });
    const texto = query.toString();
    return texto ? `?${texto}` : '';
}

const enc = encodeURIComponent;

/**
 * Horas usadas en la semana de una fecha (por defecto, la actual) e inasistencias.
 * @returns {Promise<{ usadas, tope, restantes, desde, hasta, inasistencias, bloqueadoHasta }>}
 */
export const obtenerUsoSemanal = async (usuarioId, fechaISO) =>
    await api.get('/reservas/uso-semanal' + aQuery({ usuarioId, fecha: fechaISO }));

/**
 * Pre-chequeo del modal "Reservar bloque" (mockup 4.5): dice si se puede reservar
 * ese bloque y devuelve el resumen. No lanza: si el servidor no responde, lo
 * devuelve como un impedimento más para que el modal muestre el aviso.
 * @returns {Promise<{ ok, error: {code, message, detalle}|null, espacio, bloque, fecha, fechaTexto, uso }>}
 */
export const prevalidarReserva = async ({ usuarioId, espacioId, bloqueId, fecha }) => {
    try {
        return await api.get('/reservas/validacion' + aQuery({ usuarioId, espacioId, bloqueId, fecha }));
    } catch (err) {
        return {
            ok: false,
            error: { code: err.code ?? 'SIN_CONEXION', message: err.message, detalle: null },
            espacio: null,
            bloque: null,
            fecha,
            fechaTexto: '',
            uso: { usadas: 0, tope: 8, restantes: 0, desde: '', hasta: '', inasistencias: 0, bloqueadoHasta: null },
        };
    }
};

/**
 * Crea una reserva sobre un bloque libre.
 * @param {{ usuarioId, espacioId, bloqueId, fecha, motivo, asistentes, invitados: {nombre?, correo}[] }} datos
 * @returns {Promise<Object>} la reserva enriquecida (para la pantalla de confirmación)
 */
export const crearReserva = async (datos) => await api.post('/reservas', datos);

/**
 * "Mis reservas" con filtros: próximas (más cercana primero) e históricas (más reciente primero).
 * @param {{ estado?, desde?, hasta?, texto? }} filtros
 * @returns {Promise<{ proximas: Object[], historicas: Object[], total: number, totalUsuario: number }>}
 */
export const obtenerMisReservas = async (usuarioId, filtros = {}) =>
    await api.get(
        '/reservas' +
        aQuery({ usuarioId, estado: filtros.estado, desde: filtros.desde, hasta: filtros.hasta, texto: filtros.texto })
    );

/** Detalle de una reserva por su código (mockup 4.4). Solo el dueño la ve. */
export const obtenerReservaPorCodigo = async (codigo, usuarioId) =>
    await api.get(`/reservas/${enc(codigo)}${aQuery({ usuarioId })}`);

/**
 * Cancela una reserva del propio estudiante (PATCH: cambia su estado a 'cancelada').
 * Con menos de 2 h de anticipación queda como tardía y suma una inasistencia
 * (lo decide el servidor).
 * @returns {Promise<Object>} la reserva cancelada, enriquecida
 */
export const cancelarReserva = async (reservaId, usuarioId, motivo = '') =>
    await api.patch(`/reservas/${enc(reservaId)}`, { estado: 'cancelada', usuarioId, motivo });