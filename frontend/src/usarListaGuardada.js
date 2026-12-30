import { useEffect, useState } from 'react';
import { usarSesion } from './contexto/sesion.jsx';

function leer(clave) {
  if (!clave) return [];
  try {
    const guardada = JSON.parse(localStorage.getItem(clave));
    return Array.isArray(guardada) ? guardada : [];
  } catch {
    return [];
  }
}

/**
 * Lista que se conserva en el navegador, una por cuenta: al cerrar la sesión o entrar
 * con otra cuenta no se ve la de la anterior. Funciona como `useState`.
 */
export function usarListaGuardada(nombre) {
  const { usuario } = usarSesion();
  const clave = usuario ? `${nombre}-${usuario.id}` : null;
  const [estado, setEstado] = useState(() => ({ clave, lista: leer(clave) }));

  if (estado.clave !== clave) {
    // Lo que se añadió mientras se consultaba la sesión se suma a lo guardado.
    const pendientes = estado.clave === null ? estado.lista : [];
    setEstado({ clave, lista: [...leer(clave), ...pendientes] });
  }

  useEffect(() => {
    if (estado.clave) localStorage.setItem(estado.clave, JSON.stringify(estado.lista));
  }, [estado]);
  // Antes había una sola lista para todas las cuentas.
  useEffect(() => localStorage.removeItem(nombre), [nombre]);

  const setLista = (cambio) =>
    setEstado((actual) => ({
      ...actual,
      lista: typeof cambio === 'function' ? cambio(actual.lista) : cambio,
    }));
  return [estado.lista, setLista];
}
