import pino from 'pino'

/**
 * Structured JSON logger for the backend.
 *
 * Emits newline-delimited JSON straight to stdout so CI can persist it to
 * `sut.log` and the QA triage pipeline (`slot_pet_qa`) can parse every line
 * as JSON. `pino-pretty` is intentionally NOT used to keep output
 * machine-parseable.
 *
 * Level is configurable via `LOG_LEVEL` (default `'info'`).
 */
export const logger = pino({
  level: process.env.LOG_LEVEL || 'info',
  redact: {
    paths: [
      'req.headers["x-session-key"]',
      'req.headers.authorization',
      '*.password',
      '*.key',
      'body.password',
      'body.key',
    ],
    censor: '***',
  },
})

export default logger
