/**
 * KAN-7 [BET-001] Choose bet from fixed list — API layer.
 *
 * Covers: TC-018, TC-019, TC-020
 * Tags: @kan-7 @api @regression
 *
 * Preconditions are arranged through the backend API (POST /test/seed), not UI.
 */
import { test, expect } from '@playwright/test'
import { seedUser, login, init, spin, FIXED_BETS } from '../support/api'

test.describe('KAN-7 | Bet list contract (API)', () => {
  test('TC-018: /init returns bets array exactly equal to the fixed list @kan-7 @api', async ({
    request,
  }) => {
    await test.step('Arrange: seed user and login', async () => {
      const user = await seedUser(request, 100)
      const session = await login(request, user.username, user.password)
      test.info().annotations.push({ type: 'session', description: session.userId })

      const data = await init(request, session.key)

      await test.step('Assert: bets deep-equals AC list; bet/totalBet are members', async () => {
        expect(data.bets).toEqual([...FIXED_BETS])
        expect(FIXED_BETS).toContain(data.bet)
        expect(FIXED_BETS).toContain(data.totalBet)
      })
    })
  })

  test('TC-019: /spin rejects off-list boundary bets (BVA) @kan-7 @api', async ({
    request,
  }) => {
    const user = await seedUser(request, 100)
    const session = await login(request, user.username, user.password)

    // BVA around the fixed grid: below min, above max, between adjacent points.
    const invalidBets = [0.02, 5.01, 0.06, 2.51, 0, -0.05, 0.1 + 1e-9]

    for (const bet of invalidBets) {
      await test.step(`Assert: bet=${bet} is rejected with 400 and no debit`, async () => {
        const before = (await init(request, session.key)).balance
        const { status, body } = await spin(request, session.key, bet)

        expect(status).toBe(400)
        expect(String(body.error)).toMatch(/invalid bet/i)

        const after = (await init(request, session.key)).balance
        expect(after).toBeCloseTo(before, 2)
      })
    }
  })

  test('TC-020: balance math uses the selected bet (before - selected + win) @kan-7 @api @critical', async ({
    request,
  }) => {
    for (const bet of [2.5, 0.25, 5]) {
      await test.step(`Verify integrity for selected bet ${bet}`, async () => {
        const user = await seedUser(request, 50)
        const session = await login(request, user.username, user.password)

        const before = (await init(request, session.key)).balance
        const { status, body } = await spin(request, session.key, bet)

        expect(status).toBe(200)
        const expected = +(before - bet + body.win).toFixed(2)
        expect(body.balance).toBeCloseTo(expected, 2)
        expect(body.bet).toBeCloseTo(bet, 2)
        // Financial invariant: never negative.
        expect(body.balance).toBeGreaterThanOrEqual(0)
      })
    }
  })
})
