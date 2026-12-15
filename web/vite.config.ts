import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { defineConfig, type Plugin } from 'vite';

/** Escribe dist/sw.js con la lista de archivos que se guardan para usar la guía sin señal. */
function copiaSinSenal(): Plugin {
  return {
    name: 'copia-sin-senal',
    apply: 'build',
    closeBundle() {
      const dist = join(import.meta.dirname, 'dist');
      const archivos = readdirSync(dist, { recursive: true, withFileTypes: true })
        .filter((e) => e.isFile() && e.name !== 'sw.js')
        .map((e) => join(e.parentPath, e.name));
      const lista = Object.fromEntries(
        archivos.map((ruta) => [
          '/' + relative(dist, ruta).replaceAll('\\', '/'),
          createHash('sha256').update(readFileSync(ruta)).digest('hex').slice(0, 12),
        ]),
      );
      const plantilla = readFileSync(join(import.meta.dirname, 'src', 'sw.plantilla.js'), 'utf8');
      writeFileSync(join(dist, 'sw.js'), plantilla.replace('__ARCHIVOS__', JSON.stringify(lista)));
    },
  };
}

export default defineConfig({
  plugins: [copiaSinSenal()],
  worker: { format: 'es' },
  // En esta computadora, /api va al servidor propio (cd servidor && npm run inicio).
  server: { proxy: { '/api': 'http://127.0.0.1:8787' } },
  preview: { proxy: { '/api': 'http://127.0.0.1:8787' } },
  build: { target: 'es2022', chunkSizeWarningLimit: 1500 },
});
