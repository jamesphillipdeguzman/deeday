import { beforeAll, describe, expect, it } from 'vitest'
import type { VercelRequest } from '@vercel/node'
import { decryptForUser, encryptForUser } from '../crypto.js'
import { MAX_JSON_BODY_BYTES, parseBody, verifyCsrfOrigin } from '../http.js'

describe('security hardening: AES-256-GCM, IDOR AAD, CSRF & payload limits', () => {
  beforeAll(() => {
    process.env.ENCRYPTION_KEY =
      '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef'
  })

  it('encrypts and decrypts birthday payload round-trip with unique IVs', () => {
    const userId = '11111111-1111-1111-1111-111111111111'
    const payload = {
      birthMonth: 2,
      birthDay: 29,
      birthYear: 1996,
      notes: 'Surprise party',
      giftIdeas: ['Mechanical keyboard'],
    }

    const enc1 = encryptForUser(payload, userId)
    const enc2 = encryptForUser(payload, userId)

    expect(enc1).toMatch(/^v1:/)
    expect(enc1).not.toBe(enc2) // Fresh 12-byte IV per call
    expect(enc1).not.toContain('Surprise party')

    const dec = decryptForUser<typeof payload>(enc1, userId)
    expect(dec).toEqual(payload)
  })

  it('rejects decryption when AAD user_id does not match (prevents cross-user IDOR swap)', () => {
    const ownerId = '11111111-1111-1111-1111-111111111111'
    const attackerId = '22222222-2222-2222-2222-222222222222'
    const enc = encryptForUser({ birthMonth: 7, birthDay: 4, birthYear: 1990 }, ownerId)

    expect(() => decryptForUser(enc, attackerId)).toThrow()
  })

  it('rejects tampered ciphertext or auth tag', () => {
    const userId = '11111111-1111-1111-1111-111111111111'
    const enc = encryptForUser({ birthMonth: 12, birthDay: 25, birthYear: null }, userId)
    const parts = enc.split(':')
    parts[3] = Buffer.from('tampered-ciphertext').toString('base64')
    expect(() => decryptForUser(parts.join(':'), userId)).toThrow()
  })

  it('enforces CSRF Origin/Referer matching on state-changing methods', () => {
    const makeReq = (method: string, headers: Record<string, string>) =>
      ({ method, headers }) as unknown as VercelRequest

    expect(verifyCsrfOrigin(makeReq('GET', { host: 'deeday.vercel.app' }))).toBe(true)
    expect(
      verifyCsrfOrigin(
        makeReq('POST', { host: 'deeday.vercel.app', origin: 'https://deeday.vercel.app' })
      )
    ).toBe(true)
    expect(
      verifyCsrfOrigin(
        makeReq('POST', { host: 'deeday.vercel.app', origin: 'https://evil.example.com' })
      )
    ).toBe(false)
    expect(
      verifyCsrfOrigin(makeReq('DELETE', { host: 'deeday.vercel.app' }))
    ).toBe(false)
  })

  it('caps incoming JSON bodies at 16 KB', () => {
    const oversized = JSON.stringify({ data: 'x'.repeat(MAX_JSON_BODY_BYTES + 100) })
    const req = {
      headers: {},
      body: oversized,
    } as unknown as VercelRequest

    const res = parseBody(req)
    expect(res.ok).toBe(false)
    if (!res.ok) {
      expect(res.status).toBe(413)
    }
  })
})
