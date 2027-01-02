export type AdminOverview = {
  application: 'ok'
  database: 'ok' | 'unavailable'
  users: { count: number; usernames: string[] } | null
  usage: { inputTokens: number; outputTokens: number; cacheHits: number } | null
}
