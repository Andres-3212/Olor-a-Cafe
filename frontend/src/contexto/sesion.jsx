import { createContext, useContext, useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { api } from '../api.js';

const ContextoSesion = createContext(null);
export const usarSesion = () => useContext(ContextoSesion);

// Página que se abre al iniciar sesión.
export function paginaInicial({ es_admin, es_dueno }) {
  if (es_dueno) return '/dueno';
  return es_admin ? '/admin/pedidos' : '/principal';
}

export function ProveedorSesion({ children }) {
  const [usuario, setUsuario] = useState(null);
  const [cargando, setCargando] = useState(true);

  useEffect(() => {
    api
      .usuarioActual()
      .then(setUsuario)
      .catch((error) => console.error('No se pudo consultar la sesión:', error))
      .finally(() => setCargando(false));
  }, []);

  const iniciarSesion = async (credenciales) => setUsuario(await api.login(credenciales));
  const cerrarSesion = async () => {
    await api.logout();
    setUsuario(null);
  };

  const editarCuenta = async (datos) => setUsuario(await api.editarCuenta(datos));

  const guardarTelefono = async (telefono) => setUsuario(await api.guardarTelefono(telefono));

  // Cuando el servidor ya la cerró o venció.
  const olvidarSesion = () => setUsuario(null);

  return (
    <ContextoSesion
      value={{
        usuario,
        cargando,
        iniciarSesion,
        cerrarSesion,
        editarCuenta,
        guardarTelefono,
        olvidarSesion,
      }}
    >
      {children}
    </ContextoSesion>
  );
}

/**
 * Para las acciones que exigen una cuenta; quien solo visita puede mirar el sitio.
 *
 * - `exigirSesion()` devuelve true si hay sesión. Si no, avisa y lleva a iniciarla.
 * - `mostrarError(error)` muestra un error del servidor, o hace lo mismo que la
 *   anterior si la sesión venció.
 */
export function usarExigirSesion() {
  const { usuario, cargando, olvidarSesion } = usarSesion();
  const navegar = useNavigate();
  const { pathname } = useLocation();

  const pedirSesion = () => {
    alert('Debes iniciar sesión');
    navegar('/login', { state: { desde: pathname } });
  };

  return {
    exigirSesion: () => {
      // Mientras se consulta la sesión se deja seguir: el servidor decide.
      if (usuario || cargando) return true;
      pedirSesion();
      return false;
    },
    mostrarError: (error) => {
      if (error.estado !== 401) {
        alert(error.message);
        return;
      }
      olvidarSesion();
      pedirSesion();
    },
  };
}
