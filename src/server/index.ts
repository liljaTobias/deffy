import { existsSync, readFileSync } from 'node:fs'
import { parseEnv } from 'node:util'

import { createApp } from './api'
import { openDatabase } from './db'

if (existsSync('.env')) {
  const env = parseEnv(readFileSync('.env', 'utf8'))
  for (const name of ['GEMINI_API_KEY', 'GEMINI_MODEL']) {
    if (env[name]) {
      process.env[name] ??= env[name]
    }
  }
}
const PORT = Number(process.env.PORT || 3000)
const IS_DEV = process.argv.includes('--dev')
const APP_ORIGIN = process.env.APP_ORIGIN || 'http://localhost:' + (IS_DEV ? 5173 : PORT)
const ADMIN_ORIGIN =
  process.env.ADMIN_ORIGIN ?? (IS_DEV ? 'http://admin.localhost:5173' : undefined)
createApp(openDatabase(), APP_ORIGIN, ADMIN_ORIGIN).listen(
  PORT,
  process.env.HOST || '127.0.0.1',
  () => {
    console.log('Deffy listening on port', PORT)
  },
)
