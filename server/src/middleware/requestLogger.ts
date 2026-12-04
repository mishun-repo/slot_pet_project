import { randomUUID } from 'crypto'
import { Request, Response, NextFunction } from 'express'
import { logger as rootLogger } from '../utils/logger'

/**
 * Minimal, compact logging surface attached to each request.
 * Kept intentionally small so we never dump full raw req/res objects.
 */
export interface RequestLogger {
  info: (obj: Record<string, unknown>, msg?: string) => void
  warn: (obj: Record<string, unknown>, msg?: string) => void
  error: (obj: Record<string, unknown>, msg?: string) => void
  debug: (obj: Record<string, unknown>, msg?: string) => void
}

// Extend Express' Request type cleanly. Augmenting the global namespace keeps
// this compatible with `AuthRequest extends Request` in middleware/auth.ts.
declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      requestId?: string
      log?: RequestLogger
    }
  }
}

const REQUEST_ID_HEADER = 'x-request-id'

/**
 * Resolve the request id: reuse a non-blank incoming header, else generate one.
 */
function resolveRequestId(header: string | string[] | undefined): string {
  const raw = Array.isArray(header) ? header[0] : header
  const trimmed = typeof raw === 'string' ? raw.trim() : ''
  return trimmed !== '' ? trimmed : randomUUID()
}

/**
 * Strip any query string (`?key=...`) so secrets never leak into logs.
 */
function stripQuery(url: string): string {
  const qIndex = url.indexOf('?')
  return qIndex === -1 ? url : url.slice(0, qIndex)
}

/**
 * requestLogger middleware.
 *
 * - Ensures every request/response carries an `x-request-id`.
 * - Attaches `req.requestId` and a child logger `req.log`.
 * - Emits one concise JSON line per completed request on `res.on('finish')`.
 *
 * Must be mounted BEFORE all route handlers.
 */
export function requestLogger(req: Request, res: Response, next: NextFunction): void {
  const requestId = resolveRequestId(req.headers[REQUEST_ID_HEADER])
  req.requestId = requestId
  res.setHeader(REQUEST_ID_HEADER, requestId)

  req.log = rootLogger.child({ requestId })

  const start = process.hrtime.bigint()

  res.on('finish', () => {
    const durationMs = Number(process.hrtime.bigint() - start) / 1e6
    // `requestId` is already bound on the child logger, so it appears in the
    // emitted JSON without being duplicated in this object.
    req.log?.info(
      {
        method: req.method,
        path: stripQuery(req.originalUrl),
        statusCode: res.statusCode,
        durationMs: Math.round(durationMs * 100) / 100,
      },
      'request completed',
    )
  })

  next()
}

export default requestLogger
