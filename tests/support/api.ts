/**
 * Thin API client for test preconditions and API-layer assertions.
 *
 * NOTE (Enterprise QA): all preconditions (user creation, balance top-up) go
 * through the backend API — never through UI clicks. This keeps E2E tests fast
 * and focused on the behaviour under test.
 *
 * The server must be started with ENABLE_TEST_SEED=true (or NODE_ENV=test) for
 * `/test/seed` to be mounted; otherwise seeding is a 404 (fail-closed).
 */
import type { APIRequestContext } from '@playwright/test'

export const API_BASE_URL = process.env.SLOT_API_URL || 'http://localhost:3001'

export const DEFAULT_PASSWORD = 'pass123'

/** The fixed bet list defined by AC of KAN-7 / BET-001. */
export const FIXED_BETS = [0.05, 0.1, 0.25, 0.5, 1, 2.5, 5] as const

export interface SeededUser {
  username: string
  password: string
  balance: number
}

export interface LoginResult {
  key: string
  userId: string
  balance: number
}

export interface InitResult {
  balance: number
  bets: number[]
  bet: number
  totalBet: number
}

export interface SpinResult {
  balance: number
  bet: number
  win: number
  wheels: number[]
}

/** Create (or reset) a deterministic test user with an exact balance. */
export async function seedUser(
  request: APIRequestContext,
  balance = 100,
  username = `qa_kan7_${Date.now()}_${Math.floor(Math.random() * 1e6)}`,
): Promise<SeededUser> {
  const res = await request.post(`${API_BASE_URL}/test/seed`, {
    data: { username, password: DEFAULT_PASSWORD, balance },
  })
  if (!res.ok()) {
    throw new Error(
      `seedUser failed: ${res.status()} ${await res.text()}. ` +
        `Ensure the server runs with ENABLE_TEST_SEED=true.`,
    )
  }
  return { username, password: DEFAULT_PASSWORD, balance }
}

export async function login(
  request: APIRequestContext,
  username: string,
  password: string,
): Promise<LoginResult> {
  const res = await request.post(`${API_BASE_URL}/auth/login`, {
    data: { username, password },
  })
  if (!res.ok()) throw new Error(`login failed: ${res.status()} ${await res.text()}`)
  return res.json()
}

export async function init(
  request: APIRequestContext,
  key: string,
): Promise<InitResult> {
  const res = await request.post(`${API_BASE_URL}/init`, { data: { key } })
  if (!res.ok()) throw new Error(`init failed: ${res.status()} ${await res.text()}`)
  return res.json()
}

export async function spin(
  request: APIRequestContext,
  key: string,
  bet: number,
): Promise<{ status: number; body: SpinResult & { error?: string } }> {
  const res = await request.post(`${API_BASE_URL}/spin`, { data: { key, bet } })
  const body = await res.json().catch(() => ({}))
  return { status: res.status(), body }
}

/** Format a bet the same way the UI does: `$x.xx`. */
export function formatBet(value: number): string {
  return `$${value.toFixed(2)}`
}
