import { Router } from 'express'
import { upsertSeededUser, type LastSpin } from '../session/users'

export const testRouter = Router()

const DEFAULT_BALANCE = 10000
const DEFAULT_PASSWORD = 'pass123'

const WHEELS_LENGTH = 9
const REEL_POSITION_LENGTH = 3

/**
 * Whether the test-only seeding endpoint is enabled.
 * Fail-closed: enabled ONLY when NODE_ENV === 'test' or ENABLE_TEST_SEED === 'true'
 * (exact match, so values like "1" or "TRUE" keep it disabled).
 */
export function isTestSeedingEnabled(): boolean {
  return process.env.NODE_ENV === 'test' || process.env.ENABLE_TEST_SEED === 'true'
}

function generateUsername(): string {
  return `qa_seed_${Date.now()}_${Math.floor(Math.random() * 1e6)}`
}

/**
 * Basic structural validation for a non-null LastSpin payload.
 * Returns the validated LastSpin or null when the shape is invalid.
 */
function parseLastSpin(raw: unknown): LastSpin | null {
  if (raw === null || typeof raw !== 'object') return null
  const obj = raw as Record<string, unknown>

  const { wheels, reel_position: reelPosition } = obj

  if (!Array.isArray(wheels) || wheels.length !== WHEELS_LENGTH) return null
  if (!Array.isArray(reelPosition) || reelPosition.length !== REEL_POSITION_LENGTH) return null

  return {
    wheels: wheels as LastSpin['wheels'],
    reel_position: reelPosition as LastSpin['reel_position'],
  }
}

/**
 * POST /test/seed
 * body: { balance?, username?, password?, lastSpin? }
 *
 * Creates (or updates) a test player with an exact balance and lastSpin state.
 * Purely a persistence helper: it does NOT create a session. Tests should still
 * authenticate via POST /auth/login.
 */
testRouter.post('/seed', (req, res) => {
  const body = (req.body ?? {}) as Record<string, unknown>

  // --- balance (optional, defaults to 10000) ---
  let balance = DEFAULT_BALANCE
  if (body.balance !== undefined) {
    const raw = body.balance
    if (typeof raw !== 'number' || !Number.isFinite(raw) || raw < 0) {
      return res.status(400).json({
        error: 'balance must be a non-negative finite number',
      })
    }
    balance = raw
  }

  // --- username (optional, auto-generated when omitted/blank) ---
  let username: string
  if (body.username === undefined) {
    username = generateUsername()
  } else if (typeof body.username !== 'string') {
    return res.status(400).json({ error: 'username must be a string' })
  } else {
    const trimmed = body.username.trim()
    username = trimmed === '' ? generateUsername() : trimmed
  }

  // --- password (optional, defaults to 'pass123') ---
  let password = DEFAULT_PASSWORD
  if (body.password !== undefined) {
    if (typeof body.password !== 'string' || body.password === '') {
      return res.status(400).json({ error: 'password must be a non-empty string' })
    }
    password = body.password
  }

  // --- lastSpin (optional, defaults to null) ---
  let lastSpin: LastSpin | null = null
  if (body.lastSpin !== undefined && body.lastSpin !== null) {
    const parsed = parseLastSpin(body.lastSpin)
    if (parsed === null) {
      return res.status(400).json({ error: 'invalid lastSpin shape' })
    }
    lastSpin = parsed
  }

  try {
    upsertSeededUser(username, password, balance, lastSpin)
  } catch {
    return res.status(500).json({ error: 'Could not seed user' })
  }

  req.log?.info({ username, balance }, 'test user seeded')

  res.status(201).json({
    username,
    password,
    balance,
    lastSpin,
  })
})
