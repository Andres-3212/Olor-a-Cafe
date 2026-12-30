import { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router';
import { api } from '../api.js';
import { alEnviar, Campo, Logo, PaginaAcceso, REGLAS_CONTRASENA } from '../componentes/Acceso.jsx';
import { paginaInicial, usarSesion } from '../contexto/sesion.jsx';

export default function Login() {
  const { usuario, cargando, iniciarSesion } = usarSesion();
  const [registrando, setRegistrando] = useState(false);
  const navegar = useNavigate();
  // Página desde la que se pidió iniciar sesión, para volver a ella.
  const desde = useLocation().state?.desde;

  if (cargando) return null;
  if (usuario) {
    return <Navigate to={desde ?? paginaInicial(usuario)} replace />;
  }

  const registrar = async (datos) => {
    await api.registrar(datos);
    alert('Registrado exitosamente');
    navegar('/');
  };

  return (
    <PaginaAcceso
      registrando={registrando}
      panelIzquierdo={
        <>
          <h3>¿No tienes una cuenta?</h3>
          <p>Crea tu cuenta para usar todas las funciones</p>
          <button className="btn transparent" onClick={() => setRegistrando(true)}>
            Registrese
          </button>
        </>
      }
      panelDerecho={
        <>
          <h3>¿Ya tienes una cuenta?</h3>
          <p>Inicia sesión para usar todas las funciones</p>
          <button className="btn transparent" onClick={() => setRegistrando(false)}>
            Iniciar sesión
          </button>
        </>
      }
    >
      <form className="sign-in-form" onSubmit={alEnviar(iniciarSesion)}>
        <Logo />
        <h2 className="title">Iniciar sesión</h2>
        <Campo icono="fa-envelope" type="text" placeholder="Correo Electronico" name="correo" />
        <Campo icono="fa-lock" type="password" placeholder="Contraseña" name="contrasena" />
        <Link to="/recuperar">¿Olvidaste tu contraseña?</Link>
        <Link to="/admin/login">¿Eres administrador?</Link>
        <input type="submit" value="Iniciar sesión" className="btn solid" />
      </form>
      <form className="sign-up-form" onSubmit={alEnviar(registrar)}>
        <Logo />
        <h2 className="title">Crear Cuenta</h2>
        <Campo icono="fa-user" type="text" placeholder="Nombre" name="nombre" />
        <Campo icono="fa-envelope" type="email" placeholder="Correo Electronico" name="correo" />
        <Campo
          icono="fa-lock"
          type="password"
          placeholder="Contraseña"
          name="contrasena"
          {...REGLAS_CONTRASENA}
        />
        <Link to="/admin/login">¿Eres administrador?</Link>
        <input type="submit" className="btn" value="Registrarse" />
      </form>
    </PaginaAcceso>
  );
}
