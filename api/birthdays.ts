import type { VercelRequest, VercelResponse } from '@vercel/node'
import { z } from 'zod'
import { getAuthenticatedUser } from './_lib/auth.js'
import { getSql } from './_lib/db.js'
import { parseBody, sendJson } from './_lib/http.js'
import { birthdayMemberInputSchema } from './_lib/validation.js'

interface BirthdayMemberDto {
  id: string
  name: string
  birthMonth: number
  birthDay: number
  birthYear: number | null
  relationship: string
  tags: string[]
  notes: string
  giftIdeas: string[]
  createdAt: string
  updatedAt: string
}

interface DbBirthdayRow {
  id: string
  user_id: string
  name: string
  relationship: string
  birth_month: number
  birth_day: number
  birth_year: number | null
  tags: string[] | null
  notes: string | null
  gift_ideas: string | null
  created_at: string
  updated_at: string
}

function parseGiftIdeas(raw: string | null): string[] {
  if (!raw) return []
  try {
    const parsed = JSON.parse(raw)
    if (Array.isArray(parsed)) {
      return parsed.filter((item): item is string => typeof item === 'string')
    }
  } catch {
    // Fallback for plain comma-separated text
  }
  return raw
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
}

function rowToMember(row: DbBirthdayRow): BirthdayMemberDto {
  return {
    id: String(row.id),
    name: String(row.name),
    relationship: String(row.relationship),
    birthMonth: Number(row.birth_month),
    birthDay: Number(row.birth_day),
    birthYear: row.birth_year === null ? null : Number(row.birth_year),
    tags: Array.isArray(row.tags) ? row.tags : [],
    notes: row.notes ?? '',
    giftIdeas: parseGiftIdeas(row.gift_ideas),
    createdAt: new Date(row.created_at).toISOString(),
    updatedAt: new Date(row.updated_at).toISOString(),
  }
}

const uuidSchema = z.string().uuid('Invalid birthday ID')

export default async function handler(req: VercelRequest, res: VercelResponse) {
  try {
    const user = await getAuthenticatedUser(req)
    if (!user) {
      return sendJson(res, 401, { error: 'Unauthorized' })
    }

    const sql = getSql()

    if (req.method === 'GET') {
      const rows = (await sql`
        SELECT id, user_id, name, relationship, birth_month, birth_day, birth_year,
               tags, notes, gift_ideas, created_at, updated_at
        FROM public.birthdays
        WHERE user_id = ${user.id}
        ORDER BY created_at ASC
      `) as DbBirthdayRow[]

      return sendJson(res, 200, { members: rows.map(rowToMember) })
    }

    if (req.method === 'POST') {
      const body = parseBody<{ members?: unknown[]; id?: string } & Record<string, unknown>>(req)
      if (!body) {
        return sendJson(res, 400, { error: 'Invalid JSON body' })
      }

      const rawItems = Array.isArray(body.members) ? body.members : [body]
      if (rawItems.length === 0 || rawItems.length > 200) {
        return sendJson(res, 400, { error: 'Provide between 1 and 200 birthdays' })
      }

      const savedMembers: BirthdayMemberDto[] = []
      for (const item of rawItems) {
        const parsed = birthdayMemberInputSchema.safeParse(item)
        if (!parsed.success) {
          return sendJson(res, 400, {
            error: parsed.error.issues[0]?.message ?? 'Invalid birthday payload',
          })
        }

        const candidateId =
          typeof (item as { id?: unknown }).id === 'string' &&
          uuidSchema.safeParse((item as { id?: unknown }).id).success
            ? String((item as { id?: unknown }).id)
            : crypto.randomUUID()

        const d = parsed.data
        const giftIdeasJson = JSON.stringify(d.giftIdeas)

        const inserted = (await sql`
          INSERT INTO public.birthdays (
            id, user_id, name, relationship, birth_month, birth_day, birth_year,
            tags, notes, gift_ideas
          )
          VALUES (
            ${candidateId}, ${user.id}, ${d.name}, ${d.relationship},
            ${d.birthMonth}, ${d.birthDay}, ${d.birthYear},
            ${d.tags}, ${d.notes}, ${giftIdeasJson}
          )
          ON CONFLICT (id) DO UPDATE SET
            name = EXCLUDED.name,
            relationship = EXCLUDED.relationship,
            birth_month = EXCLUDED.birth_month,
            birth_day = EXCLUDED.birth_day,
            birth_year = EXCLUDED.birth_year,
            tags = EXCLUDED.tags,
            notes = EXCLUDED.notes,
            gift_ideas = EXCLUDED.gift_ideas
          WHERE public.birthdays.user_id = ${user.id}
          RETURNING id, user_id, name, relationship, birth_month, birth_day, birth_year,
                    tags, notes, gift_ideas, created_at, updated_at
        `) as DbBirthdayRow[]

        if (inserted.length > 0) {
          savedMembers.push(rowToMember(inserted[0]))
        }
      }

      return sendJson(res, 201, { members: savedMembers })
    }

    if (req.method === 'PUT') {
      const body = parseBody<{ id?: unknown } & Record<string, unknown>>(req)
      if (!body) {
        return sendJson(res, 400, { error: 'Invalid JSON body' })
      }

      const idCheck = uuidSchema.safeParse(body.id)
      if (!idCheck.success) {
        return sendJson(res, 400, { error: 'Valid birthday id is required' })
      }

      const parsed = birthdayMemberInputSchema.safeParse(body)
      if (!parsed.success) {
        return sendJson(res, 400, {
          error: parsed.error.issues[0]?.message ?? 'Invalid birthday payload',
        })
      }

      const d = parsed.data
      const giftIdeasJson = JSON.stringify(d.giftIdeas)

      const updated = (await sql`
        UPDATE public.birthdays
        SET
          name = ${d.name},
          relationship = ${d.relationship},
          birth_month = ${d.birthMonth},
          birth_day = ${d.birthDay},
          birth_year = ${d.birthYear},
          tags = ${d.tags},
          notes = ${d.notes},
          gift_ideas = ${giftIdeasJson}
        WHERE id = ${idCheck.data} AND user_id = ${user.id}
        RETURNING id, user_id, name, relationship, birth_month, birth_day, birth_year,
                  tags, notes, gift_ideas, created_at, updated_at
      `) as DbBirthdayRow[]

      if (updated.length === 0) {
        return sendJson(res, 404, { error: 'Birthday not found' })
      }

      return sendJson(res, 200, { member: rowToMember(updated[0]) })
    }

    if (req.method === 'DELETE') {
      const queryId = Array.isArray(req.query.id) ? req.query.id[0] : req.query.id
      const body = parseBody<{ id?: unknown }>(req)
      const rawId = queryId ?? body?.id

      const idCheck = uuidSchema.safeParse(rawId)
      if (!idCheck.success) {
        return sendJson(res, 400, { error: 'Valid birthday id is required' })
      }

      const deleted = await sql`
        DELETE FROM public.birthdays
        WHERE id = ${idCheck.data} AND user_id = ${user.id}
        RETURNING id
      `
      if (deleted.length === 0) {
        return sendJson(res, 404, { error: 'Birthday not found' })
      }

      return sendJson(res, 200, { deletedId: idCheck.data })
    }

    res.setHeader('Allow', 'GET, POST, PUT, DELETE')
    return sendJson(res, 405, { error: 'Method not allowed' })
  } catch (err) {
    console.error('[api/birthdays] request failed:', err instanceof Error ? err.name : 'UnknownError')
    return sendJson(res, 500, { error: 'Failed to process birthday request' })
  }
}
