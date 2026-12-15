import { Marker, type Map } from 'maplibre-gl';
import { TIPOS, type Lugar } from './lugares';

type Caja = [izquierda: number, arriba: number, derecha: number, abajo: number];
const ANCHO_PIN = 42, ALTO_PIN = 52;
const POSICIONES = ['abajo', 'derecha', 'izquierda', 'arriba'] as const;

const chocan = (a: Caja, b: Caja) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];
const cajaDelPin = (x: number, y: number): Caja => [x - ANCHO_PIN / 2, y - ALTO_PIN, x + ANCHO_PIN / 2, y];

/** Espacio que ocupa el nombre; (x, y) es la punta del pin, sobre el suelo. */
function cajaDelNombre(x: number, y: number, ancho: number, alto: number, posicion: string): Caja {
  const lado = ANCHO_PIN / 2 + 3, medio = y - ALTO_PIN + ANCHO_PIN / 2;
  switch (posicion) {
    case 'derecha': return [x + lado, medio - alto / 2, x + lado + ancho, medio + alto / 2];
    case 'izquierda': return [x - lado - ancho, medio - alto / 2, x - lado, medio + alto / 2];
    case 'arriba': return [x - ancho / 2, y - ALTO_PIN - 4 - alto, x + ancho / 2, y - ALTO_PIN - 4];
    default: return [x - ancho / 2, y + 4, x + ancho / 2, y + 4 + alto];
  }
}

/** Pines de los lugares, con nombres que no se tapan entre sí. */
export function agregarMarcadores(mapa: Map, lugares: Lugar[], alTocar: (lugar: Lugar) => void) {
  // Los lugares con vecinos más cercanos eligen primero dónde poner su nombre.
  const cercania = (a: Lugar) =>
    Math.min(...lugares.filter((b) => b !== a).map((b) => Math.hypot(a.lat - b.lat, a.lon - b.lon)));
  const puestos = lugares.toSorted((a, b) => cercania(a) - cercania(b)).map((lugar) => {
    const { color, icono } = TIPOS[lugar.tipo];
    const boton = document.createElement('button');
    boton.type = 'button';
    boton.className = 'lugar';
    boton.style.setProperty('--color', color);
    boton.innerHTML =
      `<span class="lugar-pin"></span><span class="lugar-icono"><svg viewBox="0 0 24 24" aria-hidden="true">${icono}</svg></span><span class="lugar-nombre"></span>`;
    const nombre = boton.querySelector<HTMLElement>('.lugar-nombre')!;
    nombre.textContent = lugar.nombre;
    boton.addEventListener('click', () => alTocar(lugar));
    const marca = new Marker({ element: boton, anchor: 'bottom' }).setLngLat([lugar.lon, lugar.lat]).addTo(mapa);
    return { boton, nombre, marca, ancho: nombre.offsetWidth, alto: nombre.offsetHeight };
  });

  function acomodar() {
    const { clientWidth: anchoMapa } = mapa.getContainer();
    const origen = mapa.getContainer().getBoundingClientRect();
    const centros = puestos.map((p) => {
      const r = p.boton.getBoundingClientRect();
      return { x: r.x - origen.x + r.width / 2, y: r.bottom - origen.y };
    });
    // El que está más cerca de quien mira va delante.
    puestos.forEach((p, i) => (p.boton.style.zIndex = String(Math.max(1, Math.round(centros[i].y)))));
    const ocupado: Caja[] = centros.map(({ x, y }) => cajaDelPin(x, y));
    puestos.forEach((p, i) => {
      const { x, y } = centros[i];
      // Se prueba primero la posición actual para que el nombre no salte de lado a lado.
      const actual = p.boton.dataset.nombre;
      const orden = [...POSICIONES].sort((a, b) => Number(b === actual) - Number(a === actual));
      const libre = orden.find((posicion) => {
        const caja = cajaDelNombre(x, y, p.ancho, p.alto, posicion);
        const cabe = caja[0] >= 4 && caja[2] <= anchoMapa - 4;
        return cabe && !ocupado.some((o, j) => j !== i && chocan(caja, o));
      });
      p.boton.dataset.nombre = libre ?? 'oculto';
      if (libre) ocupado.push(cajaDelNombre(x, y, p.ancho, p.alto, libre));
    });
  }

  let pendiente = 0;
  mapa.on('move', () => {
    pendiente ||= window.setTimeout(() => { pendiente = 0; acomodar(); }, 120);
  });
  mapa.on('idle', acomodar);
  acomodar();
}
