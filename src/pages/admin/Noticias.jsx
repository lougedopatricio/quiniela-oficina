import { useState } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import { getNoticias, guardarNoticia, borrarNoticia } from '../../lib/api.js'
import Noticia from '../../components/Noticia.jsx'
import { useAsync, Cargando, AvisoError, Portada, Seccion, Vacio } from '../../components/ui.jsx'
import { fechaHora } from '../../lib/formato.js'

// ===========================================================================
// Escribir las noticias de la portada. Se guardan como borrador y se publican
// cuando se quiera; mientras se escribe, debajo se ve cómo quedará.
// ===========================================================================

const VACIA = { antetitulo: '', titulo: '', cuerpo: '', publicada: false }
const ANTETITULOS = ['Novedad', 'Crónica', 'La jornada', 'Sorpresa', 'El bote', 'Aviso']

export default function NoticiasAdmin() {
  const [recarga, setRecarga] = useState(0)
  const [editando, setEditando] = useState(null)
  const [aviso, setAviso] = useState(null)
  const [trabajando, setTrabajando] = useState(false)
  const lista = useAsync(() => getNoticias({ limite: 100 }), [recarga])

  const refrescar = () => setRecarga(n => n + 1)

  async function guardar(publicar) {
    if (!editando.titulo.trim()) return setAviso('Falta el titular.')
    setTrabajando(true)
    try {
      const publicada = publicar ?? editando.publicada
      await guardarNoticia({ ...editando, publicada })
      setAviso(publicada ? 'Publicada: ya sale en la portada.' : 'Guardada como borrador: solo la ves tú.')
      setEditando(null)
      refrescar()
    } catch (e) {
      setAviso(e.message)
    } finally {
      setTrabajando(false)
    }
  }

  async function borrar(n) {
    if (!confirm(`¿Borrar «${n.titulo}»? No se puede deshacer.`)) return
    try {
      await borrarNoticia(n.id)
      setAviso('Noticia borrada.')
      if (editando?.id === n.id) setEditando(null)
      refrescar()
    } catch (e) { setAviso(e.message) }
  }

  return (
    <>
      <Portada
        antetitulo="Redacción"
        titular="Noticias de la portada"
        entradilla="Lo que escribas aquí sale arriba en la portada, la última primero: novedades de la web, la crónica de la jornada, las sorpresas. Guárdala como borrador hasta que esté lista."
      />

      {aviso && <div className="aviso" style={{ marginTop: 20 }}>{aviso}</div>}

      {editando ? (
        <Seccion titulo={editando.id ? 'Editar noticia' : 'Nueva noticia'}
                 accion={
                   <span style={{ display: 'inline-flex', gap: 6, flexWrap: 'wrap' }}>
                     <button onClick={() => setEditando(null)} disabled={trabajando}>Cancelar</button>
                     <button onClick={() => guardar(false)} disabled={trabajando}>
                       {editando.publicada ? 'Despublicar' : 'Guardar borrador'}
                     </button>
                     <button className="principal" onClick={() => guardar(true)} disabled={trabajando}>
                       {editando.publicada ? 'Guardar' : 'Publicar'}
                     </button>
                   </span>
                 }>
          <div style={{ display: 'grid', gap: 12, padding: '16px 0', maxWidth: 720 }}>
            <label style={{ display: 'grid', gap: 4 }}>
              <span className="rotulo">Antetítulo (opcional)</span>
              <input value={editando.antetitulo ?? ''} maxLength={40} list="antetitulos"
                     onChange={e => setEditando({ ...editando, antetitulo: e.target.value })}
                     placeholder="Novedad, Crónica…" style={{ maxWidth: 260 }} />
              <datalist id="antetitulos">{ANTETITULOS.map(a => <option key={a} value={a} />)}</datalist>
            </label>
            <label style={{ display: 'grid', gap: 4 }}>
              <span className="rotulo">Titular</span>
              <input value={editando.titulo} maxLength={140}
                     onChange={e => setEditando({ ...editando, titulo: e.target.value })}
                     placeholder="Javi se corona en una jornada de locos"
                     style={{ fontFamily: 'var(--serif)', fontSize: 20 }} />
            </label>
            <label style={{ display: 'grid', gap: 4 }}>
              <span className="rotulo">Texto</span>
              <textarea value={editando.cuerpo} rows={12} maxLength={20000}
                        onChange={e => setEditando({ ...editando, cuerpo: e.target.value })}
                        style={{ resize: 'vertical', fontSize: 15, lineHeight: 1.5 }}
                        placeholder={'Deja una línea en blanco entre párrafos.\n\n**así** va en negrita y *así* en cursiva.\n- Una lista\n- se hace con guiones'} />
            </label>
            <span style={{ fontSize: 12.5, color: 'var(--tinta-3)' }}>
              Una línea en blanco separa párrafos. **negrita**, *cursiva*, listas con «- » y los enlaces se pegan tal cual.
            </span>
          </div>
          {(editando.titulo.trim() || editando.cuerpo.trim()) && (
            <>
              <div className="rotulo" style={{ marginTop: 6 }}>Así quedará</div>
              <div style={{ border: '1px dashed var(--regla-fuerte)', padding: '0 16px', marginTop: 6 }}>
                <Noticia noticia={{ ...editando, titulo: editando.titulo || 'Sin titular', publicada: true, publicada_at: editando.publicada_at ?? new Date().toISOString() }} grande />
              </div>
            </>
          )}
        </Seccion>
      ) : (
        <div style={{ marginTop: 20 }}>
          <button className="principal" onClick={() => { setEditando({ ...VACIA }); setAviso(null) }}>
            <Plus size={14} style={{ verticalAlign: -2, marginRight: 5 }} />Escribir una noticia
          </button>
        </div>
      )}

      <Seccion titulo="Todas las noticias" nota={lista.datos ? `${lista.datos.length}` : undefined}>
        {lista.cargando ? <Cargando filas={3} />
          : lista.error ? <AvisoError error={lista.error} />
          : lista.datos.length === 0 ? <Vacio>Todavía no hay ninguna. (Si ya habías escrito alguna y no sale, falta la migración 0035.)</Vacio>
          : (
            <div className="tabla-scroll">
              <table>
                <thead><tr><th>Titular</th><th>Estado</th><th></th></tr></thead>
                <tbody>
                  {lista.datos.map(n => (
                    <tr key={n.id}>
                      <td>
                        {n.antetitulo && <span className="rotulo" style={{ marginRight: 8 }}>{n.antetitulo}</span>}
                        <span style={{ fontFamily: 'var(--serif)', fontSize: 17 }}>{n.titulo}</span>
                      </td>
                      <td style={{ whiteSpace: 'nowrap', fontSize: 13 }}>
                        {n.publicada ? `Publicada · ${fechaHora(n.publicada_at)}` : <span className="etiqueta">Borrador</span>}
                      </td>
                      <td className="num" style={{ whiteSpace: 'nowrap' }}>
                        <button style={{ padding: '5px 9px' }}
                                onClick={() => { setEditando({ ...n, antetitulo: n.antetitulo ?? '' }); setAviso(null); window.scrollTo({ top: 0, behavior: 'smooth' }) }}>
                          Editar
                        </button>
                        <button style={{ padding: '5px 9px', marginLeft: 4 }} onClick={() => borrar(n)} title="Borrar">
                          <Trash2 size={14} />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
      </Seccion>
    </>
  )
}
