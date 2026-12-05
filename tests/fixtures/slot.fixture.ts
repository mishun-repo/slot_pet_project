/**
 * Shared Playwright fixtures for slot_pet_project.
 *
 * Pattern: Arrange (seed via API) -> Act (UI) -> Assert.
 * A fresh deterministic user is seeded per test; login is performed through the
 * real UI because the client keeps the session key in memory (not storage),
 * so a UI session cannot be injected without going through the login flow.
 */
import { test as base, expect } from '@playwright/test'
import { LoginPage } from '../pages/LoginPage'
import { GamePage } from '../pages/GamePage'
import { seedUser, login, type SeededUser } from '../support/api'

type Fixtures = {
  /** Deterministic user seeded through the backend API (balance default $100). */
  seededUser: SeededUser
  /** Login page POM. */
  loginPage: LoginPage
  /** Game HUD + bet modal POM. */
  gamePage: GamePage
  /** A page that is already logged in and sitting on the game screen. */
  loggedInGame: GamePage
}

export const test = base.extend<Fixtures>({
  seededUser: async ({ request }, use) => {
    const user = await seedUser(request, 100)
    // sanity: the credentials we seeded are valid
    await login(request, user.username, user.password)
    await use(user)
  },

  loginPage: async ({ page }, use) => {
    await use(new LoginPage(page))
  },

  gamePage: async ({ page }, use) => {
    await use(new GamePage(page))
  },

  loggedInGame: async ({ page, seededUser }, use) => {
    const loginPage = new LoginPage(page)
    const gamePage = new GamePage(page)
    await loginPage.goto()
    await loginPage.login(seededUser.username, seededUser.password)
    await gamePage.waitForLoaded()
    await use(gamePage)
  },
})

export { expect }
