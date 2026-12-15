// Modelos sencillos de pocas caras, hechos a mano. Medidas en proporción: la casa ocupa una
// caja de 1×1×1 y cada copia la estira a su tamaño real. x = largo, y = fondo, z = alto.
// Cada vértice: posición (3), normal (3), color (3) y 1 si usa ese color o 0 si usa la paleta.

export type Modelo = Float32Array<ArrayBuffer>;
type V = [number, number, number];
type Color = string | null; // null: color de la paleta de cada copia

const aRgb = (c: Color) => (c ? [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16) / 255).concat(1) : [0, 0, 0, 0]);

class Taller {
  private datos: number[] = [];

  tri(a: V, b: V, c: V, color: Color) {
    const [ux, uy, uz] = b.map((v, i) => v - a[i]);
    const [vx, vy, vz] = c.map((v, i) => v - a[i]);
    const n = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
    const largo = Math.hypot(...n) || 1;
    for (const p of [a, b, c]) this.datos.push(...p, ...n.map((v) => v / largo), ...aRgb(color));
    return this;
  }
  cara(a: V, b: V, c: V, d: V, color: Color) {
    return this.tri(a, b, c, color).tri(a, c, d, color);
  }
  caja([x0, y0, z0]: V, [x1, y1, z1]: V, color: Color) {
    return this
      .cara([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], color)
      .cara([x1, y1, z0], [x0, y1, z0], [x0, y1, z1], [x1, y1, z1], color)
      .cara([x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1], color)
      .cara([x0, y1, z0], [x0, y0, z0], [x0, y0, z1], [x0, y1, z1], color)
      .cara([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], color);
  }
  /** Cuerpo redondo por anillos [radio, alto], con n lados. */
  torno(anillos: [number, number][], n: number, color: Color, [cx, cy]: [number, number] = [0, 0], bulto = 0) {
    const punto = (k: number, i: number): V => {
      const a = ((i % n) / n) * 2 * Math.PI + k * 0.5;
      const r = anillos[k][0] * (1 + bulto * Math.sin((i % n) * 2.4 + k * 1.7));
      return [cx + r * Math.cos(a), cy + r * Math.sin(a), anillos[k][1]];
    };
    for (let k = 0; k + 1 < anillos.length; k++) {
      for (let i = 0; i < n; i++) this.cara(punto(k, i), punto(k, i + 1), punto(k + 1, i + 1), punto(k + 1, i), color);
    }
    return this;
  }
  listo(): Modelo {
    return new Float32Array(this.datos);
  }
}

/** Techo a dos aguas con alero, del color de la paleta o fijo. */
function techo(t: Taller, color: Color, base: number, cima: number, alero = 0.09) {
  const x = 0.5 + alero * 0.6, y = 0.5 + alero, b = base - 0.04;
  return t
    .cara([-x, -y, b], [x, -y, b], [x, 0, cima], [-x, 0, cima], color)
    .cara([x, y, b], [-x, y, b], [-x, 0, cima], [x, 0, cima], color);
}

export function modeloCasa(): Modelo {
  const pared = '#fbeeda', zocalo = '#d9c0a0', t = new Taller();
  t.caja([-0.5, -0.5, -0.8], [0.5, 0.5, 0.08], zocalo); // baja del suelo para cubrir la pendiente
  t.caja([-0.5, -0.5, 0.08], [0.5, 0.5, 1], pared);
  for (const x of [-0.5, 0.5]) t.tri([x, -0.5, 1], [x, 0.5, 1], [x, 0, 1.55], pared);
  techo(t, null, 1, 1.6);
  const y = -0.512, ventana = '#6fb7cf';
  t.cara([-0.1, y, 0.06], [0.1, y, 0.06], [0.1, y, 0.72], [-0.1, y, 0.72], '#8a5a3b');
  for (const x of [-0.34, 0.34]) {
    t.cara([x - 0.09, y, 0.38], [x + 0.09, y, 0.38], [x + 0.09, y, 0.74], [x - 0.09, y, 0.74], ventana);
    t.cara([x + 0.09, -y, 0.38], [x - 0.09, -y, 0.38], [x - 0.09, -y, 0.74], [x + 0.09, -y, 0.74], ventana);
  }
  return t.listo();
}

/** Recreo abierto con techo de palma, como los de la laguna. */
export function modeloPalma(): Modelo {
  const t = new Taller().caja([-0.5, -0.5, -0.8], [0.5, 0.5, 0.12], '#b98a5a');
  for (const x of [-0.44, 0.44]) for (const y of [-0.42, 0.42]) t.caja([x - 0.03, y - 0.03, 0.12], [x + 0.03, y + 0.03, 1], '#8a6238');
  const paja = '#d8b36a', sombra = '#c49d55', x = 0.62, y = 0.62;
  const cumbre: [V, V] = [[-0.26, 0, 1.95], [0.26, 0, 1.95]];
  t.cara([-x, -y, 0.9], [x, -y, 0.9], cumbre[1], cumbre[0], paja).cara([x, y, 0.9], [-x, y, 0.9], cumbre[0], cumbre[1], paja);
  t.tri([x, -y, 0.9], [x, y, 0.9], cumbre[1], sombra).tri([-x, y, 0.9], [-x, -y, 0.9], cumbre[0], sombra);
  return t.listo();
}

/** Disco plano de radio 1 para las sombras del suelo. */
export function modeloDisco(): Modelo {
  const t = new Taller(), p = (i: number): V => [Math.cos((i / 12) * 2 * Math.PI), Math.sin((i / 12) * 2 * Math.PI), 0];
  for (let i = 0; i < 12; i++) t.tri([0, 0, 0], p(i), p(i + 1), null);
  return t.listo();
}

export function modeloArbol(): Modelo {
  return new Taller()
    .torno([[0.05, -0.15], [0.035, 0.45]], 4, '#8b6543')
    .torno([[0.14, 0.2], [0.36, 0.36], [0.4, 0.6], [0.24, 0.9], [0, 1]], 6, null, [0, 0], 0.1)
    .listo();
}

export function modeloPalmera(): Modelo {
  const t = new Taller().torno([[0.035, -0.15], [0.022, 0.8]], 4, '#a58560');
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * 2 * Math.PI, c = Math.cos(a), s = Math.sin(a), w = 0.075;
    const medio: V = [0.2 * c, 0.2 * s, 0.94], punta: V = [0.42 * c, 0.42 * s, 0.72];
    const izq: V = [medio[0] - w * s, medio[1] + w * c, 0.88], der: V = [medio[0] + w * s, medio[1] - w * c, 0.88];
    t.tri([0, 0, 0.8], der, medio, null).tri([0, 0, 0.8], medio, izq, null).tri(der, punta, medio, null).tri(medio, punta, izq, null);
  }
  return t.listo();
}

/** Renaco: copa muy ancha sostenida por raíces que bajan como columnas. */
export function modeloRenaco(): Modelo {
  const t = new Taller().torno([[0.1, -0.15], [0.06, 0.3], [0.1, 0.6]], 5, '#8f7a62');
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * 2 * Math.PI + 0.3, r = 0.2 + 0.1 * (i % 2);
    t.torno([[0.022, -0.15], [0.014, 0.6]], 3, '#a08a70', [r * Math.cos(a), r * Math.sin(a)]);
  }
  return t.torno([[0.3, 0.5], [0.56, 0.6], [0.5, 0.82], [0.24, 0.98], [0, 1]], 8, null, [0, 0], 0.12).listo();
}

/** Bote de paseo con toldo. Largo 1 sobre el eje x. */
export function modeloBote(): Modelo {
  const t = new Taller(), casco = '#f4ead8', borde = '#8a5a3b';
  const perfil: [number, number][] = [[-0.5, 0.3], [0.2, 0.5], [0.5, 0]];
  for (const lado of [-1, 1]) {
    for (let i = 0; i < 2; i++) {
      const [x0, y0] = perfil[i], [x1, y1] = perfil[i + 1];
      t.cara([x0 * 0.9, lado * y0 * 0.6, 0], [x1 * 0.9, lado * y1 * 0.6, 0], [x1, lado * y1, 0.4], [x0, lado * y0, 0.4], casco);
      t.cara([x0, lado * y0, 0.4], [x1, lado * y1, 0.4], [x1, lado * y1, 0.5], [x0, lado * y0, 0.5], null);
      t.tri([x0, 0, 0.25], [x0, lado * y0, 0.35], [x1, lado * y1, 0.35], borde);
      t.tri([x0, 0, 0.25], [x1, lado * y1, 0.35], [x1, 0, 0.25], borde);
    }
    for (const x of [-0.4, 0.15]) t.caja([x - 0.01, lado * 0.36 - 0.02, 0.4], [x + 0.01, lado * 0.36 + 0.02, 1.3], borde);
    t.cara([-0.46, lado * 0.46, 1.25], [0.22, lado * 0.46, 1.25], [0.22, 0, 1.5], [-0.46, 0, 1.5], null);
  }
  return t.listo();
}

export function modeloMuelle(): Modelo {
  const t = new Taller().caja([0, -0.5, 0.8], [1, 0.5, 1], '#c79b68');
  for (const x of [0.15, 0.5, 0.85]) for (const y of [-0.4, 0.4]) t.caja([x - 0.02, y - 0.1, -1], [x + 0.02, y + 0.1, 1.5], '#8a6238');
  return t.listo();
}

const ROCA = ['#9a9384', '#857f72', '#aaa291'];

/** Peñasco irregular para la catarata y la cueva. */
function roca(t: Taller, x: number, y: number, radio: number, alto: number, tono: number) {
  return t.torno([[radio * 1.1, -0.3], [radio, alto * 0.45], [radio * 0.7, alto * 0.85], [0, alto]], 6, ROCA[tono % 3], [x, y], 0.14);
}

/** Catarata: pared de roca, cortina de agua y poza. Mira hacia +x. */
export function modeloCaida(): Modelo {
  const t = new Taller();
  roca(t, -0.32, -0.42, 0.34, 1.05, 0);
  roca(t, -0.32, 0.42, 0.34, 1.12, 1);
  roca(t, -0.5, 0, 0.36, 1, 2);
  const agua = ['#f4fdff', '#cdeff6', '#ffffff', '#b9e7f1'];
  for (let i = 0; i < 4; i++) {
    const y0 = -0.15 + i * 0.075, y1 = y0 + 0.075, x = 0.02 + (i % 2) * 0.02;
    t.cara([x - 0.08, y0, 0.9], [x - 0.08, y1, 0.9], [-0.3, y1, 1], [-0.3, y0, 1], agua[i]);
    t.cara([x + 0.06, y0 - 0.02, 0.04], [x + 0.06, y1 + 0.02, 0.04], [x - 0.08, y1, 0.9], [x - 0.08, y0, 0.9], agua[i]);
  }
  t.torno([[0.46, 0.02], [0.4, 0.05], [0, 0.05]], 12, '#58c4d8', [0.36, 0]);
  t.torno([[0.15, 0.06], [0.1, 0.1], [0, 0.1]], 8, '#f4fdff', [0.1, 0]);
  roca(t, 0.5, -0.46, 0.12, 0.14, 1);
  roca(t, 0.24, 0.48, 0.14, 0.18, 0);
  return t.listo();
}

/** Boca de la cueva: peñasco metido en la ladera, con luz de linternas al fondo. Mira hacia +x. */
export function modeloCueva(): Modelo {
  const t = new Taller();
  roca(t, -0.2, -0.5, 0.36, 0.95, 1);
  roca(t, -0.2, 0.5, 0.36, 0.88, 0);
  roca(t, -0.36, 0, 0.5, 1.15, 2);
  roca(t, -0.05, -0.78, 0.2, 0.5, 2);
  roca(t, -0.05, 0.8, 0.22, 0.42, 1);
  const arco = (x: number, escala: number) => Array.from({ length: 9 }, (_, i): V => {
    const a = (i / 8) * Math.PI;
    return [x, 0.36 * escala * Math.cos(a), 0.66 * escala * Math.sin(a) ** 0.8];
  });
  // Anillos de color, del borde oscuro al fondo iluminado.
  const tonos = ['#1c1426', '#2b1b2f', '#4a2a35', '#8f4f33', '#f0b060'];
  const aros = [1, 0.8, 0.6, 0.4, 0.2].map((e, k) => arco(0.2 + k * 0.004, e));
  aros.forEach((aro, k) => {
    for (let i = 0; i < 8; i++) t.tri([aro[0][0], 0, 0], aro[i], aro[i + 1], tonos[k]);
  });
  const marco = arco(0.1, 1.4);
  for (let i = 0; i < 8; i++) t.cara(marco[i], marco[i + 1], aros[0][i + 1], aros[0][i], ROCA[i % 2]);
  // Matas sobre la entrada.
  for (const [x, y, z, r] of [[0.02, -0.42, 0.86, 0.17], [0.04, 0.05, 1.02, 0.2], [0, 0.45, 0.8, 0.18]]) {
    t.torno([[0, z - r * 0.7], [r, z], [r * 0.75, z + r * 0.5], [0, z + r * 0.8]], 6, '#4f9a4b', [x, y], 0.16);
  }
  return t.listo();
}
