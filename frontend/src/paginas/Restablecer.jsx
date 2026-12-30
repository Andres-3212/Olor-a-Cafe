import { Link, useLocation, useNavigate } from 'react-router';
import { api } from '../api.js';
import { alEnviar, Campo, Logo, PaginaAcceso, REGLAS_CONTRASENA } from '../componentes/Acceso.jsx';
import { usarSesion } from '../contexto/sesion.jsx';

/** Página a la que lleva el enlace del correo: /restablecer#token */
export default function Restablecer() {
  const token = useLocation().hash.slice(1);
  const { olvidarSesion } = usarSesion();
  const navegar = useNavigate();

  const restablecer = async ({ contrasena, repetida }) => {
    if (contrasena !== repetida) throw new Error('Las contraseñas no coinciden');
    await api.restablecerContrasena({ token, contrasena });
    // El servidor cerró todas las sesiones de la cuenta.
    olvidarSesion();
    alert('Contraseña cambiada, ya puedes iniciar sesión');
    navegar('/login', { replace: true });
  };

  return (
    <PaginaAcceso
      panelIzquierdo={
        <>
          <h3>Elige una contraseña nueva</h3>
          <p>{REGLAS_CONTRASENA.title}</p>
        </>
      }
    >
      <form className="sign-in-form" onSubmit={alEnviar(restablecer)}>
        <Logo />
        <h2 className="title">Nueva contraseña</h2>
        {token ? (
          <>
            <Campo
              icono="fa-lock"
              type="password"
              placeholder="Contraseña nueva"
              name="contrasena"
              autoComplete="new-password"
              {...REGLAS_CONTRASENA}
            />
            <Campo
              icono="fa-lock"
              type="password"
              placeholder="Repite la contraseña"
              name="repetida"
              autoComplete="new-password"
              required
            />
            <input type="submit" value="Guardar" className="btn solid" />
          </>
        ) : (
          <p>El enlace está incompleto</p>
        )}
        <Link to="/recuperar">Solicitar otro enlace</Link>
      </form>
    </PaginaAcceso>
  );
}
