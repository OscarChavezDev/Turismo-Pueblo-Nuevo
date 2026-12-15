// Arranca la guía: página + API. Uso: npm run inicio
import { crearApp } from './app.ts';
import { abrirBase } from './base.ts';
import { cifrar, revisarClave } from './claves.ts';
import { BASE, HOST, leerRecursos, PROXY, PUERTO, SEGURO, SITIO } from './config.ts';

const recursos = leerRecursos();
const base = abrirBase(BASE, recursos);
// En alojamientos sin disco permanente (Render gratis) la base se borra al reiniciar:
// la cuenta del administrador se crea al arrancar con ADMIN_USUARIO y ADMIN_CLAVE.
const { ADMIN_USUARIO: usuario, ADMIN_CLAVE: clave } = process.env;
if (usuario && clave) {
  const problema = revisarClave(clave);
  if (problema) throw new Error(`ADMIN_CLAVE: ${problema}`);
  const cifrada = await cifrar(clave);
  const { changes } = base.prepare("UPDATE usuario SET clave = ?, rol = 'administrador' WHERE nombre = ?").run(cifrada, usuario);
  if (!changes) base.prepare("INSERT INTO usuario (nombre, clave, rol, creado) VALUES (?, ?, 'administrador', ?)").run(usuario, cifrada, new Date().toISOString());
}
const { n } = base.prepare('SELECT count(*) AS n FROM usuario').get() as { n: number };
if (!n) console.warn('Aún no hay cuentas municipales. Crea una con: npm run usuario -- crear <nombre> administrador');

const app = crearApp({ base, recursos, sitio: SITIO, seguro: SEGURO, proxy: PROXY, registro: true });
await app.listen({ port: PUERTO, host: HOST });

for (const senal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(senal, async () => {
    await app.close();
    base.close();
    process.exit(0);
  });
}
