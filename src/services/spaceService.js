// src/services/spaceService.js
//
// Datos de la PORTADA (sedes, tipos y espacios destacados). Vienen del API de
// disponibilidad (/disponibilidad), igual que el buscador de la HU-3.
import { buscarEspacios, obtenerOpcionesDeBusqueda } from './availabilityService';

/** Opciones de los selectores "Sede" y "Tipo de espacio" (los que existen en el catálogo). */
export async function getSearchOptions() {
  const { sedes, tipos } = await obtenerOpcionesDeBusqueda();
  return { sedeOptions: sedes, typeOptions: tipos };
}

/**
 * Espacios destacados del día, en la forma de SpaceCard:
 * { id, name, location, capacity, freeBlocks }
 * Solo salen espacios disponibles con al menos un bloque libre ese día.
 */
export async function getFeaturedSpaces(dateISO, limit = 4) {
  const { resultados } = await buscarEspacios({ fecha: dateISO });
  return resultados
    .filter((space) => space.estado === 'disponible')
    .slice(0, limit)
    .map((space) => ({
      id: space.id,
      name: space.nombre,
      location: space.ubicacion,
      capacity: space.capacidad,
      freeBlocks: space.bloquesLibres,
    }));
}
