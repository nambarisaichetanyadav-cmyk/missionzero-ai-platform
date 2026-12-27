import { drizzle } from 'drizzle-orm/node-postgres'
import { Pool } from 'pg'
import * as schema from './schema'

// A dev-mode module reload would otherwise open a fresh Pool on every change,
// so the pool is cached on globalThis and reused across reloads.
const globalForDb = globalThis as unknown as { missionZeroPool?: Pool }

function createPool(): Pool {
  const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    max: 5,
    idleTimeoutMillis: 15_000,
    connectionTimeoutMillis: 10_000,
  })
  pool.on('error', (error) => {
    console.error('[missionzero] Idle Postgres client error:', error.message)
  })
  return pool
}

export const pool = globalForDb.missionZeroPool ?? createPool()
if (!globalForDb.missionZeroPool) globalForDb.missionZeroPool = pool

export const db = drizzle(pool, { schema })
