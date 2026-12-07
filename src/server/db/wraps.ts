import { createHash, createHmac, randomUUID } from 'node:crypto';
import type { WrapCopy } from '../ai.ts';
import type { WrapData } from '../stats.ts';
import type { Connection, Database } from './driver.ts';

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const LEASE_MS = 75_000;

type Admission =
  | { kind: 'cached'; id: string }
  | { kind: 'busy'; retryAfter: number }
  | { kind: 'limited'; retryAfter: number }
  | { kind: 'admitted'; token: string };

interface WrapRow extends WrapData {
  id: string;
  dataHash: string;
  createdAt: string | Date;
  viewCount: number;
  ai: WrapCopy;
}

const fields = `id, data_hash AS "dataHash", created_at AS "createdAt", view_count AS "viewCount",
  profile, projects, coverage, stats, ai`;

async function freshId(db: Connection, username: string, now: Date) {
  const { rows } = await db.query<{ id: string }>(`
    SELECT w.id FROM profiles p JOIN wraps w ON w.id = p.latest_wrap_id
    WHERE p.username = $1 AND w.checked_at > $2
  `, [username, new Date(now.getTime() - DAY)]);
  return rows[0]?.id ?? null;
}

export function wrapRepository(db: Database, settings: {
  ipLimit?: number;
  dailyLimit?: number;
  ipSalt?: string;
} = {}) {
  const { ipLimit = 5, dailyLimit = 30, ipSalt } = settings;

  return {
    async admit(username: string, ip: string, now: Date): Promise<Admission> {
      const cached = await freshId(db, username, now);
      if (cached) return { kind: 'cached', id: cached };

      const ipHash = (ipSalt ? createHmac('sha256', ipSalt) : createHash('sha256')).update(ip).digest('hex');
      return db.transaction(async tx => {
        await tx.query('SELECT id FROM generation_gate WHERE id = 1 FOR UPDATE');
        const existing = await freshId(tx, username, now);
        if (existing) return { kind: 'cached', id: existing };

        const lease = await tx.query<{ active: boolean }>(
          'SELECT expires_at > $2 AS active FROM generation_leases WHERE username = $1', [username, now]);
        if (lease.rows[0]?.active) return { kind: 'busy', retryAfter: 2 };

        await tx.query('DELETE FROM generation_leases WHERE expires_at <= $1', [now]);
        await tx.query('DELETE FROM generation_attempts WHERE started_at <= $1', [new Date(now.getTime() - DAY)]);
        const { rows } = await tx.query<{ daily: number; hourly: number; oldest: Date | string | null; ipOldest: Date | string | null }>(`
          SELECT count(*)::int AS daily, min(started_at) AS oldest,
            count(*) FILTER (WHERE ip_hash = $1 AND started_at > $2)::int AS hourly,
            min(started_at) FILTER (WHERE ip_hash = $1 AND started_at > $2) AS "ipOldest"
          FROM generation_attempts
        `, [ipHash, new Date(now.getTime() - HOUR)]);
        const { daily, hourly, oldest, ipOldest } = rows[0];
        const retryDaily = daily >= dailyLimit && oldest ? new Date(oldest).getTime() + DAY : 0;
        const retryIp = hourly >= ipLimit && ipOldest ? new Date(ipOldest).getTime() + HOUR : 0;
        if (retryDaily || retryIp) {
          return { kind: 'limited', retryAfter: Math.max(1, Math.ceil((Math.max(retryDaily, retryIp) - now.getTime()) / 1000)) };
        }

        const token = randomUUID();
        await tx.query('INSERT INTO generation_leases (username, token, expires_at) VALUES ($1, $2, $3)',
          [username, token, new Date(now.getTime() + LEASE_MS)]);
        await tx.query('INSERT INTO generation_attempts (ip_hash, started_at) VALUES ($1, $2)', [ipHash, now]);
        return { kind: 'admitted', token };
      });
    },

    async release(username: string, token: string) {
      await db.query('DELETE FROM generation_leases WHERE username = $1 AND token = $2', [username, token]);
    },

    async savedCopySource(username: string, hash: string) {
      const { rows } = await db.query<{ source: WrapCopy['source'] }>(
        "SELECT ai->>'source' AS source FROM wraps WHERE username = $1 AND data_hash = $2", [username, hash]);
      return rows[0]?.source ?? null;
    },

    async save(input: {
      username: string;
      token: string;
      hash: string;
      data: WrapData;
      ai: WrapCopy | null;
      now: Date;
    }) {
      const { username, token, hash, data, ai, now } = input;
      return db.transaction(async tx => {
        const lease = await tx.query('SELECT token FROM generation_leases WHERE username = $1 AND token = $2 FOR UPDATE', [username, token]);
        if (!lease.rows.length) throw new Error('Generation lease expired before the wrap was saved.');

        await tx.query(`
          INSERT INTO profiles (username, data) VALUES ($1, $2)
          ON CONFLICT (username) DO UPDATE SET data = EXCLUDED.data
        `, [username, JSON.stringify(data.profile)]);
        await tx.query('DELETE FROM projects WHERE username = $1', [username]);
        await tx.query(`
          INSERT INTO projects (username, slug, data)
          SELECT $1, item->>'slug', item FROM jsonb_array_elements($2::jsonb) AS entries(item)
        `, [username, JSON.stringify(data.projects)]);

        const refreshed = await tx.query<{ id: string }>(`
          UPDATE wraps SET checked_at = $3,
            ai = CASE WHEN ai->>'source' = 'fallback' THEN COALESCE($4::jsonb, ai) ELSE ai END
          WHERE username = $1 AND data_hash = $2 RETURNING id
        `, [username, hash, now, ai?.source === 'gateway' ? JSON.stringify(ai) : null]);
        let id = refreshed.rows[0]?.id;
        if (!id) {
          if (!ai) throw new Error('A new wrap requires generated or deterministic copy.');
          id = randomUUID();
          await tx.query(`
            INSERT INTO wraps (id, username, data_hash, profile, projects, coverage, stats, ai, created_at, checked_at)
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $9)
          `, [id, username, hash, JSON.stringify(data.profile), JSON.stringify(data.projects),
            JSON.stringify(data.coverage), JSON.stringify(data.stats), JSON.stringify(ai), now]);
        }

        await tx.query('UPDATE profiles SET latest_wrap_id = $2 WHERE username = $1', [username, id]);
        return id;
      });
    },

    async get(id: string, countView = false) {
      const sql = countView
        ? `UPDATE wraps SET view_count = view_count + 1 WHERE id = $1 RETURNING ${fields}`
        : `SELECT ${fields} FROM wraps WHERE id = $1`;
      const { rows } = await db.query<WrapRow>(sql, [id]);
      const row = rows[0];
      return row ? { ...row, createdAt: new Date(row.createdAt).toISOString() } : null;
    },
  };
}

export type WrapRepository = ReturnType<typeof wrapRepository>;
export type Wrap = NonNullable<Awaited<ReturnType<WrapRepository['get']>>>;
