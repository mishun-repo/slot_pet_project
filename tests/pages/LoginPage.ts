/**
 * POM for the login screen.
 * Uses stable data-testid selectors exposed by src/ui/LoginScreen.
 */
import { type Page, type Locator, expect } from '@playwright/test'

export class LoginPage {
  readonly page: Page
  readonly root: Locator
  readonly usernameInput: Locator
  readonly passwordInput: Locator
  readonly submitButton: Locator
  readonly error: Locator

  constructor(page: Page) {
    this.page = page
    this.root = page.getByTestId('login-screen')
    this.usernameInput = page.getByTestId('input-username')
    this.passwordInput = page.getByTestId('input-password')
    this.submitButton = page.getByTestId('btn-login')
    this.error = page.getByTestId('login-error')
  }

  async goto(): Promise<void> {
    await this.page.goto('/')
    await expect(this.root).toBeVisible()
  }

  async login(username: string, password: string): Promise<void> {
    await this.usernameInput.fill(username)
    await this.passwordInput.fill(password)
    await this.submitButton.click()
  }
}
