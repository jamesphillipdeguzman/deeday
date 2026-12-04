import type { VercelRequest, VercelResponse } from '@vercel/node'

export const MAX_JSON_BODY_BYTES = 16 * 1024 // 16 KB

const STATE_CHANGING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE'])

export function sendJson(res: VercelResponse, status: number, body: unknown): void {
  res
    .status(status)
    .setHeader('Content-Type', 'application/json; charset=utf-8')
    .setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private')
    .setHeader('Pragma', 'no-cache')
    .json(body)
}

export function verifyCsrfOrigin(req: VercelRequest): boolean {
  const method = (req.method ?? 'GET').toUpperCase()
  if (!STATE_CHANGING_METHODS.has(method)) return true

  const hostHeader = req.headers['x-forwarded-host'] ?? req.headers.host
  const expectedHost = Array.isArray(hostHeader) ? hostHeader[0] : hostHeader
  if (!expectedHost) return false

  const originHeader = req.headers.origin
  const refererHeader = req.headers.referer
  const candidate = Array.isArray(originHeader)
    ? originHeader[0]
    : originHeader ?? (Array.isArray(refererHeader) ? refererHeader[0] : refererHeader)

  if (!candidate) return false

  try {
    const parsed = new URL(candidate)
    return parsed.host.toLowerCase() === expectedHost.toLowerCase()
  } catch {
    return false
  }
}

export function getClientIp(req: VercelRequest): string {
  const forwarded = req.headers['x-forwarded-for']
  const raw = Array.isArray(forwarded) ? forwarded[0] : forwarded
  if (raw) {
    return raw.split(',')[0].trim().slice(0, 64)
  }
  const realIp = req.headers['x-real-ip']
  return (Array.isArray(realIp) ? realIp[0] : realIp)?.trim().slice(0, 64) || 'unknown'
}

export function parseBody<T = Record<string, unknown>>(
  req: VercelRequest
): { ok: true; data: T } | { ok: false; status: number; error: string } {
  const contentLengthHeader = req.headers['content-length']
  const contentLength = Number(Array.isArray(contentLengthHeader) ? contentLengthHeader[0] : contentLengthHeader)
  if (Number.isFinite(contentLength) && contentLength > MAX_JSON_BODY_BYTES) {
    return { ok: false, status: 413, error: 'Request payload too large' }
  }

  if (req.body === undefined || req.body === null) {
    return { ok: false, status: 400, error: 'Request body is required' }
  }

  if (typeof req.body === 'string') {
    if (Buffer.byteLength(req.body, 'utf8') > MAX_JSON_BODY_BYTES) {
      return { ok: false, status: 413, error: 'Request payload too large' }
    }
    try {
      return { ok: true, data: JSON.parse(req.body) as T }
    } catch {
      return { ok: false, status: 400, error: 'Invalid JSON body' }
    }
  }

  if (typeof req.body === 'object') {
    const serializedBytes = Buffer.byteLength(JSON.stringify(req.body), 'utf8')
    if (serializedBytes > MAX_JSON_BODY_BYTES) {
      return { ok: false, status: 413, error: 'Request payload too large' }
    }
    return { ok: true, data: req.body as T }
  }

  return { ok: false, status: 400, error: 'Invalid JSON body' }
}
