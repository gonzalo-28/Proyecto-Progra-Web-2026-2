import { Fragment, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import ContentLayout from '../../components/layout/ContentLayout/ContentLayout';
import PageHeader from '../../components/ui/PageHeader/PageHeader';
import TextField from '../../components/ui/TextField/TextField';
import TextArea from '../../components/ui/TextArea/TextArea';
import Select from '../../components/ui/Select/Select';
import Button from '../../components/ui/Button/Button';
import Alert from '../../components/ui/Alert/Alert';
import StatusTag from '../../components/ui/StatusTag/StatusTag';
import Spinner from '../../components/ui/Spinner/Spinner';
import {
  agregarComentario, actualizarEstado, crearIncidencia, ESTADOS_INCIDENCIA,
  FILTROS_TIPO_INCIDENCIA, listarIncidencias, listarMisIncidencias,
  obtenerCatalogoIncidencias, TIPOS_INCIDENCIA,
} from '../../services/incidentService';
import styles from './IncidenciasPage.module.css';

const ahoraLocal = () => {
  const d = new Date();
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
  return d.toISOString().slice(0, 16);
};
const fechaHoraBloqueInicial = () => {
  const hora = Math.min(21, Math.max(7, new Date().getHours()));
  return `${ahoraLocal().slice(0, 10)}T${String(hora).padStart(2, '0')}:00`;
};
const fechaHora = (valor) => new Intl.DateTimeFormat('es-PE', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(valor));
const etiquetaEstado = (estado) => ESTADOS_INCIDENCIA.find((e) => e.value === estado)?.label ?? estado;
const tonoEstado = (estado) => ({ recibida: 'info', en_atencion: 'warning', resuelta: 'success', desestimada: 'neutral' })[estado] ?? 'neutral';
const textoTipo = (tipo) => ({
  equipamiento: 'Equipamiento',
  infraestructura: 'Infraestructura',
  seguridad: 'Seguridad',
}[tipo] ?? TIPOS_INCIDENCIA.find((t) => t.value === tipo)?.label ?? tipo);

const EQUIPAMIENTOS_SUGERIDOS = [
  'Computadoras', 'Proyector', 'Tomacorrientes', 'Pizarra acrílica', 'Televisor', 'Mesa de trabajo',
];
const BLOQUES_DETECCION = Array.from({ length: 15 }, (_, indice) => {
  const hora = indice + 7;
  const inicio = `${String(hora).padStart(2, '0')}:00`;
  const fin = `${String(hora + 1).padStart(2, '0')}:00`;
  return { value: inicio, label: `${inicio} – ${fin}` };
});
const FORM_INICIAL = {
  espacioId: '',
  tipo: '',
  descripcion: '',
  detectadaEn: fechaHoraBloqueInicial(),
};

export default function IncidenciasPage() {
  const [searchParams] = useSearchParams();
  const { usuario } = useAuth();
  const esEncargado = usuario.rol === 'encargado';
  const [error, setError] = useState(''); // errores de las acciones (reportar, comentar, cambiar estado)
  const [aviso, setAviso] = useState('');
  const [version, setVersion] = useState(0);
  const [form, setForm] = useState(() => ({
    ...FORM_INICIAL,
    espacioId: searchParams.get('espacioId') ?? '',
  }));
  const [errores, setErrores] = useState({});
  const [equipamientosSeleccionados, setEquipamientosSeleccionados] = useState([]);
  const [filtros, setFiltros] = useState({ busqueda: '', espacioId: '', tipo: '', estado: '' });
  const [formAbierto, setFormAbierto] = useState(() => Boolean(searchParams.get('espacioId')));
  const [comentarios, setComentarios] = useState({});
  const [soluciones, setSoluciones] = useState({});
  const [procesando, setProcesando] = useState('');
  const [detalleAbiertoId, setDetalleAbiertoId] = useState(null);

  // La carga no depende de los filtros: se conserva la lista completa para
  // calcular los contadores y se filtra localmente para presentar la tabla.
  const clave = JSON.stringify({ esEncargado, usuarioId: usuario.id, version });
  const [resultado, setResultado] = useState({ clave: null, incidencias: [], espacios: [], error: '' });
  const cargando = resultado.clave !== clave;
  const { incidencias: incidenciasBase, espacios } = resultado;

  const incidencias = useMemo(() => {
    if (!esEncargado) return incidenciasBase;

    const busqueda = filtros.busqueda.trim().toLocaleLowerCase();
    return incidenciasBase.filter((incidencia) => {
      if (filtros.espacioId && String(incidencia.espacioId) !== String(filtros.espacioId)) return false;
      if (filtros.tipo && incidencia.tipo !== filtros.tipo) return false;
      if (filtros.estado && incidencia.estado !== filtros.estado) return false;
      if (!busqueda) return true;

      return [
        incidencia.codigo,
        incidencia.descripcion,
        incidencia.equipamientoAfectado,
        incidencia.espacio?.nombre,
        incidencia.espacio?.codigo,
        incidencia.reportante,
      ].some((valor) => String(valor ?? '').toLocaleLowerCase().includes(busqueda));
    });
  }, [esEncargado, filtros, incidenciasBase]);

  useEffect(() => {
    let activo = true; // descarta respuestas viejas si cambia el usuario o se actualiza una incidencia
    const consulta = JSON.parse(clave);
    Promise.all([
      consulta.esEncargado
        ? listarIncidencias({}, consulta.usuarioId)
        : listarMisIncidencias(consulta.usuarioId),
      obtenerCatalogoIncidencias(),
    ])
      .then(([lista, catalogo]) => {
        if (activo) setResultado({ clave, incidencias: lista, espacios: catalogo, error: '' });
      })
      .catch((err) => {
        if (activo) {
          setResultado({ clave, incidencias: [], espacios: [], error: err.message || 'No se pudieron cargar las incidencias.' });
        }
      });
    return () => {
      activo = false;
    };
  }, [clave]);

  const opcionesEspacios = useMemo(() => espacios.map((e) => ({ value: e.id, label: `${e.codigo} · ${e.nombre}` })), [espacios]);
  const actualizarFiltro = (campo) => (e) => setFiltros((actuales) => ({ ...actuales, [campo]: e.target.value }));
  const cambiarFormulario = (campo) => (e) => setForm((actual) => ({ ...actual, [campo]: e.target.value }));

  const enviarReporte = async (e) => {
    e.preventDefault();
    setError(''); setAviso(''); setErrores({});
    setProcesando('nuevo');
    try {
      await crearIncidencia({
        ...form,
        usuarioId: usuario.id,
        equipamientoAfectado: equipamientosSeleccionados.join(', '),
      });
      setForm({ ...FORM_INICIAL, detectadaEn: fechaHoraBloqueInicial() });
      setEquipamientosSeleccionados([]);
      setFormAbierto(false);
      setAviso('La incidencia se registró. Puedes seguir su estado desde esta página.');
      setVersion((n) => n + 1);
    } catch (err) {
      setError(err.message);
      setErrores(err.campos ?? {});
    } finally { setProcesando(''); }
  };

  const guardarComentario = async (incidencia) => {
    setError(''); setAviso(''); setProcesando(incidencia.id);
    try {
      await agregarComentario(incidencia.id, usuario, comentarios[incidencia.id]);
      setComentarios((actuales) => ({ ...actuales, [incidencia.id]: '' }));
      setAviso('Se agregó la información de seguimiento.');
      setVersion((n) => n + 1);
    } catch (err) { setError(err.message); }
    finally { setProcesando(''); }
  };

  const guardarEstado = async (incidencia, estado) => {
    setError(''); setAviso(''); setProcesando(incidencia.id);
    try {
      await actualizarEstado(incidencia.id, usuario, estado, soluciones[incidencia.id] ?? incidencia.solucion);
      setAviso(`Incidencia ${incidencia.codigo ?? incidencia.id}: estado actualizado a ${etiquetaEstado(estado).toLowerCase()}.`);
      setVersion((n) => n + 1);
    } catch (err) { setError(err.message); }
    finally { setProcesando(''); }
  };

  const resumen = useMemo(() => [
    { label: 'Total', value: incidenciasBase.length, tone: 'total' },
    { label: 'Recibidas', value: incidenciasBase.filter((i) => i.estado === 'recibida').length, tone: 'received' },
    { label: 'En atención', value: incidenciasBase.filter((i) => i.estado === 'en_atencion').length, tone: 'attention' },
    { label: 'Resueltas', value: incidenciasBase.filter((i) => i.estado === 'resuelta').length, tone: 'resolved' },
    { label: 'Desestimadas', value: incidenciasBase.filter((i) => i.estado === 'desestimada').length, tone: 'dismissed' },
  ], [incidenciasBase]);

  return (
    <ContentLayout screen="account">
      {!esEncargado && formAbierto ? (
        <nav className={styles.breadcrumb} aria-label="Ruta de navegación">
          <span>Mis incidencias</span><span aria-hidden="true">/</span><strong>Reportar incidencia</strong>
        </nav>
      ) : (
        <PageHeader
          title={esEncargado ? 'Bandeja de incidencias' : 'Mis incidencias'}
          subtitle={esEncargado ? 'Revisa los reportes y registra su seguimiento y resolución.' : 'Consulta el estado de tus reportes o registra una incidencia.'}
        />
      )}
      {aviso && <Alert variant="success" onClose={() => setAviso('')}>{aviso}</Alert>}
      {resultado.error && <Alert variant="error">{resultado.error}</Alert>}
      {error && <Alert variant="error" onClose={() => setError('')}>{error}</Alert>}

      {!esEncargado && formAbierto && (
        <section className={`${styles.panel} ${styles.formPanel}`} aria-labelledby="nueva-incidencia">
          <div className={styles.formHeading}>
            <div>
              <h2 id="nueva-incidencia" className={styles.sectionTitle}>Reportar una incidencia</h2>
              <p>El encargado del espacio recibirá el reporte y podrás consultar su avance.</p>
            </div>
          </div>
          <form className={styles.form} onSubmit={enviarReporte}>
            <Select label="Espacio" value={form.espacioId} onChange={cambiarFormulario('espacioId')} options={opcionesEspacios} placeholder="Selecciona un espacio" errorMsg={errores.espacioId} required />
            <Select label="Tipo de incidencia" value={form.tipo} onChange={cambiarFormulario('tipo')} options={TIPOS_INCIDENCIA} placeholder="Selecciona un tipo" errorMsg={errores.tipo} required />
            <fieldset className={`${styles.equipmentField} ${styles.full}`}>
              <legend>Equipamiento afectado (opcional)</legend>
              <div className={styles.equipmentChoices}>
                {EQUIPAMIENTOS_SUGERIDOS.map((equipo) => {
                  const seleccionado = equipamientosSeleccionados.includes(equipo);
                  return (
                    <button
                      className={`${styles.equipmentOption} ${seleccionado ? styles.equipmentSelected : ''}`}
                      type="button"
                      key={equipo}
                      aria-pressed={seleccionado}
                      onClick={() => setEquipamientosSeleccionados((actuales) => (
                        seleccionado ? actuales.filter((item) => item !== equipo) : [...actuales, equipo]
                      ))}
                    >
                      {equipo}
                    </button>
                  );
                })}
              </div>
            </fieldset>
            <TextArea className={styles.full} label="Descripción" value={form.descripcion} onChange={cambiarFormulario('descripcion')} placeholder="Describe qué ocurrió y dónde se encuentra el problema…" rows={4} maxLength={500} errorMsg={errores.descripcion} required />
            <p className={`${styles.fieldHint} ${styles.full}`}>Máximo 500 caracteres.</p>
            <TextField label="Fecha en que se detectó" type="date" value={form.detectadaEn.slice(0, 10)} onChange={(e) => setForm((actual) => ({ ...actual, detectadaEn: `${e.target.value}T${actual.detectadaEn.slice(11, 16)}` }))} errorMsg={errores.detectadaEn} required />
            <Select label="Bloque en que se detectó" value={form.detectadaEn.slice(11, 16)} onChange={(e) => setForm((actual) => ({ ...actual, detectadaEn: `${actual.detectadaEn.slice(0, 10)}T${e.target.value}` }))} options={BLOQUES_DETECCION} required />
            <div className={styles.formActions}>
              <Button type="button" variant="outline" onClick={() => setFormAbierto(false)}>Cancelar</Button>
              <Button type="submit" isLoading={procesando === 'nuevo'} loadingText="Enviando…">Enviar reporte</Button>
            </div>
          </form>
        </section>
      )}

      {esEncargado && (
        <>
          <section className={styles.summary} aria-label="Resumen de incidencias">
            {resumen.map((item) => (
              <article className={`${styles.summaryCard} ${styles[item.tone]}`} key={item.label}>
                <span>{item.label}</span>
                <strong>{item.value}</strong>
              </article>
            ))}
          </section>
          <section className={`${styles.panel} ${styles.filters}`} aria-label="Filtros de incidencias">
            <TextField label="Búsqueda" value={filtros.busqueda} onChange={actualizarFiltro('busqueda')} placeholder="Buscar por espacio o descripción…" />
            <Select label="Espacio" value={filtros.espacioId} onChange={actualizarFiltro('espacioId')} options={opcionesEspacios} placeholder="Todos los espacios" />
            <Select label="Tipo" value={filtros.tipo} onChange={actualizarFiltro('tipo')} options={FILTROS_TIPO_INCIDENCIA} placeholder="Todos los tipos" />
            <Select label="Estado" value={filtros.estado} onChange={actualizarFiltro('estado')} options={ESTADOS_INCIDENCIA} placeholder="Todos los estados" />
            <Button variant="outline" onClick={() => setFiltros({ busqueda: '', espacioId: '', tipo: '', estado: '' })}>Limpiar filtros</Button>
          </section>
        </>
      )}

      {(esEncargado || !formAbierto) && <section className={styles.listSection} aria-labelledby="lista-incidencias">
        <div className={styles.listHeader}>
          <div className={styles.listTitle}>
            <h2 id="lista-incidencias" className={styles.sectionTitle}>{esEncargado ? 'Incidencias recibidas' : 'Mis incidencias'}</h2>
            {!esEncargado && <span className={styles.listSubhead}>{incidenciasBase.length} reportes registrados</span>}
            {esEncargado && <span className={styles.count}>{incidencias.length}</span>}
          </div>
          {!esEncargado && (
            <Button onClick={() => setFormAbierto((abierto) => !abierto)}>
              {formAbierto ? 'Volver a mis incidencias' : 'Reportar incidencia'}
            </Button>
          )}
        </div>
        {cargando ? <div className={styles.loading}><Spinner /> Cargando incidencias…</div> : incidencias.length === 0 ? (
          <div className={styles.empty}>
            <span className={styles.emptyIcon} aria-hidden="true">!</span>
            <strong>{esEncargado ? 'No hay incidencias para estos filtros' : 'No has reportado incidencias'}</strong>
            <p>{esEncargado ? 'Prueba con otros criterios de búsqueda.' : 'Cuando reportes un problema, podrás consultar aquí su estado y seguimiento.'}</p>
            {!esEncargado && <Button variant="outline" onClick={() => setFormAbierto(true)}>Reportar incidencia</Button>}
          </div>
        ) : (
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>Código</th><th>Espacio</th><th>Tipo</th>
                  {esEncargado && <th>Reportado por</th>}
                  <th>Fecha</th><th>Estado</th><th>{esEncargado ? 'Acciones' : 'Detalle'}</th>
                </tr>
              </thead>
              <tbody>
                {incidencias.map((incidencia) => {
                  const detalleAbierto = String(detalleAbiertoId) === String(incidencia.id);
                  return (
                    <Fragment key={incidencia.codigo ?? incidencia.id}>
                      <tr>
                        <td className={styles.codeCell}>{incidencia.codigo ?? incidencia.id}</td>
                        <td>{incidencia.espacio?.nombre ?? 'Espacio eliminado'}</td>
                        <td>{textoTipo(incidencia.tipo)}</td>
                        {esEncargado && <td>{incidencia.reportante}</td>}
                        <td>{fechaHora(incidencia.detectadaEn)}</td>
                        <td><StatusTag tone={tonoEstado(incidencia.estado)}>{etiquetaEstado(incidencia.estado)}</StatusTag></td>
                        <td>
                          <div className={styles.rowActions}>
                            {esEncargado && incidencia.estado === 'recibida' && (
                              <Button size="sm" variant="outline" onClick={() => guardarEstado(incidencia, 'en_atencion')} disabled={procesando === incidencia.id}>Atender</Button>
                            )}
                            <Button size="sm" variant="outline" onClick={() => setDetalleAbiertoId(detalleAbierto ? null : incidencia.id)} aria-expanded={detalleAbierto}>
                              {detalleAbierto ? 'Ocultar' : 'Ver detalle'}
                            </Button>
                          </div>
                        </td>
                      </tr>
                      {detalleAbierto && (
                        <tr className={styles.detailRow}>
                          <td colSpan={esEncargado ? 7 : 6}>
                            <div className={styles.detailLayout}>
                              <section className={styles.detailMain} aria-label={`Detalle ${incidencia.codigo ?? incidencia.id}`}>
                                <div className={styles.detailHeading}>
                                  <div>
                                    <span className={styles.detailEyebrow}>Reporte de incidencia</span>
                                    <h3>{incidencia.codigo ?? `Incidencia ${incidencia.id}`}</h3>
                                  </div>
                                  <StatusTag tone={tonoEstado(incidencia.estado)}>{etiquetaEstado(incidencia.estado)}</StatusTag>
                                </div>
                                <dl className={styles.detailFacts}>
                                  <div><dt>Espacio</dt><dd>{incidencia.espacio?.codigo} · {incidencia.espacio?.nombre ?? 'Espacio eliminado'}</dd></div>
                                  <div><dt>Tipo</dt><dd>{textoTipo(incidencia.tipo)}</dd></div>
                                  <div><dt>Reportada por</dt><dd>{incidencia.reportante}</dd></div>
                                  <div><dt>Detectada</dt><dd>{fechaHora(incidencia.detectadaEn)}</dd></div>
                                  {incidencia.equipamientoAfectado && <div className={styles.factWide}><dt>Equipamiento afectado</dt><dd>{incidencia.equipamientoAfectado}</dd></div>}
                                  <div className={styles.factWide}><dt>Descripción</dt><dd>{incidencia.descripcion}</dd></div>
                                </dl>

                                <section className={styles.followup}>
                                  <h4>Seguimiento ({incidencia.comentarios?.length ?? 0})</h4>
                                  <div className={styles.timeline}>
                                    {(incidencia.comentarios ?? []).map((comentario) => (
                                      <article className={styles.comment} key={comentario.id}>
                                        <div className={styles.commentMeta}><strong>{comentario.autor}</strong><time>{fechaHora(comentario.fecha)}</time></div>
                                        <p>{comentario.texto}</p>
                                      </article>
                                    ))}
                                    {incidencia.solucion && <div className={styles.solution}><strong>Solución registrada</strong><p>{incidencia.solucion}</p></div>}
                                  </div>
                                </section>

                                {!esEncargado && (
                                  <div className={styles.commentForm}>
                                    <TextArea label="Comentario de seguimiento" value={comentarios[incidencia.id] ?? ''} onChange={(e) => setComentarios((actuales) => ({ ...actuales, [incidencia.id]: e.target.value }))} placeholder="Añade detalles útiles para el encargado…" rows={2} />
                                    <Button size="sm" onClick={() => guardarComentario(incidencia)} disabled={!comentarios[incidencia.id]?.trim()} isLoading={procesando === incidencia.id}>Agregar información</Button>
                                  </div>
                                )}
                              </section>

                              {esEncargado && (
                                <aside className={styles.managerPanel} aria-label="Acciones de seguimiento">
                                  <h3>Seguimiento y resolución</h3>
                                  <TextArea label="Comentario de seguimiento" value={comentarios[incidencia.id] ?? ''} onChange={(e) => setComentarios((actuales) => ({ ...actuales, [incidencia.id]: e.target.value }))} placeholder="Actualización para el reportante…" rows={3} />
                                  <Button size="sm" variant="outline" onClick={() => guardarComentario(incidencia)} disabled={!comentarios[incidencia.id]?.trim()} isLoading={procesando === incidencia.id}>Publicar comentario</Button>
                                  <div className={styles.resolveControls}>
                                    <Select label="Cambiar estado" value={incidencia.estado} onChange={(e) => guardarEstado(incidencia, e.target.value)} options={ESTADOS_INCIDENCIA} disabled={procesando === incidencia.id} />
                                    <TextArea label="Solución (obligatoria al resolver)" value={soluciones[incidencia.id] ?? incidencia.solucion ?? ''} onChange={(e) => setSoluciones((actuales) => ({ ...actuales, [incidencia.id]: e.target.value }))} placeholder="Describe la solución aplicada…" rows={4} />
                                    <Button onClick={() => guardarEstado(incidencia, 'resuelta')} disabled={incidencia.estado === 'resuelta'} isLoading={procesando === incidencia.id}>Cerrar como resuelta</Button>
                                  </div>
                                </aside>
                              )}
                            </div>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>}
    </ContentLayout>
  );
}
