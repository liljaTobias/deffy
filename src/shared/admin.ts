export type AdminOverview = {
  application: 'ok'
  database: 'ok' | 'unavailable'
  users: { count: number; accounts: AdminUser[] } | null
  usage: { inputTokens: number; outputTokens: number; cacheHits: number } | null
}

export type AdminUser = {
  username: string
  isDisabled: boolean
  createdAt: number | null
  lastSignInAt: number | null
}

export const ADMIN_USER_ACTIONS = ['create', 'reset', 'disable', 'enable', 'signOut'] as const
export type AdminUserAction = (typeof ADMIN_USER_ACTIONS)[number]
