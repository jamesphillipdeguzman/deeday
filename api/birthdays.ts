import type { VercelRequest, VercelResponse } from '@vercel/node'
import { z } from 'zod'
import { getAuthenticatedUser } from './_lib/auth.js'
import { decryptForUser, encryptForUser } from './_lib/crypto.js'
import { getSql } from './_lib/db.js'
import { parseBody, sendJson, verifyCsrfOrigin } from './_lib/http.js'
import { birthdayMemberInputSchema } from './_lib/validation.js'

type EventType = 'birthday' | 'anniversary' | 'special_day'

interface BirthdayMemberDto {
  id: string
  name: string
  eventType: EventType
  eventLabel: string | null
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

interface EncryptedSensitivePayload {
  birthMonth: number
  birthDay: number
  birthYear: number | null
  notes: string
  giftIdeas: string[]
}

interface DbBirthdayRow {
  id: string
  name: string
  event_type: string | null
  event_label: string | null
  relationship: string
  birthdate_enc: string | null
  birth_month: number | null
  birth_day: number | null
  birth_year: number | null
  tags: string[] | null
  notes: string | null
  gift_ideas: string | null
  created_at: string
  updated_at: string
}

function parseLegacyGiftIdeas(raw: string | null): string[] {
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

function normalizeEventType(raw: string | null | undefined): EventType {
  if (raw === 'anniversary' || raw === 'special_day') return raw
  return 'birthday'
}

function rowToMember(
  row: DbBirthdayRow,
  userId: string
): { member: BirthdayMemberDto; needsBackfill: boolean; encryptedPayload?: string } {
  const eventType = normalizeEventType(row.event_type)
  const eventLabel = row.event_label ? String(row.event_label) : null

  if (row.birthdate_enc) {
    const decrypted = decryptForUser<EncryptedSensitivePayload>(row.birthdate_enc, userId)
    return {
      needsBackfill: false,
      member: {
        id: String(row.id),
        name: String(row.name),
        eventType,
        eventLabel,
        relationship: String(row.relationship),
        birthMonth: Number(decrypted.birthMonth),
        birthDay: Number(decrypted.birthDay),
        birthYear: decrypted.birthYear === null ? null : Number(decrypted.birthYear),
        tags: Array.isArray(row.tags) ? row.tags : [],
        notes: typeof decrypted.notes === 'string' ? decrypted.notes : '',
        giftIdeas: Array.isArray(decrypted.giftIdeas) ? decrypted.giftIdeas : [],
        createdAt: new Date(row.created_at).toISOString(),
        updatedAt: new Date(row.updated_at).toISOString(),
      },
    }
  }

  // Legacy plaintext row fallback + lazy encryption backfill
  const legacyPayload: EncryptedSensitivePayload = {
    birthMonth: Number(row.birth_month ?? 1),
    birthDay: Number(row.birth_day ?? 1),
    birthYear: row.birth_year === null ? null : Number(row.birth_year),
    notes: row.notes ?? '',
    giftIdeas: parseLegacyGiftIdeas(row.gift_ideas),
  }

  return {
    needsBackfill: true,
    encryptedPayload: encryptForUser(legacyPayload, userId),
    member: {
      id: String(row.id),
      name: String(row.name),
      eventType,
      eventLabel,
      relationship: String(row.relationship),
      ...legacyPayload,
      tags: Array.isArray(row.tags) ? row.tags : [],
      createdAt: new Date(row.created_at).toISOString(),
      updatedAt: new Date(row.updated_at).toISOString(),
    },
  }
}

const uuidSchema = z.string().uuid('Invalid birthday ID')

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
      const rows = (await sql`
        SELECT id, name, event_type, event_label, relationship, birthdate_enc,
               birth_month, birth_day, birth_year,
               tags, notes, gift_ideas, created_at, updated_at
        FROM public.birthdays
        WHERE user_id = ${user.id}
        ORDER BY created_at ASC
      `) as DbBirthdayRow[]

      const members: BirthdayMemberDto[] = []
      for (const row of rows) {
        const result = rowToMember(row, user.id)
        members.push(result.member)
        if (result.needsBackfill && result.encryptedPayload) {
          await sql`
            UPDATE public.birthdays
            SET birthdate_enc = ${result.encryptedPayload},
                birth_month = NULL,
                birth_day = NULL,
                birth_year = NULL,
                notes = '',
                gift_ideas = ''
            WHERE id = ${row.id} AND user_id = ${user.id}
          `
        }
      }

      return sendJson(res, 200, { members })
    }

    if (req.method === 'POST') {
      const bodyResult = parseBody<{ members?: unknown[]; id?: string } & Record<string, unknown>>(req)
      if (!bodyResult.ok) {
        return sendJson(res, bodyResult.status, { error: bodyResult.error })
      }

      const body = bodyResult.data
      const rawItems = Array.isArray(body.members) ? body.members : [body]
      if (rawItems.length === 0 || rawItems.length > 100) {
        return sendJson(res, 400, { error: 'Provide between 1 and 100 birthdays' })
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
        const eventLabelToSave = d.eventType === 'special_day' ? d.eventLabel : null
        const encryptedPayload = encryptForUser(
          {
            birthMonth: d.birthMonth,
            birthDay: d.birthDay,
            birthYear: d.birthYear,
            notes: d.notes,
            giftIdeas: d.giftIdeas,
          } satisfies EncryptedSensitivePayload,
          user.id
        )

        const inserted = (await sql`
          INSERT INTO public.birthdays (
            id, user_id, name, event_type, event_label, relationship, birthdate_enc,
            birth_month, birth_day, birth_year,
            tags, notes, gift_ideas
          )
          VALUES (
            ${candidateId}, ${user.id}, ${d.name}, ${d.eventType}, ${eventLabelToSave},
            ${d.relationship}, ${encryptedPayload},
            NULL, NULL, NULL,
            ${d.tags}, '', ''
          )
          ON CONFLICT (id) DO UPDATE SET
            name = EXCLUDED.name,
            event_type = EXCLUDED.event_type,
            event_label = EXCLUDED.event_label,
            relationship = EXCLUDED.relationship,
            birthdate_enc = EXCLUDED.birthdate_enc,
            birth_month = NULL,
            birth_day = NULL,
            birth_year = NULL,
            tags = EXCLUDED.tags,
            notes = '',
            gift_ideas = ''
          WHERE public.birthdays.user_id = ${user.id}
          RETURNING id, name, event_type, event_label, relationship, birthdate_enc,
                    birth_month, birth_day, birth_year,
                    tags, notes, gift_ideas, created_at, updated_at
        `) as DbBirthdayRow[]

        if (inserted.length > 0) {
          savedMembers.push(rowToMember(inserted[0], user.id).member)
        }
      }

      return sendJson(res, 201, { members: savedMembers })
    }

    if (req.method === 'PUT' || req.method === 'PATCH') {
      const bodyResult = parseBody<{ id?: unknown } & Record<string, unknown>>(req)
      if (!bodyResult.ok) {
        return sendJson(res, bodyResult.status, { error: bodyResult.error })
      }

      const body = bodyResult.data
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
      const eventLabelToSave = d.eventType === 'special_day' ? d.eventLabel : null
      const encryptedPayload = encryptForUser(
        {
          birthMonth: d.birthMonth,
          birthDay: d.birthDay,
          birthYear: d.birthYear,
          notes: d.notes,
          giftIdeas: d.giftIdeas,
        } satisfies EncryptedSensitivePayload,
        user.id
      )

      const updated = (await sql`
        UPDATE public.birthdays
        SET
          name = ${d.name},
          event_type = ${d.eventType},
          event_label = ${eventLabelToSave},
          relationship = ${d.relationship},
          birthdate_enc = ${encryptedPayload},
          birth_month = NULL,
          birth_day = NULL,
          birth_year = NULL,
          tags = ${d.tags},
          notes = '',
          gift_ideas = ''
        WHERE id = ${idCheck.data} AND user_id = ${user.id}
        RETURNING id, name, event_type, event_label, relationship, birthdate_enc,
                  birth_month, birth_day, birth_year,
                  tags, notes, gift_ideas, created_at, updated_at
      `) as DbBirthdayRow[]

      if (updated.length === 0) {
        return sendJson(res, 404, { error: 'Birthday not found' })
      }

      return sendJson(res, 200, { member: rowToMember(updated[0], user.id).member })
    }

    if (req.method === 'DELETE') {
      const queryId = Array.isArray(req.query.id) ? req.query.id[0] : req.query.id
      const rawId = queryId ?? (typeof req.body === 'object' && req.body ? (req.body as { id?: unknown }).id : undefined)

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

    res.setHeader('Allow', 'GET, POST, PUT, PATCH, DELETE')
    return sendJson(res, 405, { error: 'Method not allowed' })
  } catch (err) {
    console.error('[api/birthdays] error:', err instanceof Error ? err.name : 'UnknownError')
    return sendJson(res, 500, { error: 'Failed to process birthday request' })
  }
}
