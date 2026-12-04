// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { VercelRequest, VercelResponse } from '@vercel/node'
import { signSessionToken } from '../auth.js'
import { encryptForUser } from '../crypto.js'

const mockRows: unknown[] = []

vi.mock('../db.js', () => ({
  getSql: () => async () => mockRows,
}))

import exportHandler from '../../export.js'

function createMockResponse() {
  const headers: Record<string, string> = {}
  let statusCode = 200
  let payload: unknown = null

  const res = {
    status(code: number) {
      statusCode = code
      return res
    },
    setHeader(key: string, value: string) {
      headers[key.toLowerCase()] = value
      return res
    },
    json(body: unknown) {
      payload = body
      return res
    },
    send(body: unknown) {
      payload = body
      return res
    },
  } as unknown as VercelResponse

  return {
    res,
    getStatus: () => statusCode,
    getHeaders: () => headers,
    getPayload: () => payload,
  }
}

describe('GET /api/export (admin-restricted decrypted export)', () => {
  const adminId = '11111111-1111-1111-1111-111111111111'
  const userId = '22222222-2222-2222-2222-222222222222'

  beforeEach(() => {
    process.env.JWT_SECRET = '0123456789abcdef0123456789abcdef'
    process.env.ENCRYPTION_KEY =
      '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef'
    process.env.ADMIN_EMAIL = 'admin@deeday.app'
    mockRows.length = 0
  })

  it('returns 401 Unauthorized when no session cookie is provided', async () => {
    const req = { method: 'GET', headers: {}, query: {} } as unknown as VercelRequest
    const mock = createMockResponse()

    await exportHandler(req, mock.res)
    expect(mock.getStatus()).toBe(401)
  })

  it('returns 403 Forbidden for authenticated non-admin users', async () => {
    const token = await signSessionToken({ id: userId, email: 'member@deeday.app' })
    const req = {
      method: 'GET',
      headers: { cookie: `deeday_session=${encodeURIComponent(token)}` },
      query: { format: 'csv' },
    } as unknown as VercelRequest
    const mock = createMockResponse()

    await exportHandler(req, mock.res)
    expect(mock.getStatus()).toBe(403)
  })

  it('returns 403 Forbidden when ADMIN_EMAIL is unset', async () => {
    delete process.env.ADMIN_EMAIL
    const token = await signSessionToken({ id: adminId, email: 'admin@deeday.app' })
    const req = {
      method: 'GET',
      headers: { cookie: `deeday_session=${encodeURIComponent(token)}` },
      query: { format: 'csv' },
    } as unknown as VercelRequest
    const mock = createMockResponse()

    await exportHandler(req, mock.res)
    expect(mock.getStatus()).toBe(403)
  })

  it('returns decrypted UTF-8 BOM CSV with RFC-4180 escaping for matching ADMIN_EMAIL', async () => {
    const enc = encryptForUser(
      {
        birthMonth: 6,
        birthDay: 14,
        birthYear: 2015,
        notes: 'Line 1\n"Quoted", note',
        giftIdeas: ['Coffee beans', 'Mug'],
      },
      adminId
    )

    mockRows.push({
      id: 'row-1',
      name: 'James & Angel',
      event_type: 'anniversary',
      event_label: null,
      relationship: 'Marriage',
      birthdate_enc: enc,
      birth_month: null,
      birth_day: null,
      birth_year: null,
      tags: ['Family', 'VIP'],
      notes: '',
      gift_ideas: '',
    })

    const token = await signSessionToken({ id: adminId, email: 'ADMIN@deeday.app' })
    const req = {
      method: 'GET',
      headers: { cookie: `deeday_session=${encodeURIComponent(token)}` },
      query: { format: 'csv' },
    } as unknown as VercelRequest
    const mock = createMockResponse()

    await exportHandler(req, mock.res)
    expect(mock.getStatus()).toBe(200)
    expect(mock.getHeaders()['content-disposition']).toMatch(
      /^attachment; filename="deeday-export-\d{4}-\d{2}-\d{2}\.csv"$/
    )
    const body = String(mock.getPayload())
    expect(body.startsWith('\uFEFF')).toBe(true)
    expect(body).toContain('James & Angel,Marriage,anniversary,,6,14,2015,Family; VIP,Coffee beans; Mug,"Line 1\n""Quoted"", note"')
  })

  it('returns decrypted JSON when ?format=json for matching ADMIN_EMAIL', async () => {
    const enc = encryptForUser(
      {
        birthMonth: 11,
        birthDay: 23,
        birthYear: null,
        notes: 'Graduation dinner',
        giftIdeas: [],
      },
      adminId
    )

    mockRows.push({
      id: 'row-2',
      name: 'Clara',
      event_type: 'special_day',
      event_label: 'Graduation',
      relationship: 'Friend',
      birthdate_enc: enc,
      birth_month: null,
      birth_day: null,
      birth_year: null,
      tags: [],
      notes: '',
      gift_ideas: '',
    })

    const token = await signSessionToken({ id: adminId, email: 'admin@deeday.app' })
    const req = {
      method: 'GET',
      headers: { cookie: `deeday_session=${encodeURIComponent(token)}` },
      query: { format: 'json' },
    } as unknown as VercelRequest
    const mock = createMockResponse()

    await exportHandler(req, mock.res)
    expect(mock.getStatus()).toBe(200)
    expect(mock.getHeaders()['content-disposition']).toMatch(
      /^attachment; filename="deeday-export-\d{4}-\d{2}-\d{2}\.json"$/
    )
    const parsed = JSON.parse(String(mock.getPayload())) as unknown[]
    expect(parsed).toEqual([
      {
        name: 'Clara',
        relationship: 'Friend',
        eventType: 'special_day',
        eventLabel: 'Graduation',
        month: 11,
        day: 23,
        year: null,
        tags: [],
        giftIdeas: [],
        notes: 'Graduation dinner',
      },
    ])
  })
})
