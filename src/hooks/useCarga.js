// src/hooks/useCarga.js
//
// Carga datos del API al abrir una pantalla (Promise + useEffect + useState).
//   const { data, error, cargando } = useCarga(() => getCatalogSpace(id), id);
// `clave` identifica lo que se pide (por ejemplo el id): al cambiar, vuelve a cargar.
// Si la pantalla se cierra antes de que llegue la respuesta, se ignora.
import { useEffect, useState } from 'react';

export default function useCarga(cargar, clave = '') {
  const [resultado, setResultado] = useState({ clave: null, data: null, error: '' });

  useEffect(() => {
    let activo = true;
    cargar()
      .then((data) => { if (activo) setResultado({ clave, data, error: '' }); })
      .catch((error) => {
        if (activo) setResultado({ clave, data: null, error: error.message || 'No se pudo cargar la información.' });
      });
    return () => { activo = false; };
    // `cargar` se vuelve a crear en cada render; lo que decide recargar es `clave`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clave]);

  const actual = resultado.clave === clave ? resultado : null;
  return { data: actual?.data ?? null, error: actual?.error ?? '', cargando: !actual };
}
