import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { usarSesion } from '../contexto/sesion.jsx';
import menuUsuarioCss from '../estilos/menuUsuario.css?inline';
import { usarEstilos } from '../usarEstilos.js';
import { IconoUsuario } from './Iconos.jsx';

const ESTILOS = [menuUsuarioCss];

/** Icono de usuario: lleva a iniciar sesión o, si ya la hay, despliega un menú. */
export default function MenuUsuario() {
  usarEstilos(ESTILOS);
  const { usuario, cerrarSesion } = usarSesion();
  const navegar = useNavigate();
  const [abierto, setAbierto] = useState(false);
  const contenedor = useRef(null);
  const boton = useRef(null);

  useEffect(() => {
    if (!abierto) return;
    const alPulsar = (e) => {
      if (!contenedor.current?.contains(e.target)) setAbierto(false);
    };
    const alPulsarTecla = (e) => {
      if (e.key !== 'Escape') return;
      setAbierto(false);
      boton.current?.focus();
    };
    document.addEventListener('pointerdown', alPulsar);
    document.addEventListener('keydown', alPulsarTecla);
    return () => {
      document.removeEventListener('pointerdown', alPulsar);
      document.removeEventListener('keydown', alPulsarTecla);
    };
  }, [abierto]);

  if (!usuario) {
    return (
      <Link to="/login" aria-label="Perfil de usuario">
        <IconoUsuario />
      </Link>
    );
  }

  const salir = async () => {
    try {
      await cerrarSesion();
      navegar('/login');
    } catch (error) {
      alert(error.message);
    }
  };

  return (
    <div className="menu-usuario" ref={contenedor}>
      <button
        type="button"
        className="abrir"
        ref={boton}
        aria-label="Perfil de usuario"
        aria-expanded={abierto}
        onClick={() => setAbierto((valor) => !valor)}
      >
        <IconoUsuario />
      </button>
      {abierto && (
        <div className="desplegable">
          <Link to="/cuenta" onClick={() => setAbierto(false)}>
            Mi cuenta
          </Link>
          <button type="button" onClick={salir}>
            Cerrar sesión
          </button>
        </div>
      )}
    </div>
  );
}
