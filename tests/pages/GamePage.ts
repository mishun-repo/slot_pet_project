/**
 * POM for the in-game HUD + bet selection modal.
 * Selectors are data-testid based (see src/App.tsx, src/ui/BetControls, src/ui/Modal).
 */
import { type Page, type Locator, type Request, expect } from '@playwright/test'
import { FIXED_BETS, formatBet } from '../support/api'

export class GamePage {
  readonly page: Page

  // Bet controls
  readonly betControls: Locator
  readonly betLabel: Locator // central "TOTAL BET" value button
  readonly decreaseButton: Locator
  readonly increaseButton: Locator

  // Bet selection modal
  readonly betModal: Locator
  readonly betModalClose: Locator

  // HUD
  readonly balance: Locator
  readonly spinButton: Locator

  constructor(page: Page) {
    this.page = page
    this.betControls = page.getByTestId('bet-controls')
    // The value is rendered inside btn-total-bet
    this.betLabel = page.getByTestId('btn-total-bet')
    this.decreaseButton = page.getByTestId('btn-bet-decrease')
    this.increaseButton = page.getByTestId('btn-bet-increase')

    this.betModal = page.getByTestId('modal-bet-select')
    this.betModalClose = this.betModal.getByTestId('modal-close')

    this.balance = page.getByTestId('display-balance')
    this.spinButton = page.getByTestId('btn-spin')
  }

  async waitForLoaded(): Promise<void> {
    await expect(this.betControls).toBeVisible()
  }

  betOption(bet: number): Locator {
    return this.page.getByTestId(`bet-option-${bet}`)
  }

  /** Read the currently displayed total bet as a number (e.g. "$0.05" -> 0.05). */
  async readBetValue(): Promise<number> {
    const text = (await this.betLabel.textContent()) ?? ''
    const match = text.match(/\$?\s*([0-9]+(?:\.[0-9]+)?)/)
    if (!match) throw new Error(`Could not parse bet label from: "${text}"`)
    return Number(match[1])
  }

  /** Open the bet selection modal via the central total-bet button. */
  async openBetModal(): Promise<void> {
    await this.betLabel.click()
    await expect(this.betModal).toBeVisible()
  }

  /** Select a fixed bet via the modal (closes modal automatically). */
  async selectBet(bet: number): Promise<void> {
    if (!(await this.betModal.isVisible())) await this.openBetModal()
    await this.betOption(bet).click()
    await expect(this.betModal).toBeHidden()
  }

  /** All visible option labels in the bet modal, in DOM order. */
  async readModalOptionValues(): Promise<number[]> {
    return Promise.all(
      FIXED_BETS.map(async (bet) => {
        const text = (await this.betOption(bet).textContent()) ?? ''
        const match = text.match(/\$?\s*([0-9]+(?:\.[0-9]+)?)/)
        return match ? Number(match[1]) : NaN
      }),
    )
  }

  /**
   * Whether the given bet option is highlighted as "active".
   * The active style is a linear-gradient background (see .betItemActive),
   * applied only to the selected item. No aria-current/data-active attribute is
   * exposed yet — recommendation logged for the dev PR.
   */
  async isBetOptionActive(bet: number): Promise<boolean> {
    const backgroundImage = await this.betOption(bet).evaluate(
      (el) => getComputedStyle(el).backgroundImage,
    )
    return backgroundImage.includes('gradient')
  }

  /**
   * Intercept the next POST /spin request and return its parsed JSON body.
   * Used to assert the *selected* bet is what the client actually sends.
   */
  waitForSpinRequest(): Promise<{ bet: number }> {
    return new Promise((resolve, reject) => {
      const handler = (req: Request) => {
        if (!req.url().includes('/spin') || req.method() !== 'POST') return
        try {
          const data = req.postDataJSON() as { bet?: number }
          this.page.off('request', handler)
          resolve({ bet: Number(data.bet) })
        } catch (e) {
          this.page.off('request', handler)
          reject(e)
        }
      }
      this.page.on('request', handler)
    })
  }

  /** Labels expected in the modal, formatted like the UI. */
  fixedBetLabels(): string[] {
    return FIXED_BETS.map(formatBet)
  }
}
