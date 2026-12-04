import { Router } from 'express'
import { requireAuth, AuthRequest } from '../middleware/auth'
import { updateSession } from '../session/store'
import { updateUserState } from '../session/users'
import { validateDeposit } from '../payments/validateCard'

export const depositRouter = Router()

const RESPONSE_DELAY_MS = 800

function delay(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

depositRouter.post('/', requireAuth, async (req: AuthRequest, res) => {
  const session = req.session!
  const validation = validateDeposit({
    cardNumber: req.body?.cardNumber,
    expiry: req.body?.expiry,
    cvv: req.body?.cvv,
    amount: req.body?.amount,
  })

  await delay(RESPONSE_DELAY_MS)

  if (!validation.ok || validation.amount === undefined) {
    const cardFields = ['cardNumber', 'expiry', 'cvv'] as const
    const cardInvalid = cardFields.some((field) => validation.fields[field])
    return res.status(400).json({
      error: cardInvalid ? 'Card is not valid' : 'Invalid amount',
      fields: validation.fields,
    })
  }

  const balance = +(session.balance + validation.amount).toFixed(2)
  updateSession(session.key, { balance })
  updateUserState(session.userId, { balance })

  res.json({
    balance,
    amount: validation.amount,
  })
})
