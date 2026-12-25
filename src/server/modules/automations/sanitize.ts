const secretKeyPattern = /(secret|token|password|passwd|credential|authorization|cookie|api[_-]?key|private[_-]?key|session)/i

const MAX_STRING = 500
const MAX_ARRAY = 25
const MAX_KEYS = 40
const MAX_DEPTH = 5

/**
 * Removes credentials and bounds execution payloads before they are persisted or returned
 * to the execution history inspector. This is applied on the server only.
 */
export function sanitizeForHistory(value: unknown, depth = 0): unknown {
  if (value === null || value === undefined) return value ?? null
  if (typeof value === 'string') {
    return value.length > MAX_STRING ? `${value.slice(0, MAX_STRING)}…` : value
  }
  if (typeof value === 'number' || typeof value === 'boolean') return value
  if (value instanceof Date) return value.toISOString()
  if (depth >= MAX_DEPTH) return '[truncated]'
  if (Array.isArray(value)) {
    return value.slice(0, MAX_ARRAY).map((item) => sanitizeForHistory(item, depth + 1))
  }
  if (typeof value === 'object') {
    const output: Record<string, unknown> = {}
    let count = 0
    for (const [key, nested] of Object.entries(value as Record<string, unknown>)) {
      if (count >= MAX_KEYS) {
        output._truncated = true
        break
      }
      count += 1
      output[key] = secretKeyPattern.test(key) ? '[redacted]' : sanitizeForHistory(nested, depth + 1)
    }
    return output
  }
  return String(value).slice(0, MAX_STRING)
}

/** Converts an error into a safe, bounded history message without stack traces or internals. */
export function safeErrorMessage(message: string | null | undefined, fallback = 'The action could not be completed.'): string {
  if (!message) return fallback
  const cleaned = message
    .replace(/postgres(?:ql)?:\/\/\S+/gi, '[redacted]')
    .replace(/bearer\s+\S+/gi, '[redacted]')
    .replace(/[A-Za-z0-9_-]{24,}/g, '[redacted]')
    .replace(/\s+/g, ' ')
    .trim()
  if (!cleaned) return fallback
  return cleaned.length > 280 ? `${cleaned.slice(0, 280)}…` : cleaned
}
