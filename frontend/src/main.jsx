import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router';
import App from './App.jsx';
import AvisoDemo from './componentes/AvisoDemo.jsx';
import { ProveedorCarrito } from './contexto/carrito.jsx';
import { ProveedorSesion } from './contexto/sesion.jsx';

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <BrowserRouter>
      <ProveedorSesion>
        <ProveedorCarrito>
          <App />
          {import.meta.env.VITE_DEMO === '1' && <AvisoDemo />}
        </ProveedorCarrito>
      </ProveedorSesion>
    </BrowserRouter>
  </StrictMode>,
);
