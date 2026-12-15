// Base de datos de la guía: un solo archivo SQLite (docs/02-diseno.md, sección 5).
// Usa el SQLite que trae Node, sin programas aparte.
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

export type Base = DatabaseSync;
export type Rol = 'administrador' | 'editor';
export const NIVELES = ['info', 'precaucion', 'cerrado'] as const;
export type Nivel = (typeof NIVELES)[number];

const ESQUEMA = `
  CREATE TABLE IF NOT EXISTS usuario (
    id INTEGER PRIMARY KEY,
    nombre TEXT NOT NULL UNIQUE COLLATE NOCASE,
    clave TEXT NOT NULL,
    rol TEXT NOT NULL CHECK (rol IN ('administrador', 'editor')),
    creado TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS sesion (
    huella TEXT PRIMARY KEY,
    usuario INTEGER NOT NULL REFERENCES usuario(id) ON DELETE CASCADE,
    vence TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS confirmacion (
    id INTEGER PRIMARY KEY,
    recurso TEXT NOT NULL,
    fecha TEXT NOT NULL,
    usuario INTEGER REFERENCES usuario(id) ON DELETE SET NULL
  );
  CREATE INDEX IF NOT EXISTS confirmacion_recurso ON confirmacion (recurso, fecha);
  CREATE TABLE IF NOT EXISTS aviso (
    id INTEGER PRIMARY KEY,
    recurso TEXT NOT NULL,
    nivel TEXT NOT NULL CHECK (nivel IN ('info', 'precaucion', 'cerrado')),
    texto_es TEXT NOT NULL,
    texto_en TEXT,
    inicio TEXT NOT NULL,
    fin TEXT,
    usuario INTEGER REFERENCES usuario(id) ON DELETE SET NULL
  );
`;

/** Abre (o crea) la base. Al crearla, los lugares quedan confirmados como aptos (regla RN-01). */
export function abrirBase(ruta: string, recursos: string[], ahora = new Date()): Base {
  if (ruta !== ':memory:') mkdirSync(dirname(ruta), { recursive: true });
  const base = new DatabaseSync(ruta);
  base.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 3000;');
  base.exec(ESQUEMA);
  const { n } = base.prepare('SELECT count(*) AS n FROM confirmacion').get() as { n: number };
  if (n === 0) {
    const poner = base.prepare('INSERT INTO confirmacion (recurso, fecha, usuario) VALUES (?, ?, NULL)');
    for (const r of recursos) poner.run(r, ahora.toISOString());
  }
  return base;
}
