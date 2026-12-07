import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import type { Database } from './driver.ts';

export async function openLocalDatabase(
  directory?: string,
  migrations = join(process.cwd(), 'netlify/database/migrations'),
): Promise<Database & { close(): Promise<void> }> {
  const engine = new PGlite(directory);
  try {
    await engine.waitReady;
    await engine.exec('CREATE TABLE IF NOT EXISTS local_migrations (name text PRIMARY KEY)');
    for (const name of (await readdir(migrations)).filter(file => file.endsWith('.sql')).sort()) {
      const { rows } = await engine.query('SELECT 1 FROM local_migrations WHERE name = $1', [name]);
      if (rows.length) continue;
      const sql = await readFile(join(migrations, name), 'utf8');
      await engine.transaction(async tx => {
        await tx.exec(sql);
        await tx.query('INSERT INTO local_migrations (name) VALUES ($1)', [name]);
      });
    }
    return {
      query: (sql, parameters) => engine.query(sql, parameters),
      transaction: work => engine.transaction(work),
      close: () => engine.close(),
    };
  } catch (error) {
    await engine.close();
    throw error;
  }
}
