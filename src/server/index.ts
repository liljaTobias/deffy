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
createApp(openDatabase()).listen(PORT, process.env.HOST || '127.0.0.1', () => {
  console.log('Deffy listening on port', PORT)
})
