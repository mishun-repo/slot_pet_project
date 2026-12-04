import React, { useEffect, useState } from 'react'
import { Modal } from '../Modal'
import { Button } from '../Button'
import { deposit, DepositError, type DepositField } from '../../game/api'
import styles from './TopUpModal.module.css'

const PRESET_AMOUNTS = [15, 50, 100] as const

export interface TopUpModalProps {
  isOpen: boolean
  onClose: () => void
  onSuccess: (result: { balance: number; amount: number }) => void
}

type FieldErrors = Partial<Record<DepositField, string>>

function maskCard(value: string): string {
  const digits = value.replace(/\D/g, '').slice(0, 19)
  return digits.replace(/(\d{4})(?=\d)/g, '$1 ')
}

function maskExpiry(value: string): string {
  const digits = value.replace(/\D/g, '').slice(0, 4)
  if (digits.length <= 2) return digits
  return `${digits.slice(0, 2)}/${digits.slice(2)}`
}

function maskCvv(value: string): string {
  return value.replace(/\D/g, '').slice(0, 3)
}

function maskAmount(value: string): string {
  const cleaned = value.replace(/[^\d.]/g, '')
  const dot = cleaned.indexOf('.')
  if (dot === -1) return cleaned
  const intPart = cleaned.slice(0, dot)
  const frac = cleaned.slice(dot + 1).replace(/\./g, '').slice(0, 2)
  return `${intPart}.${frac}`
}

function emptyFieldErrors(values: {
  cardNumber: string
  expiry: string
  cvv: string
  amount: string
}): FieldErrors {
  const fields: FieldErrors = {}
  if (!values.cardNumber.replace(/\D/g, '')) fields.cardNumber = 'Enter card number'
  if (!values.expiry.trim()) fields.expiry = 'Enter expiry date'
  if (!values.cvv.trim()) fields.cvv = 'Enter CVV'
  if (!values.amount.trim()) fields.amount = 'Enter amount'
  return fields
}

export const TopUpModal: React.FC<TopUpModalProps> = ({ isOpen, onClose, onSuccess }) => {
  const [cardNumber, setCardNumber] = useState('')
  const [expiry, setExpiry] = useState('')
  const [cvv, setCvv] = useState('')
  const [amount, setAmount] = useState('')
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({})
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)

  useEffect(() => {
    if (!isOpen) return
    setCardNumber('')
    setExpiry('')
    setCvv('')
    setAmount('')
    setFieldErrors({})
    setError(null)
    setPending(false)
  }, [isOpen])

  const clearField = (field: DepositField) => {
    setFieldErrors((prev) => {
      if (!prev[field]) return prev
      const next = { ...prev }
      delete next[field]
      return next
    })
  }

  const handleClose = () => {
    if (pending) return
    onClose()
  }

  const handleSubmit = async () => {
    if (pending) return

    const missing = emptyFieldErrors({ cardNumber, expiry, cvv, amount })
    if (Object.keys(missing).length > 0) {
      setFieldErrors(missing)
      setError('Fill in all fields')
      return
    }

    setPending(true)
    setError(null)
    setFieldErrors({})

    try {
      const result = await deposit({
        cardNumber: cardNumber.replace(/\s/g, ''),
        expiry,
        cvv,
        amount: Number(amount),
      })
      onSuccess(result)
      onClose()
    } catch (e) {
      if (e instanceof DepositError) {
        setError(e.message)
        setFieldErrors(e.fields)
      } else {
        setError(e instanceof Error ? e.message : 'Deposit failed')
      }
    } finally {
      setPending(false)
    }
  }

  const inputClass = (field: DepositField) =>
    `${styles.input} ${fieldErrors[field] ? styles.inputInvalid : ''}`

  return (
    <Modal isOpen={isOpen} onClose={handleClose} title="TOP UP" data-testid="modal-topup">
      <form
        className={styles.form}
        onSubmit={(e) => {
          e.preventDefault()
          handleSubmit()
        }}
      >
        <label className={styles.field}>
          <span className={styles.label}>Card number</span>
          <input
            className={inputClass('cardNumber')}
            value={cardNumber}
            inputMode="numeric"
            autoComplete="cc-number"
            placeholder="0000 0000 0000 0000"
            disabled={pending}
            aria-invalid={Boolean(fieldErrors.cardNumber)}
            data-testid="topup-card"
            onChange={(e) => {
              setCardNumber(maskCard(e.target.value))
              clearField('cardNumber')
            }}
          />
        </label>

        <div className={styles.row}>
          <label className={styles.field}>
            <span className={styles.label}>Expiry</span>
            <input
              className={inputClass('expiry')}
              value={expiry}
              inputMode="numeric"
              autoComplete="cc-exp"
              placeholder="MM/YY"
              disabled={pending}
              aria-invalid={Boolean(fieldErrors.expiry)}
              data-testid="topup-expiry"
              onChange={(e) => {
                setExpiry(maskExpiry(e.target.value))
                clearField('expiry')
              }}
            />
          </label>

          <label className={styles.field}>
            <span className={styles.label}>CVV</span>
            <input
              className={inputClass('cvv')}
              value={cvv}
              inputMode="numeric"
              autoComplete="cc-csc"
              placeholder="000"
              maxLength={3}
              disabled={pending}
              aria-invalid={Boolean(fieldErrors.cvv)}
              data-testid="topup-cvv"
              onChange={(e) => {
                setCvv(maskCvv(e.target.value))
                clearField('cvv')
              }}
            />
          </label>
        </div>

        <label className={styles.field}>
          <span className={styles.label}>Amount</span>
          <input
            className={inputClass('amount')}
            value={amount}
            inputMode="decimal"
            placeholder="0.00"
            disabled={pending}
            aria-invalid={Boolean(fieldErrors.amount)}
            data-testid="topup-amount"
            onChange={(e) => {
              setAmount(maskAmount(e.target.value))
              clearField('amount')
            }}
          />
        </label>

        <div className={styles.presets}>
          {PRESET_AMOUNTS.map((preset) => (
            <button
              key={preset}
              type="button"
              className={styles.preset}
              disabled={pending}
              data-testid={`topup-preset-${preset}`}
              onClick={() => {
                setAmount(String(preset))
                clearField('amount')
              }}
            >
              ${preset}
            </button>
          ))}
        </div>

        {pending && (
          <p className={styles.pending} data-testid="topup-pending">
            Waiting for the server...
          </p>
        )}

        {error && (
          <p className={styles.error} data-testid="topup-error" role="alert">
            {error}
          </p>
        )}

        <div className={styles.actions}>
          <Button
            type="submit"
            variant="primary"
            size="md"
            isLoading={pending}
            disabled={pending}
            data-testid="btn-topup"
          >
            TOP UP
          </Button>
          <Button
            type="button"
            variant="secondary"
            size="md"
            disabled={pending}
            onClick={handleClose}
            data-testid="btn-topup-close"
          >
            CLOSE
          </Button>
        </div>

        <p className={styles.disclaimer} data-testid="topup-disclaimer">
          Pet project. No real charge. Card data is not stored.
        </p>
      </form>
    </Modal>
  )
}
