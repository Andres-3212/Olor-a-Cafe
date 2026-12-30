import { useState } from 'react';

const granoAleatorio = () => ({
  top: `${Math.random() * 100}%`,
  left: `${Math.random() * 100}%`,
  transform: `rotate(${Math.random() * 360}deg)`,
});

/** Granos de café decorativos en posiciones aleatorias del fondo. */
export default function GranosCafe() {
  const [granos] = useState(() => Array.from({ length: 20 }, granoAleatorio));
  return (
    <div className="coffee-beans" aria-hidden="true">
      {granos.map((estilo, i) => (
        <div key={i} className="coffee-bean" style={estilo} />
      ))}
    </div>
  );
}
