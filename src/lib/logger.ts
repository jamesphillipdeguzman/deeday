type LogLevel = 'info' | 'warn' | 'error'

const PII_KEYS = new Set([
  'name',
  'email',
  'birthdate',
  'notes',
  'giftIdeas',
  'relationship',
  'password',
  'token',
])

function redactValue(value: unknown, depth = 0): unknown {
  if (depth > 3 || value === null || value === undefined) return value
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
    return value
  }
  if (Array.isArray(value)) {
    return `[Array(${value.length})]`
  }
  if (value instanceof Error) {
    return { name: value.name, message: value.message }
  }
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {}
    for (const [k, v] of Object.entries(value)) {
      out[k] = PII_KEYS.has(k) ? '[REDACTED]' : redactValue(v, depth + 1)
    }
    return out
  }
  return String(value)
}

function emit(level: LogLevel, event: string, context?: Record<string, unknown>) {
  const payload = {
    ts: new Date().toISOString(),
    level,
    event,
    ...(context ? { context: redactValue(context) } : {}),
  }

  if (level === 'error') {
    console.error('[deeday]', payload)
  } else if (level === 'warn') {
    console.warn('[deeday]', payload)
  } else if (import.meta.env.DEV) {
    console.info('[deeday]', payload)
  }
}

export const logger = {
  info: (event: string, context?: Record<string, unknown>) => emit('info', event, context),
  warn: (event: string, context?: Record<string, unknown>) => emit('warn', event, context),
  error: (event: string, context?: Record<string, unknown>) => emit('error', event, context),
}
