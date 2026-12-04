import express, { NextFunction, Request, Response } from 'express'
import cors from 'cors'
import swaggerUi from 'swagger-ui-express'
import { healthRouter } from './routes/health'
import { authRouter } from './routes/auth'
import { initRouter } from './routes/init'
import { spinRouter } from './routes/spin'
import { depositRouter } from './routes/deposit'
import { testRouter, isTestSeedingEnabled } from './routes/test'
import { openapiSpec } from './docs/openapi'
import { logger } from './utils/logger'
import { requestLogger } from './middleware/requestLogger'

const app = express()
const PORT = Number(process.env.PORT) || 3001

app.use(
  cors({
    exposedHeaders: ['x-request-id'],
  }),
)
app.use(express.json())

// Attach x-request-id + structured request logging before any route handler.
app.use(requestLogger)

// OpenAPI spec + interactive Swagger UI
app.get('/openapi.json', (_req, res) => {
  res.json(openapiSpec)
})
app.use('/docs', swaggerUi.serve, swaggerUi.setup(openapiSpec))

app.use('/health', healthRouter)
app.use('/auth', authRouter)
app.use('/init', initRouter)
app.use('/spin', spinRouter)
app.use('/deposit', depositRouter)

// Test-only seeding endpoint. Fail-closed: only mounted when explicitly enabled
// via ENABLE_TEST_SEED=true or NODE_ENV=test; otherwise /test/* stays a 404.
if (isTestSeedingEnabled()) {
  app.use('/test', testRouter)
  logger.warn('Test seed endpoint /test/seed is enabled')
}

app.get('/', (_req, res) => {
  res.json({ message: 'Slot server is running' })
})

// Final error-handling middleware. Must be registered after all routes.
app.use((err: Error, req: Request, res: Response, _next: NextFunction) => {
  ;(req.log || logger).error({ err, requestId: req.requestId }, 'Unhandled server error')

  if (res.headersSent) {
    return
  }

  res.status(500).json({
    error: 'Internal server error',
    requestId: req.requestId,
  })
})

app.listen(PORT, () => {
  logger.info(`Server running on http://localhost:${PORT}`)
})