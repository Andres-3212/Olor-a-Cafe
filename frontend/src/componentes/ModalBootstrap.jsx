import Modal from 'bootstrap/js/dist/modal';
import { useEffect, useRef } from 'react';

/** Modal de Bootstrap controlado por React. Se muestra mientras `abierto` sea true. */
export default function ModalBootstrap({ abierto, alCerrar, titulo, pie, children }) {
  const elemento = useRef(null);
  const modal = useRef(null);
  const cerrar = useRef(alCerrar);
  useEffect(() => {
    cerrar.current = alCerrar;
  });

  useEffect(() => {
    const nodo = elemento.current;
    // También se dispara al cerrar con Escape o pulsando fuera.
    const alOcultar = () => cerrar.current();
    modal.current = new Modal(nodo);
    nodo.addEventListener('hidden.bs.modal', alOcultar);
    return () => {
      nodo.removeEventListener('hidden.bs.modal', alOcultar);
      modal.current.dispose();
      // Por si se sale de la página con el modal abierto.
      document.body.classList.remove('modal-open');
      document.body.style.removeProperty('overflow');
      document.body.style.removeProperty('padding-right');
    };
  }, []);

  useEffect(() => {
    if (abierto) modal.current.show();
    else modal.current.hide();
  }, [abierto]);

  return (
    <div className="modal fade" tabIndex={-1} ref={elemento} aria-label={titulo}>
      <div className="modal-dialog">
        <div className="modal-content">
          <div className="modal-header">
            <h5 className="modal-title">{titulo}</h5>
            <button type="button" className="btn-close" data-bs-dismiss="modal" aria-label="Close" />
          </div>
          <div className="modal-body">{children}</div>
          <div className="modal-footer">
            <button type="button" className="btn btn-secondary" data-bs-dismiss="modal">
              Cancelar
            </button>
            {pie}
          </div>
        </div>
      </div>
    </div>
  );
}
