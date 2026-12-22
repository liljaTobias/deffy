import argon2 from 'argon2'
import { eq } from 'drizzle-orm'
import { credentials } from '../shared/model'
import { sessions, users, type Store } from './db'

export async function setPassword(db: Store, action: 'create' | 'reset', username: string, password: string) {
  const valid = credentials.parse({ username, password })
  const passwordHash = await argon2.hash(password, { type: argon2.argon2id })
  db.transaction(tx => {
    if (action === 'create') {
      tx.insert(users).values({ username: valid.username, passwordHash }).run()
    } else {
      const updated = tx.update(users).set({ passwordHash }).where(eq(users.username, valid.username)).returning().get()
      if (!updated) throw Error('Unknown account')
      tx.delete(sessions).where(eq(sessions.userId, updated.id)).run()
    }
  })
}

export async function verifyCredentials(db: Store, username: string, password: string) {
  const user = db.select().from(users).where(eq(users.username, username)).get()
  if (!user) {
    await argon2.hash(password)
    return
  }
  if (await argon2.verify(user.passwordHash, password)) return user
}
