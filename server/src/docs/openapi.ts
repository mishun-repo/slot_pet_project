import { BETS } from '../game/constants'

type OpenApiObject = Record<string, unknown>

/**
 * OpenAPI 3.0.3 specification for the slot server.
 *
 * Kept in sync with the actual route implementations:
 *  - GET  /health        -> 200
 *  - POST /auth/login    -> 200, 400, 401
 *  - POST /init          -> 200, 401  (requires session key)
 *  - POST /spin          -> 200, 400, 401 (requires session key)
 *  - POST /test/seed     -> 201, 400, 500 (only when ENABLE_TEST_SEED=true)
 *
 * The `bet` enum is derived from BETS so valid bet values never drift from code.
 */
export const openapiSpec: OpenApiObject = {
  openapi: '3.0.3',
  info: {
    title: 'Slot Server API',
    description:
      'HTTP API for the slot game backend. Used by the external QA automation pipeline (slot_pet_qa).',
    version: '1.0.0',
  },
  servers: [{ url: 'http://localhost:3001', description: 'Local development server' }],
  tags: [
    { name: 'health', description: 'Service health checks' },
    { name: 'auth', description: 'Authentication / session issuance' },
    { name: 'game', description: 'Game state and spin operations' },
    { name: 'test', description: 'Test-only helpers (enabled via ENABLE_TEST_SEED=true)' },
  ],
  components: {
    securitySchemes: {
      SessionKeyHeader: {
        type: 'apiKey',
        in: 'header',
        name: 'x-session-key',
        description:
          'Session key returned by POST /auth/login. Pass as the `x-session-key` header.',
      },
    },
    schemas: {
      Error: {
        type: 'object',
        description: 'Standard error response body.',
        required: ['error'],
        properties: {
          error: { type: 'string', example: 'Invalid bet' },
        },
      },
      HealthResponse: {
        type: 'object',
        required: ['status', 'service', 'time'],
        properties: {
          status: { type: 'string', example: 'ok' },
          service: { type: 'string', example: 'slot-server' },
          time: { type: 'string', format: 'date-time' },
        },
      },
      LoginRequest: {
        type: 'object',
        required: ['username', 'password'],
        properties: {
          username: { type: 'string', example: 'player1' },
          password: { type: 'string', example: 'secret' },
        },
      },
      LoginResponse: {
        type: 'object',
        required: ['key', 'userId', 'balance', 'lastSpin'],
        properties: {
          key: { type: 'string', description: 'Session key for authenticated endpoints' },
          userId: { type: 'string' },
          balance: { type: 'number', format: 'double', example: 100.5 },
          lastSpin: {
            allOf: [{ $ref: '#/components/schemas/LastSpin' }],
            nullable: true,
            description: 'Previous spin state, or null when the player has not spun yet.',
          },
        },
      },
      LastSpin: {
        type: 'object',
        required: ['wheels', 'reel_position'],
        properties: {
          wheels: {
            type: 'array',
            description: '9 visible symbols (column-major: reel1 rows 0-2, reel2, reel3).',
            items: { $ref: '#/components/schemas/SymbolId' },
            minItems: 9,
            maxItems: 9,
          },
          reel_position: {
            type: 'array',
            description: 'Stop position per reel.',
            items: { type: 'integer' },
            minItems: 3,
            maxItems: 3,
          },
        },
      },
      SymbolId: {
        type: 'integer',
        enum: [1, 2, 3, 4, 5, 6, 7, 8, 9],
      },
      WinLine: {
        type: 'object',
        required: ['line', 'symbol', 'amount'],
        properties: {
          line: { type: 'integer', enum: [1, 2, 3, 4, 5] },
          symbol: { $ref: '#/components/schemas/SymbolId' },
          amount: { type: 'number', format: 'double', example: 0.25 },
        },
      },
      InitResponse: {
        type: 'object',
        required: [
          'cmd',
          'key',
          'userId',
          'balance',
          'currency',
          'bets',
          'bet',
          'lines',
          'maxlines',
          'totalBet',
          'linesList',
          'wheels',
          'reel_position',
          'options',
          'reels',
          'version',
        ],
        properties: {
          cmd: { type: 'string', example: 'init' },
          key: { type: 'string' },
          userId: { type: 'string' },
          balance: { type: 'number', format: 'double' },
          currency: { type: 'string', example: 'USD' },
          bets: {
            type: 'array',
            description: 'Available bet values.',
            items: { $ref: '#/components/schemas/Bet' },
          },
          bet: { $ref: '#/components/schemas/Bet' },
          lines: { type: 'integer', example: 5 },
          maxlines: { type: 'integer', example: 5 },
          totalBet: { type: 'number', format: 'double' },
          linesList: {
            type: 'object',
            description: 'lineId -> [row on reel1, row on reel2, row on reel3]',
            additionalProperties: {
              type: 'array',
              items: { type: 'integer', enum: [0, 1, 2] },
              minItems: 3,
              maxItems: 3,
            },
          },
          wheels: {
            type: 'array',
            items: { $ref: '#/components/schemas/SymbolId' },
            minItems: 9,
            maxItems: 9,
          },
          reel_position: {
            type: 'array',
            items: { type: 'integer' },
            minItems: 3,
            maxItems: 3,
          },
          options: {
            type: 'object',
            properties: {
              autoPlay: { type: 'boolean' },
              turboSpin: { type: 'boolean' },
              isDisableFullScreen: { type: 'boolean' },
              elapsedTime: { type: 'boolean' },
              netWin: { type: 'boolean' },
              isLastWin: { type: 'boolean' },
            },
          },
          reels: {
            type: 'array',
            description: 'Reel strips (array of symbol id arrays).',
            items: {
              type: 'array',
              items: { $ref: '#/components/schemas/SymbolId' },
            },
          },
          version: { type: 'string', example: '1.0.0' },
        },
      },
      SpinRequest: {
        type: 'object',
        required: ['bet'],
        properties: {
          bet: { $ref: '#/components/schemas/Bet' },
        },
      },
      SpinResponse: {
        type: 'object',
        required: ['cmd', 'balance', 'bet', 'wheels', 'reel_position', 'wins', 'win', 'winpos'],
        properties: {
          cmd: { type: 'string', example: 'spin' },
          balance: { type: 'number', format: 'double' },
          bet: { type: 'number', format: 'double' },
          wheels: {
            type: 'array',
            items: { $ref: '#/components/schemas/SymbolId' },
            minItems: 9,
            maxItems: 9,
          },
          reel_position: {
            type: 'array',
            items: { type: 'integer' },
            minItems: 3,
            maxItems: 3,
          },
          wins: {
            type: 'array',
            items: { $ref: '#/components/schemas/WinLine' },
          },
          win: { type: 'number', format: 'double', description: 'Total win amount for the spin.' },
          winpos: {
            type: 'array',
            description: 'Line ids that won.',
            items: { type: 'integer', enum: [1, 2, 3, 4, 5] },
          },
        },
      },
      Bet: {
        type: 'number',
        enum: [...BETS],
        example: BETS[0],
      },
      TestSeedRequest: {
        type: 'object',
        properties: {
          balance: {
            type: 'number',
            format: 'double',
            minimum: 0,
            description: 'Exact balance to set. Defaults to 10000.',
          },
          username: {
            type: 'string',
            description: 'Player username. Defaults to an auto-generated value when blank.',
          },
          password: {
            type: 'string',
            description: "Player password. Defaults to 'pass123'.",
          },
          lastSpin: {
            allOf: [{ $ref: '#/components/schemas/LastSpin' }],
            nullable: true,
            description: 'Optional prior spin state. Defaults to null.',
          },
        },
      },
      TestSeedResponse: {
        type: 'object',
        required: ['username', 'password', 'balance', 'lastSpin'],
        properties: {
          username: { type: 'string' },
          password: { type: 'string' },
          balance: { type: 'number', format: 'double' },
          lastSpin: {
            allOf: [{ $ref: '#/components/schemas/LastSpin' }],
            nullable: true,
          },
        },
      },
    },
  },
  paths: {
    '/health': {
      get: {
        tags: ['health'],
        summary: 'Service health check',
        operationId: 'getHealth',
        responses: {
          '200': {
            description: 'Service is healthy.',
            content: {
              'application/json': {
                schema: { $ref: '#/components/schemas/HealthResponse' },
              },
            },
          },
        },
      },
    },
    '/auth/login': {
      post: {
        tags: ['auth'],
        summary: 'Log in or auto-register a player',
        description:
          'If the user does not exist it is created automatically. Returns a session key.',
        operationId: 'postAuthLogin',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: { $ref: '#/components/schemas/LoginRequest' },
            },
          },
        },
        responses: {
          '200': {
            description: 'Login successful; session created.',
            content: {
              'application/json': {
                schema: { $ref: '#/components/schemas/LoginResponse' },
              },
            },
          },
          '400': {
            description: 'Missing username/password, or user could not be created.',
            content: {
              'application/json': {
                schema: { $ref: '#/components/schemas/Error' },
              },
            },
          },
          '401': {
            description: 'Invalid password for an existing user.',
            content: {
              'application/json': {
                schema: { $ref: '#/components/schemas/Error' },
              },
            },
          },
        },
      },
    },
    '/init': {
      post: {
        tags: ['game'],
        summary: 'Initialize game state for the session',
        operationId: 'postInit',
        security: [{ SessionKeyHeader: [] }],
        responses: {
          '200': {
            description: 'Initial game state.',
            content: {
              'application/json': {
                schema: { $ref: '#/components/schemas/InitResponse' },
              },
            },
          },
          '401': {
            description: 'Missing, invalid or expired session key.',
            content: {
              'application/json': {
                schema: { $ref: '#/components/schemas/Error' },
              },
            },
          },
        },
      },
    },
    '/spin': {
      post: {
        tags: ['game'],
        summary: 'Perform a spin',
        operationId: 'postSpin',
        security: [{ SessionKeyHeader: [] }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: { $ref: '#/components/schemas/SpinRequest' },
            },
          },
        },
        responses: {
          '200': {
            description: 'Spin result.',
            content: {
              'application/json': {
                schema: { $ref: '#/components/schemas/SpinResponse' },
              },
            },
          },
          '400': {
            description: 'Invalid bet value, or insufficient balance.',
            content: {
              'application/json': {
                schema: { $ref: '#/components/schemas/Error' },
              },
            },
          },
          '401': {
            description: 'Missing, invalid or expired session key.',
            content: {
              'application/json': {
                schema: { $ref: '#/components/schemas/Error' },
              },
            },
          },
        },
      },
    },
    '/test/seed': {
      post: {
        tags: ['test'],
        summary: 'Seed a test player (test-only)',
        description:
          'Test-only endpoint. Only mounted when ENABLE_TEST_SEED=true (or NODE_ENV=test); ' +
          'otherwise it returns 404. Creates or updates a player with an exact balance and ' +
          'optional lastSpin state. Does NOT create a session — authenticate via POST /auth/login.',
        operationId: 'postTestSeed',
        requestBody: {
          required: false,
          content: {
            'application/json': {
              schema: { $ref: '#/components/schemas/TestSeedRequest' },
            },
          },
        },
        responses: {
          '201': {
            description: 'Player seeded.',
            content: {
              'application/json': {
                schema: { $ref: '#/components/schemas/TestSeedResponse' },
              },
            },
          },
          '400': {
            description: 'Invalid balance, username, password, or lastSpin shape.',
            content: {
              'application/json': {
                schema: { $ref: '#/components/schemas/Error' },
              },
            },
          },
          '500': {
            description: 'Could not seed user.',
            content: {
              'application/json': {
                schema: { $ref: '#/components/schemas/Error' },
              },
            },
          },
        },
      },
    },
  },
}
