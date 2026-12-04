import type { VercelRequest, VercelResponse } from '@vercel/node'
import { getAuthenticatedUser } from './_lib/auth.js'
import { getSql } from './_lib/db.js'
import { parseBody, sendJson, verifyCsrfOrigin } from './_lib/http.js'
import { userPreferencesSchema } from './_lib/validation.js'

export default async function handler(req: VercelRequest, res: VercelResponse) {
  try {
    if (!verifyCsrfOrigin(req)) {
      return sendJson(res, 403, { error: 'Forbidden' })
    }

    const user = await getAuthenticatedUser(req)
    if (!user) {
      return sendJson(res, 401, { error: 'Unauthorized' })
    }

    const sql = getSql()

    if (req.method === 'GET') {
      const rows = await sql`
        SELECT timezone, leap_day_policy, reminder_offsets
        FROM public.user_preferences
        WHERE user_id = ${user.id}
        LIMIT 1
      `
      if (rows.length === 0) {
        return sendJson(res, 200, { preferences: null })
      }
      const r = rows[0]
      return sendJson(res, 200, {
        preferences: {
          timezone: String(r.timezone),
          leapDayPolicy: r.leap_day_policy === 'mar1' ? 'mar1' : 'feb28',
          reminderOffsets: Array.isArray(r.reminder_offsets)
            ? r.reminder_offsets.map(Number)
            : [7, 1, 0],
        },
      })
    }

    if (req.method === 'PUT') {
      const bodyResult = parseBody(req)
      if (!bodyResult.ok) {
        return sendJson(res, bodyResult.status, { error: bodyResult.error })
      }

      const parsed = userPreferencesSchema.safeParse({
        browserNotificationsEnabled: false,
        ...bodyResult.data,
      })
      if (!parsed.success) {
        return sendJson(res, 400, {
          error: parsed.error.issues[0]?.message ?? 'Invalid preferences payload',
        })
      }

      const p = parsed.data
      await sql`
        INSERT INTO public.user_preferences (
          user_id, timezone, leap_day_policy, reminder_offsets
        )
        VALUES (
          ${user.id}, ${p.timezone}, ${p.leapDayPolicy}, ${p.reminderOffsets}
        )
        ON CONFLICT (user_id) DO UPDATE SET
          timezone = EXCLUDED.timezone,
          leap_day_policy = EXCLUDED.leap_day_policy,
          reminder_offsets = EXCLUDED.reminder_offsets
      `

      return sendJson(res, 200, {
        preferences: {
          timezone: p.timezone,
          leapDayPolicy: p.leapDayPolicy,
          reminderOffsets: p.reminderOffsets,
        },
      })
    }

    res.setHeader('Allow', 'GET, PUT')
    return sendJson(res, 405, { error: 'Method not allowed' })
  } catch (err) {
    console.error('[api/preferences] error:', err instanceof Error ? err.name : 'UnknownError')
    return sendJson(res, 500, { error: 'Failed to process preferences request' })
  }
}
