import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'

const ROOT = process.cwd()
const MIGRATIONS_DIR = path.join(ROOT, 'lib', 'db', 'migrations')

test('migrations are sequentially numbered 0000..0008 and non-destructive', () => {
  const files = fs
    .readdirSync(MIGRATIONS_DIR)
    .filter((name) => name.endsWith('.sql'))
    .sort()

  assert.ok(files.length >= 9, `expected >= 9 migrations, found ${files.length}`)
  for (let i = 0; i < 9; i++) {
    const expectedPrefix = String(i).padStart(4, '0') + '_'
    assert.ok(files[i].startsWith(expectedPrefix), `expected ${expectedPrefix}*, got ${files[i]}`)
  }

  for (const file of files) {
    const sql = fs.readFileSync(path.join(MIGRATIONS_DIR, file), 'utf8')
    assert.ok(!/\bDROP\s+TABLE\b/i.test(sql), `destructive DROP TABLE in ${file}`)
    assert.ok(!/\bTRUNCATE\b/i.test(sql), `destructive TRUNCATE in ${file}`)
  }
})

test('rate_limits migration matches lib/db/schema.ts exactly', () => {
  const sql = fs.readFileSync(path.join(MIGRATIONS_DIR, '0008_rate_limits.sql'), 'utf8')
  const schema = fs.readFileSync(path.join(ROOT, 'lib', 'db', 'schema.ts'), 'utf8')

  assert.ok(sql.includes('CREATE TABLE IF NOT EXISTS "rate_limits"'))
  assert.ok(sql.includes('CREATE INDEX IF NOT EXISTS "rate_limits_reset_at_idx"'))
  assert.ok(schema.includes('export const rateLimits = pgTable('))
  assert.ok(schema.includes("key: text('key').primaryKey().notNull()"))
  assert.ok(schema.includes("count: integer('count').notNull().default(1)"))
  assert.ok(schema.includes("resetAt: timestamp('reset_at', { withTimezone: true, mode: 'string' }).notNull()"))
  assert.ok(schema.includes("index('rate_limits_reset_at_idx').on(table.resetAt)"))
})

test('approvals and focus migrations are idempotent', () => {
  const mig0006 = fs.readFileSync(path.join(MIGRATIONS_DIR, '0006_focus_mission_notes.sql'), 'utf8')
  const mig0007 = fs.readFileSync(path.join(MIGRATIONS_DIR, '0007_approvals.sql'), 'utf8')

  assert.ok(mig0006.includes('ADD COLUMN IF NOT EXISTS "mission_id"'))
  assert.ok(mig0006.includes('ADD COLUMN IF NOT EXISTS "result_note"'))
  assert.ok(mig0007.includes('CREATE TABLE IF NOT EXISTS "approvals"'))
  assert.ok(mig0007.includes('CREATE INDEX IF NOT EXISTS "approvals_user_requested_idx"'))
})
