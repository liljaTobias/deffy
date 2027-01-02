export const loginError = (error: unknown) => {
  if (
    error instanceof Error &&
    (error.message === 'invalidLogin' ||
      error.message === 'invalidPassword' ||
      error.message === 'rateLimit')
  ) {
    return error.message
  }
  return 'failed'
}

export type LoginError = 'invalidLogin' | 'invalidPassword' | 'rateLimit' | 'failed'
