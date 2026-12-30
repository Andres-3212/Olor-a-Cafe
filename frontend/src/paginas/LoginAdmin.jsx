import { Link, Navigate } from 'react-router';
import { alEnviar, Campo, Logo, PaginaAcceso } from '../componentes/Acceso.jsx';
import { paginaInicial, usarSesion } from '../contexto/sesion.jsx';

/** Sin registro: a los administradores los registra el dueño desde su panel. */
export default function LoginAdmin() {
  const { usuario, cargando, iniciarSesion } = usarSesion();

  if (cargando) return null;
  if (usuario?.es_admin) return <Navigate to={paginaInicial(usuario)} replace />;

  return (
    <PaginaAcceso
      panelIzquierdo={
        <>
          <h3>Panel de administración</h3>
          <p>Solo para cuentas autorizadas</p>
        </>
      }
    >
      <form
        className="sign-in-form"
        onSubmit={alEnviar((datos) => iniciarSesion({ ...datos, solo_admin: true }))}
      >
        <Logo />
        <h2 className="title">Administradores</h2>
        <Campo
          icono="fa-envelope"
          type="email"
          placeholder="Correo Electronico"
          name="correo"
          required
        />
        <Campo icono="fa-lock" type="password" placeholder="Contraseña" name="contrasena" required />
        <Link to="/recuperar">¿Olvidaste tu contraseña?</Link>
        <Link to="/login">¿Eres cliente?</Link>
        <input type="submit" value="Iniciar sesión" className="btn solid" />
      </form>
    </PaginaAcceso>
  );
}
