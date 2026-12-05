// src/services/catalogService.js
import api from './api';

const CARRERAS = [
  'Administración',
  'Arquitectura',
  'Comunicación',
  'Contabilidad',
  'Derecho',
  'Economía',
  'Ingeniería Civil',
  'Ingeniería Industrial',
  'Ingeniería de Sistemas',
  'Marketing',
  'Negocios Internacionales',
  'Psicología',
];

const CICLOS = [
  'Primero',
  'Segundo',
  'Tercero',
  'Cuarto',
  'Quinto',
  'Sexto',
  'Séptimo',
  'Octavo',
  'Noveno',
  'Décimo',
];

/** @returns {Promise<{value: number, label: string}[]>} */
export const obtenerSedes = async () => {
  const { sedes } = await api.get('/usuarios/sedes');
  return (sedes ?? []).map((sede) => ({
    value: Number(sede.id),
    label: sede.nombre,
  }));
};

/** @returns {{value: string, label: string}[]} */
export const obtenerCarreras = () => CARRERAS.map((nombre) => ({ value: nombre, label: nombre }));

/** @returns {{value: string, label: string}[]} */
export const obtenerCiclos = () =>
  CICLOS.map((etiqueta, indice) => ({ value: String(indice + 1), label: etiqueta }));