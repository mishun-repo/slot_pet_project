export type DepositField = 'cardNumber' | 'expiry' | 'cvv' | 'amount'

export interface DepositInput {
  cardNumber?: unknown
  expiry?: unknown
  cvv?: unknown
  amount?: unknown
}

export interface DepositValidation {
  ok: boolean
  fields: Partial<Record<DepositField, string>>
  amount?: number
}

const MAX_AMOUNT = 10000

function digitsOnly(value: string): string {
  return value.replace(/\D/g, '')
}

/** Luhn check. `digits` must already be numeric. */
export function passesLuhn(digits: string): boolean {
  if (!/^\d+$/.test(digits)) return false

  let sum = 0
  let doubleDigit = false

  for (let i = digits.length - 1; i >= 0; i--) {
    let n = digits.charCodeAt(i) - 48
    if (doubleDigit) {
      n *= 2
      if (n > 9) n -= 9
    }
    sum += n
    doubleDigit = !doubleDigit
  }

  return sum % 10 === 0
}

function validateCardNumber(raw: unknown, fields: DepositValidation['fields']) {
  const digits = digitsOnly(String(raw ?? ''))
  if (digits.length < 13 || digits.length > 19 || !passesLuhn(digits)) {
    fields.cardNumber = 'Invalid card number'
  }
}

function validateExpiry(raw: unknown, fields: DepositValidation['fields']) {
  const value = String(raw ?? '').trim()
  const match = /^(\d{2})\/(\d{2}|\d{4})$/.exec(value)
  if (!match) {
    fields.expiry = 'Invalid expiry date'
    return
  }

  const month = Number(match[1])
  const yearPart = match[2]
  const year = yearPart.length === 2 ? 2000 + Number(yearPart) : Number(yearPart)

  if (month < 1 || month > 12) {
    fields.expiry = 'Invalid expiry date'
    return
  }

  const now = new Date()
  const current = now.getFullYear() * 12 + now.getMonth()
  const expiry = year * 12 + (month - 1)
  if (expiry < current) {
    fields.expiry = 'Card is expired'
  }
}

function validateCvv(raw: unknown, fields: DepositValidation['fields']) {
  const value = String(raw ?? '').trim()
  if (!/^\d{3}$/.test(value)) {
    fields.cvv = 'Invalid CVV'
  }
}

function validateAmount(raw: unknown, fields: DepositValidation['fields']): number | undefined {
  const value = typeof raw === 'number' ? raw : Number(String(raw ?? '').trim())
  if (!Number.isFinite(value) || value <= 0 || value > MAX_AMOUNT) {
    fields.amount = 'Invalid amount'
    return undefined
  }

  const cents = Math.round(value * 100)
  if (Math.abs(value * 100 - cents) > 1e-6) {
    fields.amount = 'Invalid amount'
    return undefined
  }

  return cents / 100
}

export function validateDeposit(input: DepositInput): DepositValidation {
  const fields: DepositValidation['fields'] = {}
  validateCardNumber(input.cardNumber, fields)
  validateExpiry(input.expiry, fields)
  validateCvv(input.cvv, fields)
  const amount = validateAmount(input.amount, fields)

  return {
    ok: Object.keys(fields).length === 0,
    fields,
    amount: Object.keys(fields).length === 0 ? amount : undefined,
  }
}
