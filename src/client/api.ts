export const api = async <T>(
  path: string,
  method: 'GET' | 'PUT' | 'PATCH' | 'POST' | 'DELETE' = 'GET',
  body?: unknown,
) => {
  const response = await fetch('/api' + path, {
    method,
    headers: { 'Content-Type': 'application/json' },
    ...(method !== 'GET' && { body: JSON.stringify(body) }),
  })
  if (response.status === 204) return undefined as T
  const result: unknown = await response.json()
  if (!response.ok) {
    if (response.status === 401 && path !== '/auth/login') {
      window.dispatchEvent(new Event('signedOut'))
    }
    const code = result && typeof result === 'object' && 'code' in result ? result.code : undefined
    throw new Error(typeof code === 'string' && code ? code : 'failed')
  }
  return result as T
}
