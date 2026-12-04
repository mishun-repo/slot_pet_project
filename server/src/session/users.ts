import fs from 'fs'
import path from 'path'
import { DatabaseSync } from 'node:sqlite'
import type { SymbolId } from '../game/types'

export interface LastSpin {
  wheels: SymbolId[]
  reel_position: [number, number, number]
}

export interface UserRecord {
  username: string
  password: string
  balance: number
  lastSpin: LastSpin | null
  createdAt: number
  updatedAt: number
}

const DATA_DIR = path.join(__dirname, '../../data')
const DB_FILE = path.join(DATA_DIR, 'app.db')

if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true })
}

const db = new DatabaseSync(DB_FILE)

db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;

  CREATE TABLE IF NOT EXISTS users (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    username    TEXT NOT NULL,
    username_lc TEXT NOT NULL UNIQUE, -- lowercased, for case-insensitive lookup
    password    TEXT NOT NULL,
    balance     REAL NOT NULL DEFAULT 10000,
    created_at  INTEGER NOT NULL,
    updated_at  INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS spin_history (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id       INTEGER NOT NULL,
    wheels        TEXT NOT NULL, -- JSON array of SymbolId
    reel_position TEXT NOT NULL, -- JSON [number, number, number]
    created_at    INTEGER NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

    CREATE INDEX IF NOT EXISTS idx_spin_history_user
    ON spin_history (user_id, created_at DESC, id DESC);
`)

/**
 * One-time migration from the legacy data/users.json store.
 * Only runs when the users table is still empty; the JSON file is left
 * untouched afterwards so it can serve as a backup.
 */
function migrateLegacyJson() {
  const LEGACY_FILE = path.join(DATA_DIR, 'users.json')
  if (!fs.existsSync(LEGACY_FILE)) return

  const count = (db.prepare('SELECT COUNT(*) AS c FROM users').get() as { c: number }).c
  if (count > 0) return

  let legacy: Record<string, unknown>
  try {
    legacy = JSON.parse(fs.readFileSync(LEGACY_FILE, 'utf-8') || '{}') as Record<string, unknown>
  } catch {
    return
  }

  const entries = Object.values(legacy) as Array<Partial<UserRecord>>
  if (entries.length === 0) return

  const insertUserMig = db.prepare(
    `INSERT INTO users (username, username_lc, password, balance, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?)`
  )
  const insertSpinMig = db.prepare(
    `INSERT INTO spin_history (user_id, wheels, reel_position, created_at)
     VALUES (?, ?, ?, ?)`
  )

  db.exec('BEGIN')
  try {
    for (const u of entries) {
      if (!u?.username || typeof u.password !== 'string') continue
      const createdAt = typeof u.createdAt === 'number' ? u.createdAt : Date.now()
      const updatedAt = typeof u.updatedAt === 'number' ? u.updatedAt : createdAt
      const balance = typeof u.balance === 'number' ? u.balance : 10000

      const res = insertUserMig.run(
        u.username,
        u.username.toLowerCase(),
        u.password,
        balance,
        createdAt,
        updatedAt
      )

      if (u.lastSpin?.wheels && u.lastSpin?.reel_position) {
        insertSpinMig.run(
          Number(res.lastInsertRowid),
          JSON.stringify(u.lastSpin.wheels),
          JSON.stringify(u.lastSpin.reel_position),
          updatedAt
        )
      }
    }
    db.exec('COMMIT')
  } catch {
    db.exec('ROLLBACK')
  }
}

migrateLegacyJson()

interface UserRow {
  id: number
  username: string
  password: string
  balance: number
  created_at: number
  updated_at: number
}

interface SpinRow {
  wheels: string
  reel_position: string
}

const selectByUsername = db.prepare(
  `SELECT id, username, password, balance, created_at, updated_at
     FROM users WHERE username_lc = ?`
)

const selectLatestSpin = db.prepare(
  `SELECT wheels, reel_position
     FROM spin_history
    WHERE user_id = ?
    ORDER BY created_at DESC, id DESC
    LIMIT 1`
)

const insertUser = db.prepare(
  `INSERT INTO users (username, username_lc, password, balance, created_at, updated_at)
   VALUES (?, ?, ?, ?, ?, ?)`
)

const insertSpin = db.prepare(
  `INSERT INTO spin_history (user_id, wheels, reel_position, created_at)
   VALUES (?, ?, ?, ?)`
)

const updateUserBalance = db.prepare(
  `UPDATE users SET balance = ?, updated_at = ? WHERE id = ?`
)

const upsertUser = db.prepare(
  `INSERT INTO users (username, username_lc, password, balance, created_at, updated_at)
   VALUES (?, ?, ?, ?, ?, ?)
   ON CONFLICT (username_lc) DO UPDATE SET
     password   = excluded.password,
     balance    = excluded.balance,
     updated_at = excluded.updated_at`
)

const deleteSpinHistory = db.prepare(
  `DELETE FROM spin_history WHERE user_id = ?`
)

function parseLastSpin(row: SpinRow | undefined): LastSpin | null {
  if (!row) return null
  return {
    wheels: JSON.parse(row.wheels) as SymbolId[],
    reel_position: JSON.parse(row.reel_position) as [number, number, number],
  }
}

function toUserRecord(row: UserRow): UserRecord {
  const spin = selectLatestSpin.get(row.id) as SpinRow | undefined
  return {
    username: row.username,
    password: row.password,
    balance: row.balance,
    lastSpin: parseLastSpin(spin),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

export function findUser(username: string): UserRecord | null {
  const row = selectByUsername.get(username.toLowerCase()) as UserRow | undefined
  return row ? toUserRecord(row) : null
}

export function createUser(username: string, password: string): UserRecord {
  const key = username.toLowerCase()

  if (selectByUsername.get(key)) {
    throw new Error('User already exists')
  }

  const now = Date.now()
  try {
    insertUser.run(username, key, password, 10000, now, now)
  } catch {
    // UNIQUE constraint on username_lc can still fire under a race
    throw new Error('User already exists')
  }

  return findUser(username)!
}

export function validateUser(username: string, password: string): UserRecord | null {
  const user = findUser(username)
  if (!user) return null
  if (user.password !== password) return null
  return user
}

export function updateUserState(
  username: string,
  data: { balance?: number; lastSpin?: LastSpin | null }
) {
  const row = selectByUsername.get(username.toLowerCase()) as UserRow | undefined
  if (!row) return

  const now = Date.now()

  if (data.balance !== undefined) {
    updateUserBalance.run(data.balance, now, row.id)
  }

    if (data.lastSpin) {
    insertSpin.run(
      row.id,
      JSON.stringify(data.lastSpin.wheels),
      JSON.stringify(data.lastSpin.reel_position),
      now
    )
  }
}

/**
 * Test-only helper: create or fully update a user with an exact balance,
 * password and lastSpin state (used by POST /test/seed).
 *
 * - If the user (case-insensitive, keyed by username.toLowerCase()) does not
 *   exist, it is created with the given password, balance and lastSpin.
 * - If it already exists, its password, balance, lastSpin and updatedAt are
 *   overwritten; the previous spin state is cleared so the result is
 *   deterministic (lastSpin=null leaves no spin history behind).
 *
 * The username keeps its original casing when the user already exists.
 */
export function upsertSeededUser(
  username: string,
  password: string,
  balance: number,
  lastSpin: LastSpin | null = null
): UserRecord {
  const key = username.toLowerCase()
  const now = Date.now()

  db.exec('BEGIN')
  try {
    const existing = selectByUsername.get(key) as UserRow | undefined
    upsertUser.run(existing ? existing.username : username, key, password, balance, now, now)

    const row = selectByUsername.get(key) as UserRow | undefined
    if (row) {
      // Wipe any previous spin history, then optionally write the seeded spin.
      deleteSpinHistory.run(row.id)
      if (lastSpin) {
        insertSpin.run(
          row.id,
          JSON.stringify(lastSpin.wheels),
          JSON.stringify(lastSpin.reel_position),
          now
        )
      }
    }

    db.exec('COMMIT')
  } catch (err) {
    db.exec('ROLLBACK')
    throw err
  }

  return findUser(username)!
}

/**
 * Test-only helper: create (or reset) a user with an exact balance.
 * Upserts by username: if the user already exists its password and balance
 * are overwritten and its spin history is wiped, so the account is in a
 * pristine, fully deterministic state for a test.
 */
export function seedUser(username: string, password: string, balance: number): UserRecord {
  const key = username.toLowerCase()
  const now = Date.now()

  db.exec('BEGIN')
  try {
    // Keep the original casing when the user exists, write it otherwise
    const existing = selectByUsername.get(key) as UserRow | undefined
    upsertUser.run(existing ? existing.username : username, key, password, balance, now, now)

        const row = selectByUsername.get(key) as UserRow | undefined
    if (row) deleteSpinHistory.run(row.id)

    db.exec('COMMIT')
  } catch (err) {
    db.exec('ROLLBACK')
    throw err
  }

  return findUser(username)!
}