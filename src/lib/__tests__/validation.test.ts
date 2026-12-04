import { describe, expect, it } from 'vitest'
import {
  parseStoredMembers,
  sanitizeText,
  validateMemberInput,
} from '../validation'

describe('validation & storage migration', () => {
  it('sanitizes control characters and trims whitespace', () => {
    expect(sanitizeText('  Alice\u0000\u0007 Smith  ')).toBe('Alice Smith')
  })

  it('validates member input and rejects invalid calendar dates or empty fields', () => {
    const valid = validateMemberInput({
      name: '  Ada Lovelace ',
      eventType: 'birthday',
      eventLabel: null,
      birthMonth: 12,
      birthDay: 10,
      birthYear: 1855,
      relationship: '  Friend ',
      tags: ['Family', 'family', 'VIP'],
      notes: 'Loves math books',
      giftIdeas: ['Analytical Engine mug', 'analytical engine mug'],
    })
    expect(valid.success).toBe(true)
    if (valid.success) {
      expect(valid.data.name).toBe('Ada Lovelace')
      expect(valid.data.tags).toEqual(['Family', 'VIP'])
      expect(valid.data.giftIdeas).toEqual(['Analytical Engine mug'])
    }

    const invalidDate = validateMemberInput({
      name: 'Bob',
      eventType: 'birthday',
      eventLabel: null,
      birthMonth: 2,
      birthDay: 29,
      birthYear: 2025,
      relationship: 'Brother',
      tags: [],
      notes: '',
      giftIdeas: [],
    })
    expect(invalidDate.success).toBe(false)
    if (!invalidDate.success) {
      expect(invalidDate.errors.birthDay).toBeDefined()
    }
  })

  it('migrates legacy localStorage familyMembers format safely', () => {
    const legacyJson = JSON.stringify([
      { id: '1', name: 'Mom', birthdate: '1970-04-15', relationship: 'Mother' },
      { id: '2', name: 'Bad', birthdate: 'not-a-date', relationship: 'Friend' },
    ])
    const result = parseStoredMembers(legacyJson)
    expect(result.corrupted).toBe(false)
    expect(result.droppedCount).toBe(1)
    expect(result.members).toHaveLength(1)
    expect(result.members[0]).toMatchObject({
      id: '1',
      name: 'Mom',
      birthMonth: 4,
      birthDay: 15,
      birthYear: 1970,
      relationship: 'Mother',
    })
  })

  it('recovers gracefully from corrupted JSON in localStorage', () => {
    const result = parseStoredMembers('{broken-json')
    expect(result.corrupted).toBe(true)
    expect(result.members).toEqual([])
  })
})
