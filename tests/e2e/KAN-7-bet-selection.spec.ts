/**
 * KAN-7 [BET-001] Choose bet from fixed list.
 *
 * Acceptance criteria:
 *  - Available bets: 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5
 *  - Selection updates current bet used for the next spin
 *
 * Covers: TC-014, TC-015, TC-016, TC-017
 * (KAN-4 already exhaustively covers +/- stepping, min/max disable and modal
 *  open/close — this file targets the fixed-list contract and selection->spin.)
 *
 * Tags: @kan-7 @bet @regression
 */
import { test, expect } from '../fixtures/slot.fixture'
import { FIXED_BETS, formatBet } from '../support/api'

test.describe('KAN-7 | Bet selection from fixed list', () => {
  test('TC-014: modal lists exactly the 7 fixed AC bets in ascending order @kan-7 @bet', async ({
    loggedInGame,
  }) => {
    test.step('Arrange: game loaded', async () => {
      await loggedInGame.waitForLoaded()
    })

    await test.step('Act: open bet selection modal', async () => {
      await loggedInGame.openBetModal()
    })

    await test.step('Assert: exactly 7 options in the AC order', async () => {
      const title = loggedInGame.betModal.getByText('CHOOSE YOUR TOTAL BET')
      await expect(title).toBeVisible()

      for (const bet of FIXED_BETS) {
        await expect(loggedInGame.betOption(bet)).toBeVisible()
        await expect(loggedInGame.betOption(bet)).toHaveText(formatBet(bet))
      }

      // No extra options: the number of $x.xx option buttons equals 7.
      const optionCount = await loggedInGame.betModal.locator('[data-testid^="bet-option-"]').count()
      expect(optionCount).toBe(FIXED_BETS.length)

      const values = await loggedInGame.readModalOptionValues()
      expect(values).toEqual([...FIXED_BETS])
    })
  })

  test('TC-015: selecting each fixed bet updates the current bet label @kan-7 @bet', async ({
    loggedInGame,
  }) => {
    await loggedInGame.waitForLoaded()

    for (const bet of FIXED_BETS) {
      await test.step(`Select ${formatBet(bet)} and verify label`, async () => {
        await loggedInGame.selectBet(bet)
        await expect(loggedInGame.betLabel).toContainText(formatBet(bet))
        const shown = await loggedInGame.readBetValue()
        expect(shown).toBeCloseTo(bet, 2)
      })
    }
  })

  test('TC-016: active option in modal matches currently selected bet @kan-7 @bet', async ({
    loggedInGame,
  }) => {
    const activeBet = 1
    await test.step('Arrange: set current bet to $1.00 via modal', async () => {
      await loggedInGame.waitForLoaded()
      await loggedInGame.selectBet(activeBet)
    })

    await test.step('Act: reopen the modal', async () => {
      await loggedInGame.openBetModal()
    })

    await test.step('Assert: only the $1.00 option is active/highlighted', async () => {
      expect(await loggedInGame.isBetOptionActive(activeBet)).toBe(true)
      const others = FIXED_BETS.filter((b) => b !== activeBet)
      for (const bet of others) {
        expect(await loggedInGame.isBetOptionActive(bet)).toBe(false)
      }
    })
  })

  test('TC-017: selected bet is the value sent to /spin @kan-7 @bet @critical', async ({
    loggedInGame,
  }) => {
    const selectedBet = 2.5

    await test.step('Arrange: select $2.50 and wait for spin request', async () => {
      await loggedInGame.waitForLoaded()
      await loggedInGame.selectBet(selectedBet)
    })

    await test.step('Act: click SPIN, capture POST /spin body + response', async () => {
      const requestPromise = loggedInGame.waitForSpinRequest()
      const responsePromise = loggedInGame.page.waitForResponse(
        (r) => r.url().includes('/spin') && r.request().method() === 'POST',
      )

      await loggedInGame.spinButton.click()

      const requestBody = await requestPromise
      const response = await responsePromise
      const json = (await response.json()) as { bet: number }

      await test.step('Assert: request and response both carry the selected bet', async () => {
        expect(response.ok()).toBeTruthy()
        expect(requestBody.bet).toBeCloseTo(selectedBet, 2)
        expect(json.bet).toBeCloseTo(selectedBet, 2)
      })
    })
  })
})
