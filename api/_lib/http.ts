import type { VercelRequest, VercelResponse } from '@vercel/node'

export function sendJson(res: VercelResponse, status: number, body: unknown): void {
  res.status(status).setHeader('Content-Type', 'application/json; charset=utf-8').json(body)
}

export function parseBody<T = Record<string, unknown>>(req: VercelRequest): T | null {
  if (req.body === undefined || req.body === null) return null
  if (typeof req.body === 'string') {
    try {
      return JSON.parse(req.body) as T
    } catch {
      return null
    }
  }
  if (typeof req.body === 'object') {
    return req.body as T
  }
  return null
}
