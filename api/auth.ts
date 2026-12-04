import type { VercelRequest, VercelResponse } from '@vercel/node'
import bcrypt from 'bcryptjs'
import { z } from 'zod'
import {
  clearSessionCookie,
  getAuthenticatedUser,
  setSessionCookie,
  signSessionToken,
} from './_lib/auth.js'
import { getSql } from './_lib/db.js'
import { parseBody, sendJson } from './_lib/http.js'

const credentialsSchema = z.object({
  email: z.string().trim().email('Valid email is required').max(254),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .max(128, 'Password is too long'),
})

export default async function handler(req: VercelRequest, res: VercelResponse) {
  try {
    if (req.method === 'GET') {
      const user = await getAuthenticatedUser(req)
      if (!user) {
        return sendJson(res, 401, { error: 'Not authenticated' })
      }
      return sendJson(res, 200, { user })
    }

    if (req.method !== 'POST') {
      res.setHeader('Allow', 'GET, POST')
      return sendJson(res, 405, { error: 'Method not allowed' })
    }

    const body = parseBody<{ action?: string; email?: string; password?: string }>(req)
    const action = body?.action

    if (action === 'logout') {
      clearSessionCookie(res)
      return sendJson(res, 200, { ok: true })
    }

    if (action === 'me') {
      const user = await getAuthenticatedUser(req)
      if (!user) {
        return sendJson(res, 401, { error: 'Not authenticated' })
      }
      return sendJson(res, 200, { user })
    }

    if (action !== 'register' && action !== 'login') {
      return sendJson(res, 400, { error: 'Invalid auth action' })
    }

    const parsed = credentialsSchema.safeParse({
      email: body?.email ?? '',
      password: body?.password ?? '',
    })
    if (!parsed.success) {
      return sendJson(res, 400, { error: parsed.error.issues[0]?.message ?? 'Invalid input' })
    }

    const normalizedEmail = parsed.data.email.toLowerCase()
    const sql = getSql()

    if (action === 'register') {
      const existing = await sql`
        SELECT id FROM public.users WHERE email = ${normalizedEmail} LIMIT 1
      `
      if (existing.length > 0) {
        return sendJson(res, 409, { error: 'An account with this email already exists' })
      }

      const passwordHash = await bcrypt.hash(parsed.data.password, 12)
      const inserted = await sql`
        INSERT INTO public.users (email, password_hash)
        VALUES (${normalizedEmail}, ${passwordHash})
        RETURNING id, email
      `
      const user = { id: String(inserted[0].id), email: String(inserted[0].email) }
      const token = await signSessionToken(user)
      setSessionCookie(res, token)
      return sendJson(res, 201, { user })
    }

    // action === 'login'
    const rows = await sql`
      SELECT id, email, password_hash
      FROM public.users
      WHERE email = ${normalizedEmail}
      LIMIT 1
    `
    if (rows.length === 0) {
      return sendJson(res, 401, { error: 'Invalid email or password' })
    }

    const row = rows[0]
    const valid = await bcrypt.compare(parsed.data.password, String(row.password_hash))
    if (!valid) {
      return sendJson(res, 401, { error: 'Invalid email or password' })
    }

    const user = { id: String(row.id), email: String(row.email) }
    const token = await signSessionToken(user)
    setSessionCookie(res, token)
    return sendJson(res, 200, { user })
  } catch (err) {
    console.error('[api/auth] request failed:', err instanceof Error ? err.name : 'UnknownError')
    return sendJson(res, 500, { error: 'Authentication service unavailable' })
  }
}
