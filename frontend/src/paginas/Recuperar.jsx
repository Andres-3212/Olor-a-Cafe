import { useState } from 'react';
import { Link } from 'react-router';
import { api } from '../api.js';
import { alEnviar, Campo, Logo, PaginaAcceso } from '../componentes/Acceso.jsx';

export default function Recuperar() {
  const [enviado, setEnviado] = useState(false);
  const [enviando, setEnviando] = useState(false);

  const solicitar = async (datos) => {
    setEnviando(true);
    try {
      await api.recuperarContrasena(datos);
      setEnviado(true);
    } finally {
      setEnviando(false);
    }
  };

  return (
    <PaginaAcceso
      panelIzquierdo={
        <>
          <h3>¿Olvidaste tu contraseña?</h3>
          <p>Te enviaremos un enlace para elegir una nueva</p>
        </>
      }
    >
      <form className="sign-in-form" onSubmit={alEnviar(solicitar)}>
        <Logo />
        <h2 className="title">Recuperar</h2>
        {enviado ? (
          <p role="status" style={{ textAlign: 'center', margin: '10px 0' }}>
            Si el correo está registrado, recibirás un enlace en unos minutos. Revisa también la
            carpeta de correo no deseado.
          </p>
        ) : (
          <>
            <Campo
              icono="fa-envelope"
              type="email"
              placeholder="Correo Electronico"
              name="correo"
              required
            />
            <input type="submit" value="Enviar" className="btn solid" disabled={enviando} />
          </>
        )}
        <Link to="/login">Volver a iniciar sesión</Link>
      </form>
    </PaginaAcceso>
  );
}
