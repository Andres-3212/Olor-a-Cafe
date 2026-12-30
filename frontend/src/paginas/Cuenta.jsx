import { useState } from 'react';
import { api } from '../api.js';
import { REGLAS_CONTRASENA } from '../componentes/Acceso.jsx';
import Encabezado from '../componentes/Encabezado.jsx';
import { usarExigirSesion, usarSesion } from '../contexto/sesion.jsx';
import movilCss from '../estilos/movil.css?inline';
import carritoCss from '../estilos/carrito.css?inline';
import cuentaCss from '../estilos/cuenta.css?inline';
import styleCss from '../estilos/style.css?inline';
import { CAMPO_TELEFONO } from '../formato.js';
import { usarEstilos } from '../usarEstilos.js';

const ESTILOS = [styleCss, carritoCss, cuentaCss, movilCss];

function Campo({ etiqueta, ayuda, ...input }) {
  return (
    <label>
      {etiqueta}
      <input {...input} />
      {ayuda && <small>{ayuda}</small>}
    </label>
  );
}

/** Formulario que muestra debajo si se guardó o por qué no. */
function Formulario({ titulo, boton, accion, exito, children }) {
  const { mostrarError } = usarExigirSesion();
  const [enviando, setEnviando] = useState(false);
  const [mensaje, setMensaje] = useState(null);

  const enviar = async (e) => {
    e.preventDefault();
    const formulario = e.currentTarget;
    setEnviando(true);
    setMensaje(null);
    try {
      await accion(Object.fromEntries(new FormData(formulario)), formulario);
      setMensaje({ tipo: 'exito', texto: exito });
    } catch (error) {
      if (error.estado === 401) mostrarError(error);
      else setMensaje({ tipo: 'error', texto: error.message });
    } finally {
      setEnviando(false);
    }
  };

  return (
    <form onSubmit={enviar}>
      <h2>{titulo}</h2>
      {children}
      {mensaje && (
        <p className={mensaje.tipo} role={mensaje.tipo === 'error' ? 'alert' : 'status'}>
          {mensaje.texto}
        </p>
      )}
      <button disabled={enviando}>{boton}</button>
    </form>
  );
}

function MisDatos() {
  const { usuario, editarCuenta } = usarSesion();
  const [correo, setCorreo] = useState(usuario.correo);
  const cambiaCorreo = correo.trim().toLowerCase() !== usuario.correo;

  return (
    <Formulario
      titulo="Mis datos"
      boton="Guardar cambios"
      exito="Tus datos se guardaron."
      accion={editarCuenta}
    >
      <Campo
        etiqueta="Nombre"
        name="nombre"
        defaultValue={usuario.nombre}
        autoComplete="name"
        maxLength={50}
        required
      />
      <Campo
        etiqueta="Correo electrónico"
        type="email"
        name="correo"
        value={correo}
        onChange={(e) => setCorreo(e.target.value)}
        autoComplete="email"
        maxLength={254}
        required
      />
      {cambiaCorreo && (
        <Campo
          etiqueta="Contraseña actual"
          ayuda="La necesitamos para cambiar el correo con el que inicias sesión."
          type="password"
          name="contrasena_actual"
          autoComplete="current-password"
          maxLength={200}
          required
        />
      )}
      <Campo
        etiqueta="Número telefónico"
        ayuda="Lo necesitas para hacer pedidos."
        defaultValue={usuario.telefono}
        {...CAMPO_TELEFONO}
      />
    </Formulario>
  );
}

function CambiarContrasena() {
  const cambiar = async ({ contrasena_actual, contrasena, repetida }, formulario) => {
    if (contrasena !== repetida) throw new Error('Las contraseñas nuevas no coinciden');
    await api.cambiarContrasena({ contrasena_actual, contrasena });
    formulario.reset();
  };

  return (
    <Formulario
      titulo="Cambiar contraseña"
      boton="Cambiar contraseña"
      exito="Tu contraseña cambió. Cerramos tu sesión en los demás dispositivos."
      accion={cambiar}
    >
      <Campo
        etiqueta="Contraseña actual"
        type="password"
        name="contrasena_actual"
        autoComplete="current-password"
        maxLength={200}
        required
      />
      <Campo
        etiqueta="Contraseña nueva"
        ayuda={`${REGLAS_CONTRASENA.title}.`}
        type="password"
        name="contrasena"
        autoComplete="new-password"
        {...REGLAS_CONTRASENA}
      />
      <Campo
        etiqueta="Repite la contraseña nueva"
        type="password"
        name="repetida"
        autoComplete="new-password"
        maxLength={200}
        required
      />
    </Formulario>
  );
}

export default function Cuenta() {
  usarEstilos(ESTILOS);
  return (
    <>
      <title>Mi cuenta</title>
      <Encabezado />
      <main className="mi-cuenta">
        <h1>Mi cuenta</h1>
        <div className="formularios">
          <MisDatos />
          <CambiarContrasena />
        </div>
      </main>
    </>
  );
}
