import password from '@inquirer/password'
import { openDatabase } from './db'
import { setPassword } from './accounts'

const PASSWORD_MIN_LENGTH = 12

const [, , action, username] = process.argv
if (!username?.trim() || username.trim().length > 64 || (action !== 'create' && action !== 'reset')) {
  console.error('Supply a username (1–64 characters) after --')
  process.exit(1)
}
const secret = await password({ message: 'Password (12–256 characters)' })
if (secret.length < PASSWORD_MIN_LENGTH || secret.length > 256 || secret !== await password({ message: 'Repeat password' })) {
  console.error('Check password length and confirmation.')
  process.exit(1)
}
const db = openDatabase()
try {
  await setPassword(db, action, username, secret)
  console.log(action === 'create' ? 'Account created.' : 'Password updated. Sessions revoked.')
} catch (error) {
  console.error(error instanceof Error ? error.message : 'Account operation failed')
  process.exitCode = 1
} finally {
  db.$client.close()
}
