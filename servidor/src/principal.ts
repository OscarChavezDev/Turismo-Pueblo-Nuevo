// Arranca la guía: página + API. Uso: npm run inicio
import { crearApp } from './app.ts';
import { abrirBase } from './base.ts';
import { BASE, HOST, leerRecursos, PROXY, PUERTO, SEGURO, SITIO } from './config.ts';

const recursos = leerRecursos();
const base = abrirBase(BASE, recursos);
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
