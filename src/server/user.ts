import password from '@inquirer/password'

import { setPassword } from './accounts'
import { openDatabase } from './db'

const PASSWORD_MIN_LENGTH = 12

const [, , ACTION, USERNAME] = process.argv
if (
  !USERNAME?.trim() ||
  USERNAME.trim().length > 64 ||
  (ACTION !== 'create' && ACTION !== 'create-admin' && ACTION !== 'reset')
) {
  console.error('Supply a username (1–64 characters) after --')
  process.exit(1)
}
const SECRET = await password({ message: 'Password (12–256 characters)' })
if (
  SECRET.length < PASSWORD_MIN_LENGTH ||
  SECRET.length > 256 ||
  SECRET !== (await password({ message: 'Repeat password' }))
) {
  console.error('Check password length and confirmation.')
  process.exit(1)
}
const DB = openDatabase()
try {
  await setPassword(DB, ACTION, USERNAME, SECRET)
  console.log(ACTION === 'reset' ? 'Password updated. Sessions revoked.' : 'Account created.')
} catch (error) {
  console.error(error instanceof Error ? error.message : 'Account operation failed')
  process.exitCode = 1
} finally {
  DB.$client.close()
}
