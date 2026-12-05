// src/services/spaceService.js
//
// Datos de la PORTADA (sedes, tipos y espacios destacados). Vienen del API de
// disponibilidad (/disponibilidad), igual que el buscador de la HU-3.
import { buscarEspacios, obtenerOpcionesDeBusqueda } from './availabilityService';
import { imagenDeEspacio, textoAltImagen } from '../utils/imagenEspacio';

/** Opciones de los selectores "Sede" y "Tipo de espacio" (los que existen en el catálogo). */
export async function getSearchOptions() {
  const { sedes, tipos } = await obtenerOpcionesDeBusqueda();
  return { sedeOptions: sedes, typeOptions: tipos };
}

/**
 * Espacios destacados del día, en la forma de SpaceCard:
 * { id, name, location, capacity, freeBlocks, image, imageAlt }
 * Solo salen espacios disponibles con al menos un bloque libre ese día, de tipos variados.
 */
export async function getFeaturedSpaces(dateISO, limit = 4) {
  const { resultados } = await buscarEspacios({ fecha: dateISO });
  const disponibles = resultados.filter((space) => space.estado === 'disponible');
  // Primero uno de cada tipo, para que la portada muestre variedad de espacios.
  const tiposVistos = new Set();
  const variados = disponibles.filter((space) => !tiposVistos.has(space.tipo) && tiposVistos.add(space.tipo));
  const resto = disponibles.filter((space) => !variados.includes(space));
  return [...variados, ...resto]
    .slice(0, limit)
    .map((space) => ({
      id: space.id,
      name: space.nombre,
      location: space.ubicacion,
      capacity: space.capacidad,
      freeBlocks: space.bloquesLibres,
      image: imagenDeEspacio(space),
      imageAlt: textoAltImagen(space),
    }));
}
