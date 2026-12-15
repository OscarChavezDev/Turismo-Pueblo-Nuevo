// Cuentas del personal municipal. La contraseña se escribe sin que se vea y nunca queda en el historial.
//   npm run usuario -- crear <nombre> <administrador|editor>
//   npm run usuario -- clave <nombre>       (cambiar contraseña)
//   npm run usuario -- lista
//   npm run usuario -- borrar <nombre>
import { createInterface } from 'node:readline';
import { abrirBase, type Rol } from './base.ts';
import { cifrar, revisarClave } from './claves.ts';
import { BASE, leerRecursos } from './config.ts';

function preguntarOculto(texto: string): Promise<string> {
  // Si la contraseña llega por una tubería (pruebas), se lee tal cual.
  const lector = createInterface({ input: process.stdin, output: process.stdout, terminal: process.stdin.isTTY });
  const escribir = (lector as unknown as { _writeToOutput: (s: string) => void });
  return new Promise((ok) => {
    lector.question(texto, (r) => { lector.close(); process.stdout.write('\n'); ok(r); });
    if (process.stdin.isTTY) escribir._writeToOutput = (s: string) => { if (s.includes(texto)) process.stdout.write(texto); };
  });
}

async function nuevaClave(): Promise<string> {
  const clave = await preguntarOculto('Contraseña: ');
  const problema = revisarClave(clave);
  if (problema) throw new Error(problema);
  if (process.stdin.isTTY && (await preguntarOculto('Repítela: ')) !== clave) throw new Error('Las contraseñas no coinciden.');
  return clave;
}

const [orden, nombre, rol] = process.argv.slice(2);
const base = abrirBase(BASE, leerRecursos());
try {
  if (orden === 'crear') {
    if (!nombre || !/^[\p{L}\p{N}._-]{3,40}$/u.test(nombre)) throw new Error('El nombre debe tener de 3 a 40 letras, números, punto o guion.');
    if (rol !== 'administrador' && rol !== 'editor') throw new Error('El rol debe ser administrador o editor.');
    if (base.prepare('SELECT 1 FROM usuario WHERE nombre = ?').get(nombre)) throw new Error('Ya existe una cuenta con ese nombre.');
    base.prepare('INSERT INTO usuario (nombre, clave, rol, creado) VALUES (?, ?, ?, ?)')
      .run(nombre, await cifrar(await nuevaClave()), rol as Rol, new Date().toISOString());
    console.log(`Cuenta «${nombre}» creada como ${rol}.`);
  } else if (orden === 'clave') {
    if (!base.prepare('SELECT 1 FROM usuario WHERE nombre = ?').get(nombre ?? '')) throw new Error('No existe esa cuenta.');
    base.prepare('UPDATE usuario SET clave = ? WHERE nombre = ?').run(await cifrar(await nuevaClave()), nombre);
    base.prepare('DELETE FROM sesion WHERE usuario = (SELECT id FROM usuario WHERE nombre = ?)').run(nombre);
    console.log('Contraseña cambiada; las sesiones abiertas de esa cuenta se cerraron.');
  } else if (orden === 'lista') {
    for (const u of base.prepare('SELECT nombre, rol, creado FROM usuario ORDER BY nombre').all()) console.log(`${u.nombre}\t${u.rol}\t${u.creado}`);
  } else if (orden === 'borrar') {
    const { changes } = base.prepare('DELETE FROM usuario WHERE nombre = ?').run(nombre ?? '');
    console.log(changes ? 'Cuenta borrada.' : 'No existe esa cuenta.');
  } else {
    console.log('Uso: npm run usuario -- crear <nombre> <administrador|editor> | clave <nombre> | lista | borrar <nombre>');
  }
} catch (error) {
  console.error((error as Error).message);
  process.exitCode = 1;
} finally {
  base.close();
}
