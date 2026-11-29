import { useEffect, useState } from 'react'
import { contarChatDesde, escucharChat } from './api.js'

// Mensajes de la grada que no has visto, para el número del menú. «Visto»
// es la última vez que abriste la grada en este navegador.
const CLAVE = 'quiniela:grada-visto'
const EVENTO = 'quiniela:grada-vista'

function leerVisto() {
  try {
    const v = localStorage.getItem(CLAVE)
    if (v) return v
  } catch { /* sin almacenamiento */ }
  // La primera vez: lo de los últimos tres días, para que se note que hay vida.
  return new Date(Date.now() - 3 * 864e5).toISOString()
}

export function marcarGradaVista() {
  try { localStorage.setItem(CLAVE, new Date().toISOString()) } catch { /* nada */ }
  window.dispatchEvent(new Event(EVENTO))
}

export function useNoLeidos(playerId, enLaGrada) {
  const [n, setN] = useState(0)
  const [vuelta, setVuelta] = useState(0)

  useEffect(() => {
    if (!playerId) return
    const otra = () => setVuelta(v => v + 1)
    const reloj = setInterval(otra, 120000)
    window.addEventListener(EVENTO, otra)
    const dejar = escucharChat(otra)
    return () => { clearInterval(reloj); window.removeEventListener(EVENTO, otra); dejar() }
  }, [playerId])

  useEffect(() => {
    if (!playerId || enLaGrada) { setN(0); return }
    let vivo = true
    contarChatDesde(leerVisto(), playerId).then(c => vivo && setN(c)).catch(() => {})
    return () => { vivo = false }
  }, [playerId, enLaGrada, vuelta])

  return n
}
