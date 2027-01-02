import argon2 from 'argon2'
import { and, eq } from 'drizzle-orm'
import { randomBytes } from 'node:crypto'
import { z } from 'zod'

import { ADMIN_USER_ACTIONS } from '../shared/admin'
import { CREDENTIALS } from '../shared/model'
import { SESSIONS, USERS } from './db'

import type { Store } from './db'

export const hashPassword = (password: string) => argon2.hash(password, { type: argon2.argon2id })

export const setPassword = async (
  db: Store,
  action: 'create' | 'create-admin' | 'reset',
  username: string,
  password: string,
) => {
  const valid = CREDENTIALS.parse({ username, password })
  const passwordHash = await hashPassword(password)
  db.transaction(tx => {
    if (action !== 'reset') {
      const accountType = action === 'create-admin' ? 'admin' : 'regular'
      tx.insert(USERS)
        .values({ username: valid.username, passwordHash, accountType, createdAt: Date.now() })
        .run()
    } else {
      const updated = tx
        .update(USERS)
        .set({ passwordHash, mustChangePassword: false })
        .where(eq(USERS.username, valid.username))
        .returning()
        .get()
      if (!updated) throw Error('Unknown account')
      tx.delete(SESSIONS).where(eq(SESSIONS.userId, updated.id)).run()
    }
  })
}

const generatePassword = () => randomBytes(18).toString('base64url')

const USER_ACTION = z.strictObject({
  username: CREDENTIALS.shape.username.refine(name => !name.includes('\0')),
  action: z.enum(ADMIN_USER_ACTIONS),
})

export const manageUser = async (db: Store, body: unknown) => {
  const { username, action } = USER_ACTION.parse(body)
  if (action === 'create') {
    const temporaryPassword = generatePassword()
    const passwordHash = await hashPassword(temporaryPassword)
    const result = db
      .insert(USERS)
      .values({ username, passwordHash, createdAt: Date.now(), mustChangePassword: true })
      .onConflictDoNothing({ target: USERS.username })
      .run()
    if (!result.changes) return 'usernameTaken'
    return { temporaryPassword }
  }

  const temporaryPassword = action === 'reset' ? generatePassword() : undefined
  const passwordHash = temporaryPassword && (await hashPassword(temporaryPassword))
  return db.transaction(
    tx => {
      const target = and(eq(USERS.username, username), eq(USERS.accountType, 'regular'))
      const user = tx.select({ id: USERS.id }).from(USERS).where(target).get()
      if (!user) return 'notFound'
      if (passwordHash) {
        tx.update(USERS).set({ passwordHash, mustChangePassword: true }).where(target).run()
      } else if (action === 'disable' || action === 'enable') {
        tx.update(USERS)
          .set({ isDisabled: action === 'disable' })
          .where(target)
          .run()
      }
      if (action !== 'enable') {
        tx.delete(SESSIONS).where(eq(SESSIONS.userId, user.id)).run()
      }
      return { temporaryPassword }
    },
    { behavior: 'immediate' },
  )
}

export const verifyCredentials = async (db: Store, username: string, password: string) => {
  const user = db.select().from(USERS).where(eq(USERS.username, username)).get()
  if (!user) {
    await argon2.hash(password)
    return
  }
  if (await argon2.verify(user.passwordHash, password)) return user
}
