import { getDatabase } from '@netlify/database';
import type { Connection, Database } from './driver.ts';

export function openNetlifyDatabase(): Database {
  const { pool } = getDatabase();
  return {
    query: async <Row>(sql: string, parameters?: unknown[]) => {
      const { rows } = await pool.query(sql, parameters);
      return { rows: rows as Row[] };
    },
    async transaction<T>(work: (connection: Connection) => Promise<T>) {
      const client = await pool.connect();
      const connection: Connection = {
        query: async <Row>(sql: string, parameters?: unknown[]) => {
          const { rows } = await client.query(sql, parameters);
          return { rows: rows as Row[] };
        },
      };
      try {
        await client.query('BEGIN');
        const result = await work(connection);
        await client.query('COMMIT');
        return result;
      } catch (error) {
        await client.query('ROLLBACK');
        throw error;
      } finally {
        client.release();
      }
    },
  };
}
