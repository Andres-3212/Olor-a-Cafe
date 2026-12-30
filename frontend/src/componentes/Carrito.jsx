import { useState } from 'react';
import { useNavigate } from 'react-router';
import { usarCarrito } from '../contexto/carrito.jsx';
import { usarExigirSesion, usarSesion } from '../contexto/sesion.jsx';
import { CAMPO_TELEFONO } from '../formato.js';

// Fijo a la pantalla, como el encabezado: si no, al bajar por la página el
// carrito se abriría arriba, fuera de la vista.
const FIJO = { position: 'fixed', maxHeight: 'calc(100vh - 160px)', overflowY: 'auto' };

export default function Carrito() {
  const { articulos, total, abierto, quitar, confirmarPedido } = usarCarrito();
  const [enviando, setEnviando] = useState(false);
  const { exigirSesion, mostrarError } = usarExigirSesion();
  const { usuario, guardarTelefono } = usarSesion();
  const navegar = useNavigate();
  // Obligatorio para pedir: se pide una vez y queda en la cuenta.
  const faltaTelefono = articulos.length > 0 && Boolean(usuario) && !usuario.telefono;

  const pagar = async (e) => {
    e.preventDefault();
    const telefono = new FormData(e.currentTarget).get('telefono');
    if (articulos.length === 0) {
      alert('El carrito está vacío.');
      return;
    }
    if (!exigirSesion()) return;
    setEnviando(true);
    try {
      if (faltaTelefono) await guardarTelefono(telefono);
      const pedido = await confirmarPedido();
      navegar(`/pago/${pedido.id}`);
    } catch (error) {
      mostrarError(error);
    } finally {
      setEnviando(false);
    }
  };

  return (
    <div id="cartMenu" className={`cart-menu ${abierto ? 'show' : ''}`} style={FIJO}>
      <h2>Carrito de Compras</h2>
      <ul id="cartItems">
        {articulos.map((articulo, i) => (
          <li key={i}>
            {articulo.nombre} - ${articulo.precio.toFixed(2)}{' '}
            <button onClick={() => quitar(i)}>X</button>
          </li>
        ))}
      </ul>
      <p id="total">Total: ${total.toFixed(2)}</p>
      <form onSubmit={pagar}>
        {faltaTelefono && (
          <label style={{ display: 'block', marginBottom: 12 }}>
            Tu número telefónico, para avisarte del pedido
            <input
              {...CAMPO_TELEFONO}
              required
              style={{ width: '100%', boxSizing: 'border-box', marginTop: 4, padding: 8, fontSize: 16 }}
            />
          </label>
        )}
        <button disabled={enviando}>Proceder al pago</button>
      </form>
    </div>
  );
}
