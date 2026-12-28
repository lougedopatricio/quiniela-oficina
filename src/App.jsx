import { lazy, Suspense, useState } from 'react'
import { Routes, Route, NavLink, Navigate, useLocation } from 'react-router-dom'
import Inicio from './pages/Inicio.jsx'
import Jornadas from './pages/Jornadas.jsx'
import Jornada from './pages/Jornada.jsx'
import Perfil from './pages/Perfil.jsx'
import Bote from './pages/Bote.jsx'
import Saldos from './pages/Saldos.jsx'
import Entrar, { Contrasena } from './pages/Entrar.jsx'
import Jugar from './pages/Jugar.jsx'
import Ranking from './pages/Ranking.jsx'
import { MODO_DEMO } from './lib/supabase.js'
import { useSesion, salir, establecerPassword } from './lib/sesion.js'
import { Cargando } from './components/ui.jsx'
import { useCuentasSinFicha } from './lib/avisos.js'
import { useNoLeidos } from './lib/grada.js'

// Toda la trastienda se carga aparte. El importador arrastra SheetJS, que pesa
// más que el resto de la app junta, y el panel entero solo lo abre el
// administrador: la clasificación, que es lo que mira todo el mundo desde el
// móvil, no descarga nada de esto.
const Redaccion     = lazy(() => import('./pages/admin/Redaccion.jsx'))
const Participantes = lazy(() => import('./pages/admin/Participantes.jsx'))
const JornadasAdmin = lazy(() => import('./pages/admin/JornadasAdmin.jsx'))
const BoletosAdmin  = lazy(() => import('./pages/admin/Boletos.jsx'))
const Caja          = lazy(() => import('./pages/admin/Caja.jsx'))
const Importar      = lazy(() => import('./pages/admin/Importar.jsx'))
const ImprimirBoletos = lazy(() => import('./pages/admin/ImprimirBoletos.jsx'))
const CrearQuiniela = lazy(() => import('./pages/admin/CrearQuiniela.jsx'))
const Mensajes = lazy(() => import('./pages/admin/Mensajes.jsx'))
const Cuentas = lazy(() => import('./pages/admin/Cuentas.jsx'))
const Grada = lazy(() => import('./pages/Grada.jsx'))
const Tienda = lazy(() => import('./pages/Tienda.jsx'))
const NoticiasAdmin = lazy(() => import('./pages/admin/Noticias.jsx'))
const PuntosAdmin = lazy(() => import('./pages/admin/Puntos.jsx'))

const SECCIONES = [
  { a: '/',         txt: 'Portada' },
  { a: '/jugar',    txt: 'Jugar' },
  { a: '/ranking',  txt: 'Ranking' },
  { a: '/jornadas', txt: 'Jornadas' },
  { a: '/bote',     txt: 'El bote' },
  { a: '/saldos',   txt: 'Caja' },
  { a: '/grada',    txt: 'La grada' },
  { a: '/tienda',   txt: 'La tienda' },
  { a: '/perfil',   txt: 'Mi expediente' },
]

const hoy = new Intl.DateTimeFormat('es-ES', {
  weekday: 'long', day: 'numeric', month: 'long', year: 'numeric',
}).format(new Date())

export default function App() {
  const sesion = useSesion()
  // En demo se enseña el importador para poder probar la validación del Excel;
  // con base real, solo al admin. Esto decide qué se ve, no qué se puede hacer:
  // quien fuerce la ruta chocará igual con las policies RLS.
  const verAdmin = MODO_DEMO || sesion.esAdmin

  // Al pulsar "he olvidado mi contraseña" desde el correo, Supabase crea la
  // sesión sola y avisa con este evento. Se tapa toda la app hasta que se
  // establece la nueva, en vez de intentar llevar a una ruta concreta: el
  // enlace de recuperación usa el fragmento de la URL para sus propios
  // tokens, el mismo sitio que HashRouter usa para las rutas, y forzar una
  // convivencia entre los dos es más frágil que evitarla del todo.
  const { pathname } = useLocation()
  // Quien ha entrado y no tiene ficha no juega hasta que el administrador lo
  // asigne: se le avisa en todas las páginas hasta que no quede ninguno.
  const sinFicha = useCuentasSinFicha(verAdmin && !sesion.cargando, pathname)
  const noLeidos = useNoLeidos(MODO_DEMO ? null : sesion.jugador?.id ?? null, pathname === '/grada')

  if (sesion.recuperando) return <PantallaRecuperacion />

  // La hoja de boletos para imprimir va sin cabecera ni menú: lo que se ve es
  // lo que sale por la impresora.
  if (pathname.startsWith('/imprimir/')) {
    if (sesion.cargando) return <Cargando filas={4} />
    if (!verAdmin) return <Navigate to={sesion.user ? '/' : '/entrar'} replace />
    return (
      <Suspense fallback={<Cargando filas={4} />}>
        <Routes><Route path="/imprimir/:id" element={<ImprimirBoletos />} /></Routes>
      </Suspense>
    )
  }

  return (
    <div className="app">
      <header className="mancheta">
        <div className="mancheta-fila">
          <NavLink to="/" className="logotipo">
            <b>La Quiniela</b> <span>de la Oficina</span>
          </NavLink>
          <div className="fecha-cabecera" style={{ marginLeft: 'auto' }}>{hoy}</div>
          {!MODO_DEMO && (
            sesion.user
              ? <button onClick={salir} title={sesion.user.email}>Salir</button>
              : <NavLink to="/entrar" className="boton">Entrar</NavLink>
          )}
        </div>
      </header>

      <nav className="secciones">
        <div className="secciones-fila">
          {SECCIONES.map(s => (
            <NavLink key={s.a} to={s.a} end={s.a === '/'}
                     className={({ isActive }) => (isActive ? 'activo' : '')}>
              {s.txt}
              {s.a === '/grada' && noLeidos > 0 && <span className="contador-aviso" title="Mensajes nuevos en la grada">{noLeidos > 99 ? '99+' : noLeidos}</span>}
            </NavLink>
          ))}
          {verAdmin && (
            <NavLink to="/admin" className={({ isActive }) => (isActive ? 'activo' : '')}>
              Redacción
              {sinFicha.length > 0 && <span className="contador-aviso" title="Cuentas sin participante">{sinFicha.length}</span>}
            </NavLink>
          )}
        </div>
      </nav>

      <main className="contenido">
        {sesion.errorEnlace && !sesion.user && (
          <div className="aviso aviso-admin" role="alert">
            <span>{sesion.errorEnlace}</span>
            <NavLink to="/entrar" className="boton principal">Entrar</NavLink>
          </div>
        )}
        {verAdmin && sinFicha.length > 0 && pathname !== '/admin/participantes' && (
          <div className="aviso aviso-admin" role="status">
            <span>
              <strong>{sinFicha.length === 1 ? 'Alguien nuevo ha entrado' : `${sinFicha.length} cuentas nuevas han entrado`}</strong>
              {' '}sin ficha de participante: {sinFicha.slice(0, 3).map(c => c.email).join(', ')}
              {sinFicha.length > 3 ? ` y ${sinFicha.length - 3} más` : ''}. No juega{sinFicha.length === 1 ? '' : 'n'} hasta que lo{sinFicha.length === 1 ? '' : 's'} asignes.
            </span>
            <NavLink to="/admin/participantes" className="boton principal">Asignar</NavLink>
          </div>
        )}
        {MODO_DEMO && (
          <div className="aviso" style={{ marginBottom: 24 }}>
            <strong>Edición de muestra.</strong> Los nombres y los resultados son inventados,
            pero el dinero está repartido con las reglas de verdad.
          </div>
        )}

        <Routes>
          <Route path="/"               element={<Inicio />} />
          <Route path="/jugar"          element={<Jugar />} />
          <Route path="/ranking"        element={<Ranking />} />
          <Route path="/jornadas"       element={<Jornadas />} />
          <Route path="/jornada/:id"    element={<Jornada />} />
          <Route path="/bote"           element={<Bote />} />
          <Route path="/saldos"         element={<Saldos />} />
          <Route path="/grada"          element={<Suspense fallback={<Cargando filas={6} />}><Grada /></Suspense>} />
          <Route path="/tienda"         element={<Suspense fallback={<Cargando filas={6} />}><Tienda /></Suspense>} />
          <Route path="/perfil"         element={<Perfil />} />
          <Route path="/perfil/:id"     element={<Perfil />} />
          <Route path="/entrar"         element={<Entrar />} />
          <Route path="/contrasena"     element={<Contrasena />} />
          <Route path="/admin" element={
            verAdmin
              ? <Suspense fallback={<Cargando filas={4} />}><Redaccion /></Suspense>
              : sesion.cargando ? <Cargando filas={4} /> : <Navigate to={sesion.user ? '/' : '/entrar'} replace />
          }>
            <Route index element={<Navigate to="/admin/participantes" replace />} />
            <Route path="noticias"      element={<NoticiasAdmin />} />
            <Route path="puntos"        element={<PuntosAdmin />} />
            <Route path="participantes" element={<Participantes />} />
            <Route path="cuentas"       element={<Cuentas />} />
            <Route path="crear"         element={<CrearQuiniela />} />
            <Route path="mensajes"      element={<Mensajes />} />
            <Route path="jornadas"      element={<JornadasAdmin />} />
            <Route path="boletos"       element={<BoletosAdmin />} />
            <Route path="caja"          element={<Caja />} />
            <Route path="importar"      element={<Importar />} />
          </Route>
          <Route path="*"               element={<Navigate to="/" replace />} />
        </Routes>
      </main>

      <footer className="pie">
        <div className="pie-fila">
          <span>Resultados oficiales de Loterías y Apuestas del Estado</span>
        </div>
      </footer>
    </div>
  )
}

/** Se muestra sola, tapando toda la app, tras pulsar el enlace de recuperación. */
function PantallaRecuperacion() {
  const [password, setPassword] = useState('')
  const [repite, setRepite] = useState('')
  const [estado, setEstado] = useState(null)

  async function guardar(e) {
    e.preventDefault()
    if (password.length < 6) {
      return setEstado({ tipo: 'error', txt: 'La contraseña tiene que tener al menos 6 caracteres.' })
    }
    if (password !== repite) {
      return setEstado({ tipo: 'error', txt: 'Las dos contraseñas no coinciden.' })
    }
    setEstado({ tipo: 'trabajando', txt: 'Guardando…' })
    try {
      await establecerPassword(password)
      // Recarga limpia: vuelve a arrancar la sesión desde cero, ya sin la
      // bandera de recuperación, y con la contraseña nueva ya funcionando.
      window.location.href = window.location.origin + window.location.pathname
    } catch (err) {
      setEstado({ tipo: 'error', txt: err.message })
    }
  }

  return (
    <div className="app">
      <main className="contenido" style={{ maxWidth: 460 }}>
        <div className="titular" style={{ marginTop: 40 }}>Elige tu nueva contraseña</div>
        <p className="entradilla">Después de guardarla, entra con ella normalmente.</p>
        <form onSubmit={guardar} style={{ display: 'grid', gap: 14, marginTop: 22 }}>
          <label style={{ display: 'grid', gap: 6 }}>
            <span className="rotulo">Contraseña nueva</span>
            <input type="password" required value={password} onChange={e => setPassword(e.target.value)}
                   autoComplete="new-password" minLength={6} autoFocus />
          </label>
          <label style={{ display: 'grid', gap: 6 }}>
            <span className="rotulo">Repítela</span>
            <input type="password" required value={repite} onChange={e => setRepite(e.target.value)}
                   autoComplete="new-password" minLength={6} />
          </label>
          <button className="principal" type="submit" disabled={estado?.tipo === 'trabajando'}
                  style={{ justifySelf: 'start' }}>
            Guardar y entrar
          </button>
        </form>
        {estado && <div className="aviso" style={{ marginTop: 18 }}>{estado.txt}</div>}
      </main>
    </div>
  )
}
