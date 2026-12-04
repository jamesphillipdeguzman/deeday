import type { BirthdayMember, UserPreferences } from '../types/birthday'
import { calculateBirthdayInfo, formatMilestoneText } from './birthday'

function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/\r?\n/g, '\\n')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
}

function toIcsDateStamp(isoDate: string): string {
  return isoDate.replace(/-/g, '')
}

function buildValarmBlock(offsetDays: number, summary: string): string[] {
  const trigger = offsetDays === 0 ? '-PT0M' : `-P${offsetDays}D`
  return [
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    `DESCRIPTION:${escapeIcsText(summary)}`,
    `TRIGGER:${trigger}`,
    'END:VALARM',
  ]
}

export function generateIcsContent(
  members: BirthdayMember[],
  prefs: Pick<UserPreferences, 'timezone' | 'leapDayPolicy' | 'reminderOffsets'>,
  now: Date = new Date()
): string {
  const dtStamp = now.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z')
  const alarms = (prefs.reminderOffsets.length > 0 ? prefs.reminderOffsets : [7, 1, 0])
    .filter((d) => d >= 0)
    .slice(0, 5)

  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Deeday//Birthday Tracker//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
  ]

  for (const member of members) {
    const info = calculateBirthdayInfo(member, prefs, now)
    const dtStart = toIcsDateStamp(info.nextOccurrence.iso)
    const eventType = member.eventType ?? 'birthday'
    const summary =
      eventType === 'anniversary'
        ? `${member.name}'s Anniversary`
        : eventType === 'special_day'
          ? `${member.name} — ${member.eventLabel || 'Special Day'}`
          : `${member.name}'s Birthday`

    const descParts: string[] = [`Relationship: ${member.relationship}`]
    const milestone = formatMilestoneText(eventType, info.turningAge, info.isToday)
    if (milestone) {
      descParts.push(milestone)
    }
    if (member.giftIdeas.length > 0) {
      descParts.push(`Gift ideas: ${member.giftIdeas.join(', ')}`)
    }
    if (member.notes) {
      descParts.push(`Notes: ${member.notes}`)
    }

    lines.push(
      'BEGIN:VEVENT',
      `UID:deeday-${member.id}@deeday.app`,
      `DTSTAMP:${dtStamp}`,
      `DTSTART;VALUE=DATE:${dtStart}`,
      'RRULE:FREQ=YEARLY',
      `SUMMARY:${escapeIcsText(summary)}`,
      `DESCRIPTION:${escapeIcsText(descParts.join('\n'))}`
    )

    for (const offset of alarms) {
      lines.push(...buildValarmBlock(offset, `${summary} (${offset === 0 ? 'Today' : `in ${offset}d`})`))
    }

    lines.push('END:VEVENT')
  }

  lines.push('END:VCALENDAR')
  return lines.join('\r\n') + '\r\n'
}

export function downloadIcsFile(filename: string, content: string): void {
  const blob = new Blob([content], { type: 'text/calendar;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}
