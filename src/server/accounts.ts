import argon2 from 'argon2'
import { eq } from 'drizzle-orm'

import { CREDENTIALS } from '../shared/model'
import { SESSIONS, USERS } from './db'

import type { Store } from './db'

export const setPassword = async (
  db: Store,
  action: 'create' | 'create-admin' | 'reset',
  username: string,
  password: string,
) => {
  const valid = CREDENTIALS.parse({ username, password })
  const passwordHash = await argon2.hash(password, { type: argon2.argon2id })
  db.transaction(tx => {
    if (action !== 'reset') {
      const accountType = action === 'create-admin' ? 'admin' : 'regular'
      tx.insert(USERS).values({ username: valid.username, passwordHash, accountType }).run()
    } else {
      const updated = tx
        .update(USERS)
        .set({ passwordHash })
        .where(eq(USERS.username, valid.username))
        .returning()
        .get()
      if (!updated) throw Error('Unknown account')
      tx.delete(SESSIONS).where(eq(SESSIONS.userId, updated.id)).run()
    }
  })
}

export const verifyCredentials = async (db: Store, username: string, password: string) => {
  const user = db.select().from(USERS).where(eq(USERS.username, username)).get()
  if (!user) {
    await argon2.hash(password)
    return
  }
  if (await argon2.verify(user.passwordHash, password)) return user
}
