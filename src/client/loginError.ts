export const loginError = (error: unknown) => {
  if (
    error instanceof Error &&
    (error.message === 'invalidLogin' || error.message === 'rateLimit')
  ) {
    return error.message
  }
  return 'failed'
}

export type LoginError = 'invalidLogin' | 'rateLimit' | 'failed'
