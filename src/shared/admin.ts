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

export type AdminUserAction = 'create' | 'reset' | 'disable' | 'enable' | 'signOut'
