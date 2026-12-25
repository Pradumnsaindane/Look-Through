import { AppError } from '../../../shared/errors/AppError.js'

export type AutomationApiRequest = {
  method?: string
  query?: Record<string, string | string[] | undefined>
  body?: unknown
  headers?: Record<string, string | string[] | undefined>
}

export type AutomationApiResponse = {
  status: (code: number) => AutomationApiResponse
  json: (body: unknown) => AutomationApiResponse
  setHeader?: (name: string, value: string) => void
}

export function textValue(value: unknown, max = 500): string {
  return typeof value === 'string' ? value.trim().slice(0, max) : ''
}

export function firstValue(value: string | string[] | undefined): string {
  return Array.isArray(value) ? value[0] ?? '' : value ?? ''
}

export function bodyOf(req: AutomationApiRequest): Record<string, unknown> {
  return req.body && typeof req.body === 'object' && !Array.isArray(req.body)
    ? (req.body as Record<string, unknown>)
    : {}
}

export function fail(
  res: AutomationApiResponse,
  status: number,
  code: string,
  message: string
): AutomationApiResponse {
  return res.status(status).json({ ok: false, error: { code, message } })
}

export function handleAutomationError(
  res: AutomationApiResponse,
  error: unknown,
  label: string,
  fallbackCode: string,
  fallbackMessage: string
): AutomationApiResponse {
  type ErrorLike = { name?: string; status?: number; statusCode?: number; code?: string; message?: string } | null
  const authLike = error as ErrorLike
  if (authLike && authLike.name === 'AuthError' && typeof authLike.status === 'number' && typeof authLike.code === 'string') {
    return fail(res, authLike.status, authLike.code, authLike.message ?? 'The request could not be authorized.')
  }
  if (error instanceof AppError || (authLike && typeof authLike.statusCode === 'number' && typeof authLike.code === 'string')) {
    const appError = error as AppError
    return fail(res, appError.statusCode, appError.code, appError.message)
  }
  const message = error instanceof Error ? error.message : String(error)
  const isDbConfig = message.includes('DATABASE_URL') || message.includes('database client')
  if (!isDbConfig) console.error(`[${label}] request failed:`, error instanceof Error ? error.name : 'unknown')
  if (isDbConfig) return fail(res, 503, 'DATABASE_NOT_CONFIGURED', 'Database service is currently unavailable.')
  return fail(res, 500, fallbackCode, fallbackMessage)
}
