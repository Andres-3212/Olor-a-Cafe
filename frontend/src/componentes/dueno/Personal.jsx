import { useState } from 'react';
import { api } from '../../api.js';
import { usarExigirSesion } from '../../contexto/sesion.jsx';
import { usarConsulta } from '../../usarConsulta.js';
import { REGLAS_CONTRASENA } from '../Acceso.jsx';

const VACIO = { nombre: '', correo: '', contrasena: '' };

export default function Personal() {
  const { datos: personal, error, actualizar } = usarConsulta(api.personal, 30000);
  const { mostrarError } = usarExigirSesion();
  const [valores, setValores] = useState(VACIO);
  const [enviando, setEnviando] = useState(false);

  const campo = (nombre) => ({
    id: `personal-${nombre}`,
    className: 'form-control',
    required: true,
    value: valores[nombre],
    onChange: (e) => setValores((actuales) => ({ ...actuales, [nombre]: e.target.value })),
  });

  const registrar = async (e) => {
    e.preventDefault();
    setEnviando(true);
    try {
      try {
        await api.registrarPersonal(valores);
      } catch (fallo) {
        if (fallo.estado !== 409) throw fallo;
        const convertir = confirm(
          `${valores.correo} ya tiene una cuenta de cliente. ¿Convertirla en administradora? ` +
            'Su nombre y su contraseña se reemplazarán por los que escribiste.',
        );
        if (!convertir) return;
        await api.registrarPersonal({ ...valores, convertir: true });
      }
      setValores(VACIO);
      await actualizar();
    } catch (fallo) {
      mostrarError(fallo);
    } finally {
      setEnviando(false);
    }
  };

  const quitar = async ({ id, nombre, correo }) => {
    if (!confirm(`¿Quitar el acceso de administrador a ${nombre} (${correo})?`)) return;
    try {
      await api.quitarPersonal(id);
      await actualizar();
    } catch (fallo) {
      mostrarError(fallo);
    }
  };

  return (
    <div className="personal">
      <section>
        <h2>Administradores</h2>
        {error && <div className="alert alert-danger">{error}</div>}
        {!personal && !error && <p className="nota">Cargando personal...</p>}
        {personal && (
          <div className="table-responsive">
            <table className="table align-middle">
              <thead>
                <tr>
                  <th scope="col">Nombre</th>
                  <th scope="col">Correo</th>
                  <th scope="col">Acceso</th>
                </tr>
              </thead>
              <tbody>
                {personal.map((persona) => (
                  <tr key={persona.id}>
                    <td>{persona.nombre}</td>
                    <td>{persona.correo}</td>
                    <td>
                      {persona.es_dueno ? (
                        'Dueño'
                      ) : (
                        <button
                          type="button"
                          className="btn btn-sm btn-outline-danger"
                          aria-label={`Quitar acceso a ${persona.nombre}`}
                          onClick={() => quitar(persona)}
                        >
                          Quitar acceso
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section>
        <h2>Registrar administrador</h2>
        <form onSubmit={registrar} autoComplete="off">
          <label htmlFor="personal-nombre">Nombre</label>
          <input type="text" maxLength={50} {...campo('nombre')} />
          <label htmlFor="personal-correo">Correo</label>
          <input type="email" maxLength={254} {...campo('correo')} />
          <label htmlFor="personal-contrasena">Contraseña</label>
          <input
            type="password"
            autoComplete="new-password"
            aria-describedby="personal-reglas"
            {...REGLAS_CONTRASENA}
            {...campo('contrasena')}
          />
          <p id="personal-reglas" className="nota">
            {REGLAS_CONTRASENA.title}.
          </p>
          <button type="submit" className="btn btn-principal" disabled={enviando}>
            Registrar
          </button>
        </form>
        <p className="nota">
          Entrará por «¿Eres administrador?» y podrá editar productos y precios, pero no ver este
          panel.
        </p>
      </section>
    </div>
  );
}
