import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.join(__dirname, '..', 'data');
const PLAYERS_JSON_PATH = path.join(__dirname, 'data', 'players.json');

let mode = 'json';
let sqliteDb = null;
let pgPool = null;

export async function initDatabase() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }

  // Optional PostgreSQL when DATABASE_URL is configured (e.g. Render Postgres)
  if (process.env.DATABASE_URL) {
    try {
      const { Pool } = await import('pg');
      pgPool = new Pool({
        connectionString: process.env.DATABASE_URL,
        ssl: process.env.NODE_ENV === 'production' ? { rejectUnauthorized: false } : false,
      });
      await pgPool.query(`
        CREATE TABLE IF NOT EXISTS match_history (
          id TEXT PRIMARY KEY,
          room_id TEXT NOT NULL,
          winner_name TEXT,
          summary_json TEXT NOT NULL,
          created_at TIMESTAMPTZ DEFAULT NOW()
        );
      `);
      mode = 'postgres';
      console.log('[DB] Connected to PostgreSQL for match persistence.');
      return mode;
    } catch (err) {
      console.warn('[DB] PostgreSQL unavailable, falling back to SQLite:', err.message);
      pgPool = null;
    }
  }

  // Local SQLite via built-in node:sqlite (zero native compilation required)
  try {
    const { DatabaseSync } = await import('node:sqlite');
    const dbPath = path.join(DATA_DIR, 'arena.db');
    sqliteDb = new DatabaseSync(dbPath);
    sqliteDb.exec(`
      CREATE TABLE IF NOT EXISTS match_history (
        id TEXT PRIMARY KEY,
        room_id TEXT NOT NULL,
        winner_name TEXT,
        summary_json TEXT NOT NULL,
        created_at TEXT NOT NULL
      );
    `);
    mode = 'sqlite';
    console.log(`[DB] Initialized local SQLite database at ${dbPath}`);
    return mode;
  } catch (err) {
    console.warn('[DB] SQLite unavailable, using JSON persistence:', err.message);
    mode = 'json';
    return mode;
  }
}

export function loadPlayersCatalog() {
  const raw = fs.readFileSync(PLAYERS_JSON_PATH, 'utf8');
  return JSON.parse(raw);
}

export async function saveMatchSummary(summary) {
  const recordId = summary.matchId || `M-${Date.now()}`;
  const payload = JSON.stringify(summary);
  const createdAt = new Date().toISOString();

  try {
    if (mode === 'postgres' && pgPool) {
      await pgPool.query(
        'INSERT INTO match_history (id, room_id, winner_name, summary_json, created_at) VALUES ($1, $2, $3, $4, $5) ON CONFLICT (id) DO NOTHING',
        [recordId, summary.roomId, summary.winnerName || 'Tie', payload, createdAt]
      );
      return;
    }
    if (mode === 'sqlite' && sqliteDb) {
      const stmt = sqliteDb.prepare(
        'INSERT OR IGNORE INTO match_history (id, room_id, winner_name, summary_json, created_at) VALUES (?, ?, ?, ?, ?)'
      );
      stmt.run(recordId, summary.roomId, summary.winnerName || 'Tie', payload, createdAt);
      return;
    }
    const historyFile = path.join(DATA_DIR, 'match-history.json');
    const existing = fs.existsSync(historyFile) ? JSON.parse(fs.readFileSync(historyFile, 'utf8')) : [];
    existing.unshift({ id: recordId, ...summary, createdAt });
    fs.writeFileSync(historyFile, JSON.stringify(existing.slice(0, 50), null, 2));
  } catch (err) {
    console.warn('[DB] Failed to save match summary:', err.message);
  }
}

export async function getRecentMatches(limit = 10) {
  try {
    if (mode === 'postgres' && pgPool) {
      const res = await pgPool.query(
        'SELECT summary_json, created_at FROM match_history ORDER BY created_at DESC LIMIT $1',
        [limit]
      );
      return res.rows.map((r) => ({ ...JSON.parse(r.summary_json), createdAt: r.created_at }));
    }
    if (mode === 'sqlite' && sqliteDb) {
      const stmt = sqliteDb.prepare(
        'SELECT summary_json, created_at FROM match_history ORDER BY created_at DESC LIMIT ?'
      );
      return stmt.all(limit).map((r) => ({ ...JSON.parse(r.summary_json), createdAt: r.created_at }));
    }
    const historyFile = path.join(DATA_DIR, 'match-history.json');
    if (!fs.existsSync(historyFile)) return [];
    return JSON.parse(fs.readFileSync(historyFile, 'utf8')).slice(0, limit);
  } catch {
    return [];
  }
}

export async function closeDatabase() {
  if (pgPool) {
    await pgPool.end().catch(() => {});
  }
  if (sqliteDb) {
    try {
      sqliteDb.close();
    } catch {
      // ignore
    }
  }
}

export function getDbMode() {
  return mode;
}
