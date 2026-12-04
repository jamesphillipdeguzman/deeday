import type { VercelRequest, VercelResponse } from '@vercel/node'
import { getAuthenticatedUser, isAdminEmail } from './_lib/auth.js'
import { decryptForUser } from './_lib/crypto.js'
import { getSql } from './_lib/db.js'
import { sendJson } from './_lib/http.js'

type EventType = 'birthday' | 'anniversary' | 'special_day'

interface EncryptedSensitivePayload {
  birthMonth: number
  birthDay: number
  birthYear: number | null
  notes: string
  giftIdeas: string[]
}

interface DbExportRow {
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
}

export interface ExportRecord {
  name: string
  relationship: string
  eventType: EventType
  eventLabel: string | null
  month: number
  day: number
  year: number | null
  tags: string[]
  giftIdeas: string[]
  notes: string
}

function normalizeEventType(raw: string | null | undefined): EventType {
  if (raw === 'anniversary' || raw === 'special_day') return raw
  return 'birthday'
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

function escapeCsvCell(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return ''
  const str = String(value)
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`
  }
  return str
}

export function buildExportCsv(records: ExportRecord[]): string {
  const headers = [
    'name',
    'relationship',
    'eventType',
    'eventLabel',
    'month',
    'day',
    'year',
    'tags',
    'giftIdeas',
    'notes',
  ]
  const lines = [headers.join(',')]

  for (const r of records) {
    const row = [
      escapeCsvCell(r.name),
      escapeCsvCell(r.relationship),
      escapeCsvCell(r.eventType),
      escapeCsvCell(r.eventLabel ?? ''),
      escapeCsvCell(r.month),
      escapeCsvCell(r.day),
      escapeCsvCell(r.year ?? ''),
      escapeCsvCell(r.tags.join('; ')),
      escapeCsvCell(r.giftIdeas.join('; ')),
      escapeCsvCell(r.notes),
    ]
    lines.push(row.join(','))
  }

  // UTF-8 BOM for clean Excel handling of Unicode characters
  return '\uFEFF' + lines.join('\r\n') + '\r\n'
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  try {
    if (req.method !== 'GET') {
      res.setHeader('Allow', 'GET')
      return sendJson(res, 405, { error: 'Method not allowed' })
    }

    const user = await getAuthenticatedUser(req)
    if (!user) {
      return sendJson(res, 401, { error: 'Unauthorized' })
    }

    if (!isAdminEmail(user.email)) {
      return sendJson(res, 403, { error: 'Forbidden' })
    }

    const rawFormat = Array.isArray(req.query.format) ? req.query.format[0] : req.query.format
    const format = (rawFormat ?? 'csv').toLowerCase()
    if (format !== 'csv' && format !== 'json') {
      return sendJson(res, 400, { error: 'Format must be csv or json' })
    }

    const sql = getSql()
    const rows = (await sql`
      SELECT id, name, event_type, event_label, relationship, birthdate_enc,
             birth_month, birth_day, birth_year, tags, notes, gift_ideas
      FROM public.birthdays
      WHERE user_id = ${user.id}
      ORDER BY created_at ASC
    `) as DbExportRow[]

    const records: ExportRecord[] = rows.map((row) => {
      const eventType = normalizeEventType(row.event_type)
      const eventLabel = row.event_label ? String(row.event_label) : null
      const tags = Array.isArray(row.tags) ? row.tags : []

      if (row.birthdate_enc) {
        const dec = decryptForUser<EncryptedSensitivePayload>(row.birthdate_enc, user.id)
        return {
          name: String(row.name),
          relationship: String(row.relationship),
          eventType,
          eventLabel,
          month: Number(dec.birthMonth),
          day: Number(dec.birthDay),
          year: dec.birthYear === null ? null : Number(dec.birthYear),
          tags,
          giftIdeas: Array.isArray(dec.giftIdeas) ? dec.giftIdeas : [],
          notes: typeof dec.notes === 'string' ? dec.notes : '',
        }
      }

      return {
        name: String(row.name),
        relationship: String(row.relationship),
        eventType,
        eventLabel,
        month: Number(row.birth_month ?? 1),
        day: Number(row.birth_day ?? 1),
        year: row.birth_year === null ? null : Number(row.birth_year),
        tags,
        giftIdeas: parseLegacyGiftIdeas(row.gift_ideas),
        notes: row.notes ?? '',
      }
    })

    const dateStamp = new Date().toISOString().slice(0, 10)
    const filename = `deeday-export-${dateStamp}.${format}`

    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private')
    res.setHeader('Pragma', 'no-cache')
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`)

    if (format === 'json') {
      res.status(200).setHeader('Content-Type', 'application/json; charset=utf-8')
      res.send(JSON.stringify(records, null, 2))
      return
    }

    const csv = buildExportCsv(records)
    res.status(200).setHeader('Content-Type', 'text/csv; charset=utf-8')
    res.send(csv)
  } catch (err) {
    console.error('[api/export] error:', err instanceof Error ? err.name : 'UnknownError')
    return sendJson(res, 500, { error: 'Failed to export records' })
  }
}
