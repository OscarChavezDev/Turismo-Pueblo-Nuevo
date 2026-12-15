// Contraseñas cifradas con scrypt: se guarda la sal y el resultado, nunca la contraseña.
import { randomBytes, scrypt, timingSafeEqual, type ScryptOptions } from 'node:crypto';

const OPCIONES: ScryptOptions = { N: 2 ** 15, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };
const LARGO = 32;

const derivar = (clave: string, sal: Buffer) =>
  new Promise<Buffer>((ok, mal) => scrypt(clave.normalize('NFC'), sal, LARGO, OPCIONES, (e, r) => (e ? mal(e) : ok(r))));

export async function cifrar(clave: string): Promise<string> {
  const sal = randomBytes(16);
  return `scrypt$${sal.toString('base64url')}$${(await derivar(clave, sal)).toString('base64url')}`;
}

export async function comprobar(clave: string, guardada: string): Promise<boolean> {
  const [tipo, sal, resultado] = guardada.split('$');
  if (tipo !== 'scrypt' || !sal || !resultado) return false;
  const esperado = Buffer.from(resultado, 'base64url');
  const obtenido = await derivar(clave, Buffer.from(sal, 'base64url'));
  return esperado.length === obtenido.length && timingSafeEqual(esperado, obtenido);
}

/** Para nombres que no existen: se hace el mismo trabajo, así la demora no delata qué cuentas hay. */
export const CLAVE_FALSA = 'scrypt$AAAAAAAAAAAAAAAAAAAAAA$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA';

/** Reglas mínimas para una contraseña nueva. Devuelve el problema, o nada si está bien. */
export function revisarClave(clave: string): string | undefined {
  if (clave.length < 10) return 'La contraseña debe tener al menos 10 caracteres.';
  if (clave.length > 200) return 'La contraseña es demasiado larga.';
  return undefined;
}
