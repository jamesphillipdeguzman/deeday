import type { VercelRequest, VercelResponse } from '@vercel/node'
import { createHash } from 'node:crypto'
import bcrypt from 'bcryptjs'
import { z } from 'zod'
import {
  clearSessionCookie,
  getAuthenticatedUser,
  isAdminEmail,
  setSessionCookie,
  signSessionToken,
} from './_lib/auth.js'
import { getSql } from './_lib/db.js'
import { getClientIp, parseBody, sendJson, verifyCsrfOrigin } from './_lib/http.js'

const BCRYPT_ROUNDS = 12
// Valid 60-char bcrypt hash used solely to equalize timing when email does not exist
const DUMMY_BCRYPT_HASH = '$2a$12$R9h/cIPz0gi.URNNX3kh2OPST9/PgBkqquzi.Ss7KIUgO2t0jWMUW'
const RATE_LIMIT_MAX_ATTEMPTS = 10
const RATE_LIMIT_WINDOW_MINUTES = 15

const credentialsSchema = z.object({
  email: z.string().trim().email('Valid email is required').max(254),
  password: z
    .string()
    .min(10, 'Password must be at least 10 characters')
    .max(72, 'Password must be 72 characters or fewer'),
})

function hashIdentifier(prefix: string, value: string): string {
  const digest = createHash('sha256').update(value).digest('hex').slice(0, 32)
  return `${prefix}:${digest}`
}

async function consumeRateLimit(
  sql: ReturnType<typeof getSql>,
  key: string
): Promise<boolean> {
  const rows = (await sql`
    INSERT INTO public.auth_rate_limits (key, attempts, window_start)
    VALUES (${key}, 1, now())
    ON CONFLICT (key) DO UPDATE SET
      attempts = CASE
        WHEN public.auth_rate_limits.window_start < now() - (${RATE_LIMIT_WINDOW_MINUTES} * interval '1 minute')
          THEN 1
        ELSE public.auth_rate_limits.attempts + 1
      END,
      window_start = CASE
        WHEN public.auth_rate_limits.window_start < now() - (${RATE_LIMIT_WINDOW_MINUTES} * interval '1 minute')
          THEN now()
        ELSE public.auth_rate_limits.window_start
      END
    RETURNING attempts
  `) as { attempts: number }[]

  const attempts = Number(rows[0]?.attempts ?? 1)
  return attempts <= RATE_LIMIT_MAX_ATTEMPTS
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  try {
    if (req.method === 'GET') {
      const user = await getAuthenticatedUser(req)
      if (!user) {
        return sendJson(res, 401, { error: 'Not authenticated' })
      }
      return sendJson(res, 200, {
        user: { ...user, isAdmin: isAdminEmail(user.email) },
      })
    }

    if (req.method !== 'POST') {
      res.setHeader('Allow', 'GET, POST')
      return sendJson(res, 405, { error: 'Method not allowed' })
    }

    if (!verifyCsrfOrigin(req)) {
      return sendJson(res, 403, { error: 'Forbidden' })
    }

    const bodyResult = parseBody<{ action?: string; email?: string; password?: string }>(req)
    if (!bodyResult.ok) {
      return sendJson(res, bodyResult.status, { error: bodyResult.error })
    }

    const body = bodyResult.data
    const action = body.action

    if (action === 'logout') {
      clearSessionCookie(res)
      return sendJson(res, 200, { ok: true })
    }

    if (action === 'me') {
      const user = await getAuthenticatedUser(req)
      if (!user) {
        return sendJson(res, 401, { error: 'Not authenticated' })
      }
      return sendJson(res, 200, {
        user: { ...user, isAdmin: isAdminEmail(user.email) },
      })
    }

    if (action !== 'register' && action !== 'login') {
      return sendJson(res, 400, { error: 'Invalid auth action' })
    }

    const parsed = credentialsSchema.safeParse({
      email: body.email ?? '',
      password: body.password ?? '',
    })
    if (!parsed.success) {
      return sendJson(res, 400, { error: parsed.error.issues[0]?.message ?? 'Invalid input' })
    }

    const normalizedEmail = parsed.data.email.toLowerCase()
    const sql = getSql()

    const ipAllowed = await consumeRateLimit(sql, hashIdentifier('ip', getClientIp(req)))
    const emailAllowed = await consumeRateLimit(sql, hashIdentifier('email', normalizedEmail))
    if (!ipAllowed || !emailAllowed) {
      return sendJson(res, 429, {
        error: 'Too many authentication attempts. Please try again in 15 minutes.',
      })
    }

    if (action === 'register') {
      const existing = await sql`
        SELECT id FROM public.users WHERE email = ${normalizedEmail} LIMIT 1
      `
      if (existing.length > 0) {
        return sendJson(res, 409, { error: 'Unable to create account with this email' })
      }

      const passwordHash = await bcrypt.hash(parsed.data.password, BCRYPT_ROUNDS)
      const inserted = await sql`
        INSERT INTO public.users (email, password_hash)
        VALUES (${normalizedEmail}, ${passwordHash})
        RETURNING id, email
      `
      const user = { id: String(inserted[0].id), email: String(inserted[0].email) }
      const token = await signSessionToken(user)
      setSessionCookie(res, token)
      return sendJson(res, 201, {
        user: { ...user, isAdmin: isAdminEmail(user.email) },
      })
    }

    // action === 'login'
    const rows = await sql`
      SELECT id, email, password_hash
      FROM public.users
      WHERE email = ${normalizedEmail}
      LIMIT 1
    `
    if (rows.length === 0) {
      // Constant-time mitigation against account enumeration
      await bcrypt.compare(parsed.data.password, DUMMY_BCRYPT_HASH)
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
    return sendJson(res, 200, {
      user: { ...user, isAdmin: isAdminEmail(user.email) },
    })
  } catch (err) {
    console.error('[api/auth] error:', err instanceof Error ? err.name : 'UnknownError')
    return sendJson(res, 500, { error: 'Authentication service unavailable' })
  }
}
