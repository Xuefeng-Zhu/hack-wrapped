import { createHash, createHmac, randomUUID } from 'node:crypto';
import type { CopyGeneration, WrapCopy } from '../ai.ts';
import type { WrapData } from '../stats.ts';
import type { Connection, Database } from './driver.ts';

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const LEASE_MS = 75_000;

type Admission =
  | ({ kind: 'cached' } & SavedCopy)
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

type SavedCopy = Pick<WrapRow, 'id' | 'ai'>;
type CopyClaim =
  | { kind: 'missing' }
  | { kind: 'ready' | 'pending' | 'fallback'; ai: WrapCopy }
  | { kind: 'limited'; retryAfter: number }
  | { kind: 'claimed'; ai: WrapCopy; data: WrapData };

const fields = `id, data_hash AS "dataHash", created_at AS "createdAt", view_count AS "viewCount",
  profile, projects, coverage, stats, ai`;

async function freshWrap(db: Connection, username: string, now: Date) {
  const { rows } = await db.query<SavedCopy>(`
    SELECT w.id, w.ai FROM profiles p JOIN wraps w ON w.id = p.latest_wrap_id
    WHERE p.username = $1 AND w.checked_at > $2
  `, [username, new Date(now.getTime() - DAY)]);
  return rows[0];
}

export function wrapRepository(db: Database, settings: {
  ipLimit?: number;
  dailyLimit?: number;
  ipSalt?: string;
} = {}) {
  const { ipLimit = 5, dailyLimit = 30, ipSalt } = settings;

  return {
    async admit(username: string, ip: string, now: Date): Promise<Admission> {
      const cached = await freshWrap(db, username, now);
      if (cached) return { kind: 'cached', ...cached };

      const ipHash = (ipSalt ? createHmac('sha256', ipSalt) : createHash('sha256')).update(ip).digest('hex');
      return db.transaction(async tx => {
        await tx.query('SELECT id FROM generation_gate WHERE id = 1 FOR UPDATE');
        const existing = await freshWrap(tx, username, now);
        if (existing) return { kind: 'cached', ...existing };

        const lease = await tx.query<{ active: boolean }>(
          'SELECT expires_at > $2 AS active FROM generation_leases WHERE username = $1', [username, now]);
        if (lease.rows[0]?.active) return { kind: 'busy', retryAfter: 2 };

        await tx.query('DELETE FROM generation_leases WHERE expires_at <= $1', [now]);
        await tx.query('DELETE FROM generation_attempts WHERE started_at <= $1', [new Date(now.getTime() - HOUR)]);
        const { rows: [usage] } = await tx.query<{ count: number; oldest: Date | string | null }>(`
          SELECT count(*)::int, min(started_at) AS oldest FROM generation_attempts WHERE ip_hash = $1
        `, [ipHash]);
        if (usage.count >= ipLimit && usage.oldest) {
          return { kind: 'limited', retryAfter: Math.ceil((new Date(usage.oldest).getTime() + HOUR - now.getTime()) / 1000) };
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

    async save(input: {
      username: string;
      token: string;
      hash: string;
      data: WrapData;
      ai: WrapCopy;
      now: Date;
    }): Promise<SavedCopy> {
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

        const refreshed = await tx.query<SavedCopy>(`
          UPDATE wraps SET checked_at = $3 WHERE username = $1 AND data_hash = $2 RETURNING id, ai
        `, [username, hash, now]);
        let saved = refreshed.rows[0];
        if (!saved) {
          saved = { id: randomUUID(), ai };
          await tx.query(`
            INSERT INTO wraps (id, username, data_hash, profile, projects, coverage, stats, ai, created_at, checked_at)
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $9)
          `, [saved.id, username, hash, JSON.stringify(data.profile), JSON.stringify(data.projects),
            JSON.stringify(data.coverage), JSON.stringify(data.stats), JSON.stringify(ai), now]);
        }

        await tx.query('UPDATE profiles SET latest_wrap_id = $2 WHERE username = $1', [username, saved.id]);
        return saved;
      });
    },

    async claimCopy(id: string, now: Date): Promise<CopyClaim> {
      return db.transaction(async tx => {
        await tx.query('SELECT id FROM generation_gate WHERE id = 1 FOR UPDATE');
        const { rows: [row] } = await tx.query<WrapData & { ai: WrapCopy; started: boolean; failed: boolean }>(`
          SELECT profile, projects, coverage, stats, ai,
            ai_started_at IS NOT NULL AS started, ai_error IS NOT NULL AS failed
          FROM wraps WHERE id = $1 FOR UPDATE
        `, [id]);
        if (!row) return { kind: 'missing' };
        if (row.ai.source === 'gateway') return { kind: 'ready', ai: row.ai };
        if (row.started) return { kind: row.failed ? 'fallback' : 'pending', ai: row.ai };

        // Reserve a slot before the Gateway call. Keep the claim if the request fails or is interrupted.
        const { rows: [usage] } = await tx.query<{ count: number; oldest: Date | string | null }>(`
          SELECT count(*)::int, min(ai_started_at) AS oldest FROM wraps WHERE ai_started_at > $1
        `, [new Date(now.getTime() - DAY)]);
        if (usage.count >= dailyLimit && usage.oldest) {
          return { kind: 'limited', retryAfter: Math.ceil((new Date(usage.oldest).getTime() + DAY - now.getTime()) / 1000) };
        }

        await tx.query('UPDATE wraps SET ai_started_at = $2 WHERE id = $1', [id, now]);
        const { profile, projects, coverage, stats, ai } = row;
        return { kind: 'claimed', ai, data: { profile, projects, coverage, stats } };
      });
    },

    async completeCopy(id: string, result: CopyGeneration) {
      if (result.kind === 'generated') {
        await db.query('UPDATE wraps SET ai = $2 WHERE id = $1', [id, JSON.stringify(result.ai)]);
      } else {
        await db.query('UPDATE wraps SET ai_error = $2 WHERE id = $1', [id, JSON.stringify(result.error)]);
      }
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
