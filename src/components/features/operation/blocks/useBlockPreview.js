// src/components/features/operation/blocks/useBlockPreview.js

import { useEffect, useMemo, useState } from 'react';
import * as blockService from '../../../../services/blockService';
import { countDays, isISODate } from '../../../../utils/dates';
import { ALCANCE_BLOQUEO, MAX_DIAS_BLOQUEO } from '../../../../utils/reglasOperacion';

const PREVIEW_SIN_BLOQUES = { dias: [], bloques: [], afectadas: [], bloqueIds: [], sinBloques: true };

/**
 * Vista previa del bloqueo mientras se llena el formulario. Se pide al API
 * (GET /bloqueos/preview) cada vez que cambian el espacio, las fechas o los bloques.
 * Devuelve null si todavía no hay espacio o el rango de fechas no es válido.
 *
 * Con "Rango horario" y ninguna hora marcada no se bloquea nada: la vista
 * previa vuelve vacía (sinBloques) en lugar de tratarlo como "Todo el día".
 *
 * @param {{ espacioId, desde, hasta, alcance, bloqueIds }} values  (useBlockForm)
 * @returns {{ dias, bloques, afectadas, bloqueIds, sinBloques } | null}
 */
export default function useBlockPreview({ espacioId, desde, hasta, alcance, bloqueIds }) {
  // Qué hay que consultar (o null si el formulario todavía no alcanza).
  const consulta = useMemo(() => {
    const rangoValido =
      isISODate(desde) &&
      isISODate(hasta) &&
      hasta >= desde &&
      countDays(desde, hasta) <= MAX_DIAS_BLOQUEO;
    if (!espacioId || !rangoValido) return null;

    const esRango = alcance === ALCANCE_BLOQUEO.rango;
    if (esRango && bloqueIds.length === 0) return { sinBloques: true };
    return { espacioId, desde, hasta, bloqueIds: esRango ? bloqueIds : [] };
  }, [espacioId, desde, hasta, alcance, bloqueIds]);

  const clave = consulta && !consulta.sinBloques ? JSON.stringify(consulta) : null;
  const [resultado, setResultado] = useState({ clave: null, preview: null });

  useEffect(() => {
    if (!clave) return undefined;
    let vigente = true;
    const datos = JSON.parse(clave);
    blockService
      .previsualizarBloqueo(datos)
      .then((preview) => {
        if (vigente) setResultado({ clave, preview: { ...preview, bloqueIds: datos.bloqueIds, sinBloques: false } });
      })
      .catch(() => {
        if (vigente) setResultado({ clave, preview: null });
      });
    return () => {
      vigente = false;
    };
  }, [clave]);

  if (!consulta) return null;
  if (consulta.sinBloques) return PREVIEW_SIN_BLOQUES;
  // Mientras llega la respuesta nueva se sigue mostrando la anterior (sin parpadeo).
  return resultado.preview;
}
