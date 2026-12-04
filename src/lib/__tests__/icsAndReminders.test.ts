import { describe, expect, it } from 'vitest'
import type { BirthdayMember } from '../../types/birthday'
import { generateIcsContent } from '../ics'
import { buildReminderIdempotencyKey, evaluateDueReminders } from '../reminders'

const sampleMember: BirthdayMember = {
  id: 'm-1',
  name: 'Elena, Vance; Jr.',
  eventType: 'birthday',
  eventLabel: null,
  birthMonth: 6,
  birthDay: 15,
  birthYear: 1990,
  relationship: 'Sister',
  tags: ['Family'],
  notes: 'Likes tea\nand ceramics',
  giftIdeas: ['Matcha set'],
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
}

describe('ics export & reminder evaluation', () => {
  it('generates RFC 5545 compliant ICS with VALARM triggers and escaped text', () => {
    const ics = generateIcsContent(
      [sampleMember],
      { timezone: 'UTC', leapDayPolicy: 'feb28', reminderOffsets: [7, 1, 0] },
      new Date('2026-06-01T00:00:00Z')
    )
    expect(ics).toContain('BEGIN:VCALENDAR')
    expect(ics).toContain('DTSTART;VALUE=DATE:20260615')
    expect(ics).toContain('RRULE:FREQ=YEARLY')
    expect(ics).toContain('SUMMARY:Elena\\, Vance\\; Jr.\'s Birthday')
    expect(ics).toContain('TRIGGER:-P7D')
    expect(ics).toContain('TRIGGER:-P1D')
    expect(ics).toContain('TRIGGER:-PT0M')
    expect(ics).toContain('END:VCALENDAR')
  })

  it('evaluates due reminders and respects idempotency keys', () => {
    const now = new Date('2026-06-08T10:00:00Z') // 7 days before June 15
    const key = buildReminderIdempotencyKey('m-1', '2026-06-15', 7)

    const first = evaluateDueReminders(
      [sampleMember],
      { timezone: 'UTC', leapDayPolicy: 'feb28', reminderOffsets: [30, 7, 1, 0] },
      new Set(),
      now
    )
    expect(first.dueReminders).toHaveLength(1)
    expect(first.unfiredReminders).toHaveLength(1)
    expect(first.dueReminders[0].idempotencyKey).toBe(key)

    const second = evaluateDueReminders(
      [sampleMember],
      { timezone: 'UTC', leapDayPolicy: 'feb28', reminderOffsets: [30, 7, 1, 0] },
      new Set([key]),
      now
    )
    expect(second.dueReminders).toHaveLength(1)
    expect(second.unfiredReminders).toHaveLength(0)
  })
})
