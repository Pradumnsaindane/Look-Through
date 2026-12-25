export type AuthMode = 'login' | 'signup' | 'reset'

type AuthErrorLike = {
  code?: unknown
  status?: unknown
  message?: unknown
}

const GENERIC_HTTP_MESSAGE = /^HTTP \d{3}\b/i

export function formatAuthErrorMessage(mode: AuthMode, error: unknown): string {
  const details: AuthErrorLike =
    typeof error === 'object' && error !== null ? (error as AuthErrorLike) : {}
  const rawCode = typeof details.code === 'string' ? details.code.trim() : ''
  const code = rawCode.toUpperCase()
  const status = typeof details.status === 'number' ? details.status : 0
  const message = typeof details.message === 'string' ? details.message.trim() : ''

  if (mode === 'reset') {
    if (status === 429 || code === 'OVER_REQUEST_RATE_LIMIT' || code === 'TOO_MANY_REQUESTS') {
      return 'Too many reset requests. Please wait a moment and try again.'
    }
    return 'We couldn’t send the password reset email. Check the address and try again.'
  }

  if (
    code === 'USER_ALREADY_EXISTS' ||
    code === 'USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL' ||
    code === 'EMAIL_EXISTS' ||
    status === 409
  ) {
    return 'An account already exists for this email. Sign in instead.'
  }

  if (
    code === 'EMAIL_NOT_VERIFIED' ||
    code === 'EMAIL_NOT_CONFIRMED'
  ) {
    return 'Please verify your email address before signing in.'
  }

  if (
    code === 'INVALID_EMAIL_OR_PASSWORD' ||
    code === 'INVALID_PASSWORD' ||
    code === 'INVALID_CREDENTIALS'
  ) {
    return 'The email or password is incorrect.'
  }

  if (
    code === 'SESSION_EXPIRED' ||
    code === 'BAD_JWT' ||
    code === 'INVALID_TOKEN' ||
    code === 'SESSION_NOT_FOUND' ||
    code === 'FAILED_TO_GET_SESSION' ||
    code === 'UNAUTHENTICATED'
  ) {
    return 'Your session could not be verified or has expired. Please sign in again.'
  }

  if (code === 'PASSWORD_TOO_SHORT' || code === 'PASSWORD_TOO_LONG' || code === 'WEAK_PASSWORD') {
    return 'Password does not meet the length requirements (8–128 characters).'
  }

  if (code === 'INVALID_EMAIL' || code === 'EMAIL_ADDRESS_INVALID') {
    return 'Please enter a valid email address.'
  }

  if (code === 'USER_NOT_FOUND' || code === 'USER_EMAIL_NOT_FOUND') {
    return 'No account was found for that email address.'
  }

  if (code === 'OVER_REQUEST_RATE_LIMIT' || code === 'TOO_MANY_REQUESTS' || status === 429) {
    return 'Too many attempts. Please wait a moment and try again.'
  }

  if (
    code === 'AUTH_NOT_CONFIGURED' ||
    code === 'AUTH_UPSTREAM_UNAVAILABLE' ||
    code === 'DATABASE_NOT_CONFIGURED' ||
    status === 500 ||
    status === 502 ||
    status === 503
  ) {
    return 'Authentication service is temporarily unavailable. Please try again.'
  }

  if (mode === 'login' && status === 401 && !code) {
    return 'The email or password is incorrect.'
  }

  if (
    message &&
    !GENERIC_HTTP_MESSAGE.test(message) &&
    message !== 'An unknown error occurred'
  ) {
    return message
  }

  return 'Authentication failed. Please check your details and try again.'
}
