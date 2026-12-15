// Ruta por carretera desde donde está el turista (requisito RF-08). Se calcula en el propio
// celular con la red de datos/red.json: la ubicación no se envía ni se guarda en ningún lado.

import { t } from './idioma';

export type Punto = [number, number];
interface RedArchivo { nodos: number[]; clases: string[]; nombres: string[]; tramos: [number, number, number, number[], number, number][] }
interface Tramo { a: number; b: number; metros: number; linea: Punto[]; largo: number; clase: string; nombre: string }
export interface Red { nodos: Punto[]; tramos: Tramo[]; vecinos: { tramo: number; otro: number }[][] }

/**
 * Un trozo de la ruta, en el sentido del viaje: un tramo de la red (o parte de él, al inicio y al final).
 * «nodo» es el cruce donde termina (-1 en el último).
 */
export interface Pieza { tramo: number; linea: Punto[]; metros: number; clase: string; nombre: string; nodo: number }

/** Más lejos que esto de cualquier carretera conocida, se considera fuera de la zona del mapa. */
const LEJOS_M = 3000;

// Metros aproximados a esta latitud (la misma cuenta que herramientas/preparar_mapa.py).
export const metros = (p: Punto, q: Punto) => Math.hypot((p[0] - q[0]) * 109900, (p[1] - q[1]) * 110600);

let red: Promise<Red> | undefined;
export function cargarRed(): Promise<Red> {
  red ??= fetch('/datos/red.json').then((r) => {
    if (!r.ok) throw new Error(`red.json: ${r.status}`);
    return r.json() as Promise<RedArchivo>;
  }).then(({ nodos: planos, clases, nombres, tramos: crudos }) => {
    const nodos: Punto[] = [];
    for (let i = 0; i < planos.length; i += 2) nodos.push([planos[i], planos[i + 1]]);
    const vecinos: Red['vecinos'] = nodos.map(() => []);
    const tramos = crudos.map(([a, b, m, medio, clase, nombre], i) => {
      const linea: Punto[] = [nodos[a]];
      for (let k = 0; k < medio.length; k += 2) linea.push([medio[k], medio[k + 1]]);
      linea.push(nodos[b]);
      let largo = 0;
      for (let k = 1; k < linea.length; k++) largo += metros(linea[k - 1], linea[k]);
      vecinos[a].push({ tramo: i, otro: b });
      vecinos[b].push({ tramo: i, otro: a });
      return { a, b, metros: m, linea, largo: largo || 1, clase: clases[clase], nombre: nombres[nombre] };
    });
    return { nodos, tramos, vecinos };
  });
  red.catch(() => { red = undefined; }); // si falló (sin señal), se reintenta la próxima vez
  return red;
}

/** Punto de la red más cercano: en qué tramo cae, a cuántos metros del nodo «a» y a qué distancia está. */
function ubicarEnRed({ tramos }: Red, p: Punto) {
  let mejor = { tramo: -1, desdeA: 0, distancia: Infinity, punto: p, segmento: 0 };
  tramos.forEach((t, i) => {
    let recorrido = 0;
    for (let k = 1; k < t.linea.length; k++) {
      const [u, v] = [t.linea[k - 1], t.linea[k]];
      const dx = (v[0] - u[0]) * 109900, dy = (v[1] - u[1]) * 110600;
      const largo2 = dx * dx + dy * dy || 1;
      const f = Math.max(0, Math.min(1, (((p[0] - u[0]) * 109900) * dx + ((p[1] - u[1]) * 110600) * dy) / largo2));
      const q: Punto = [u[0] + (v[0] - u[0]) * f, u[1] + (v[1] - u[1]) * f];
      const d = metros(p, q);
      if (d < mejor.distancia) mejor = { tramo: i, desdeA: recorrido + Math.sqrt(largo2) * f, distancia: d, punto: q, segmento: k };
      recorrido += Math.sqrt(largo2);
    }
  });
  const t = tramos[mejor.tramo];
  // Las longitudes guardadas son las de la red sin simplificar: se reparte en esa proporción.
  const escala = t.metros / t.largo;
  return {
    ...mejor,
    hastaA: mejor.desdeA * escala,
    hastaB: (t.largo - mejor.desdeA) * escala,
    // Trozos del tramo a cada lado del punto, para dibujar la ruta exacta.
    haciaA: [mejor.punto, ...t.linea.slice(0, mejor.segmento).reverse()] as Punto[],
    haciaB: [mejor.punto, ...t.linea.slice(mejor.segmento)] as Punto[],
  };
}

/** Montículo binario mínimo para Dijkstra. */
class Cola {
  private datos: [number, number][] = [];
  get vacia() { return this.datos.length === 0; }
  poner(costo: number, nodo: number) {
    const d = this.datos;
    d.push([costo, nodo]);
    for (let i = d.length - 1; i > 0;) {
      const padre = (i - 1) >> 1;
      if (d[padre][0] <= d[i][0]) break;
      [d[padre], d[i]] = [d[i], d[padre]];
      i = padre;
    }
  }
  sacar(): [number, number] {
    const d = this.datos;
    const arriba = d[0];
    const ultimo = d.pop()!;
    if (d.length) {
      d[0] = ultimo;
      for (let i = 0; ;) {
        const [h1, h2] = [2 * i + 1, 2 * i + 2];
        let menor = i;
        if (h1 < d.length && d[h1][0] < d[menor][0]) menor = h1;
        if (h2 < d.length && d[h2][0] < d[menor][0]) menor = h2;
        if (menor === i) break;
        [d[menor], d[i]] = [d[i], d[menor]];
        i = menor;
      }
    }
    return arriba;
  }
}

export type ResultadoRuta =
  | { tipo: 'ruta'; via: Punto[]; metros: number; distanciaAVia: number; piezas: Pieza[] }
  | { tipo: 'fuera'; distancia: number }
  | { tipo: 'sin-camino' };

/** Camino más corto por carretera desde «origen» hasta «destino» (el punto donde se deja la carretera). */
export async function rutaDesde(origen: Punto, destino: Punto): Promise<ResultadoRuta> {
  const r = await cargarRed();
  const ini = ubicarEnRed(r, origen);
  if (ini.distancia > LEJOS_M) return { tipo: 'fuera', distancia: ini.distancia };
  const fin = ubicarEnRed(r, destino);
  const tIni = r.tramos[ini.tramo], tFin = r.tramos[fin.tramo];

  // Dijkstra desde el punto de partida, que entra a la red por los dos extremos de su tramo.
  const costo = new Float64Array(r.nodos.length).fill(Infinity);
  const previo = new Int32Array(r.nodos.length).fill(-1); // tramo por el que se llegó; -1 = desde el inicio
  const cola = new Cola();
  costo[tIni.a] = ini.hastaA; cola.poner(ini.hastaA, tIni.a);
  if (ini.hastaB < costo[tIni.b]) { costo[tIni.b] = ini.hastaB; cola.poner(ini.hastaB, tIni.b); }
  while (!cola.vacia) {
    const [c, n] = cola.sacar();
    if (c > costo[n]) continue;
    for (const { tramo, otro } of r.vecinos[n]) {
      const nuevo = c + r.tramos[tramo].metros;
      if (nuevo < costo[otro]) { costo[otro] = nuevo; previo[otro] = tramo; cola.poner(nuevo, otro); }
    }
  }

  // Se llega al destino por un extremo de su tramo, o directo si ambos puntos están en el mismo tramo.
  const opciones: { total: number; nodo: number; final: Punto[] }[] = [
    { total: costo[tFin.a] + fin.hastaA, nodo: tFin.a, final: [...fin.haciaA].reverse() },
    { total: costo[tFin.b] + fin.hastaB, nodo: tFin.b, final: [...fin.haciaB].reverse() },
  ];
  if (ini.tramo === fin.tramo) {
    const escala = tIni.metros / tIni.largo;
    const [d1, d2] = [ini.desdeA, fin.desdeA];
    const directo = tIni.linea.filter((_, k) => {
      const hasta = tIni.linea.slice(0, k + 1).reduce((s, p, j, a) => (j ? s + metros(a[j - 1], p) : 0), 0);
      return hasta > Math.min(d1, d2) && hasta < Math.max(d1, d2);
    });
    const tramo = d1 <= d2 ? directo : directo.reverse();
    opciones.push({ total: Math.abs(d2 - d1) * escala, nodo: -1, final: [ini.punto, ...tramo, fin.punto] });
  }
  const mejor = opciones.reduce((a, b) => (b.total < a.total ? b : a));
  if (!Number.isFinite(mejor.total)) return { tipo: 'sin-camino' };
  const pieza = (t: Tramo, tramo: number, linea: Punto[], m: number, nodo: number): Pieza =>
    ({ tramo, linea, metros: m, clase: t.clase, nombre: t.nombre, nodo });
  let piezas: Pieza[];
  if (mejor.nodo === -1) {
    piezas = [pieza(tIni, ini.tramo, mejor.final, mejor.total, -1)];
  } else {
    // Tramos recorridos, del destino hacia atrás; luego se dan vuelta.
    const cadena: Pieza[] = [];
    let n = mejor.nodo;
    while (previo[n] !== -1) {
      const t = r.tramos[previo[n]];
      const llegaPorB = t.b === n;
      cadena.push(pieza(t, previo[n], llegaPorB ? t.linea : [...t.linea].reverse(), t.metros, n));
      n = llegaPorB ? t.a : t.b;
    }
    const primera = n === tIni.a ? ini.haciaA : ini.haciaB; // del punto de partida al cruce n
    piezas = [
      pieza(tIni, ini.tramo, primera, n === tIni.a ? ini.hastaA : ini.hastaB, n),
      ...cadena.reverse(),
      pieza(tFin, fin.tramo, mejor.final, mejor.nodo === tFin.a ? fin.hastaA : fin.hastaB, -1),
    ];
  }
  const via: Punto[] = [];
  for (const p of piezas) via.push(...(via.length ? p.linea.slice(1) : p.linea));
  return { tipo: 'ruta', via, metros: mejor.total, distanciaAVia: ini.distancia, piezas };
}

/** Pide la ubicación al celular (con permiso de la persona). */
export function pedirUbicacion(): Promise<Punto> {
  return new Promise((ok, mal) => {
    if (!('geolocation' in navigator)) return mal(new Error(t('Este navegador no da la ubicación.', 'This browser cannot give your location.')));
    navigator.geolocation.getCurrentPosition(
      (p) => ok([p.coords.longitude, p.coords.latitude]),
      (e) => mal(new Error(e.code === e.PERMISSION_DENIED
        ? t('No diste permiso para usar tu ubicación. Puedes activarlo en la configuración del navegador.', 'You did not allow access to your location. You can turn it on in the browser settings.')
        : t('No se pudo obtener tu ubicación. Revisa que el GPS esté encendido e inténtalo de nuevo.', 'Your location could not be found. Check that GPS is on and try again.'))),
      { enableHighAccuracy: true, timeout: 20_000, maximumAge: 60_000 },
    );
  });
}
