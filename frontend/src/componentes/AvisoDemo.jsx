// Con estilos en línea porque sale en todas las páginas, y cada una trae sus hojas.
const ESTILO = {
  position: 'fixed',
  left: 8,
  bottom: 8,
  zIndex: 900,
  maxWidth: 'calc(100vw - 16px)',
  boxSizing: 'border-box',
  padding: '6px 12px',
  borderRadius: 6,
  background: '#3C2218',
  color: '#fff',
  font: '13px/1.4 Arial, sans-serif',
  textAlign: 'left',
  // No tapa los botones que queden debajo.
  pointerEvents: 'none',
};

/** Solo en la versión pública de demostración: se compila con VITE_DEMO=1 (ver vercel.json). */
export default function AvisoDemo() {
  return (
    <div style={ESTILO} role="note">
      Demostración: pedidos y pagos no reales.
    </div>
  );
}
