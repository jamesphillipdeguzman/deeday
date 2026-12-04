import { describe, expect, it } from 'vitest'
import {
  calculateBirthdayInfo,
  formatCalendarDate,
  formatMilestoneText,
  formatOrdinal,
  getTodayInTimezone,
  isLeapYear,
  isValidCalendarDate,
  resolveOccurrenceInYear,
} from '../birthday'

describe('birthday date & timezone engine', () => {
  it('identifies leap years accurately including century rules', () => {
    expect(isLeapYear(2024)).toBe(true)
    expect(isLeapYear(2000)).toBe(true)
    expect(isLeapYear(1900)).toBe(false)
    expect(isLeapYear(2025)).toBe(false)
    expect(isLeapYear(2026)).toBe(false)
  })

  it('validates calendar dates with and without birth year', () => {
    expect(isValidCalendarDate(2, 29, 2024)).toBe(true)
    expect(isValidCalendarDate(2, 29, 2025)).toBe(false)
    expect(isValidCalendarDate(2, 29, null)).toBe(true)
    expect(isValidCalendarDate(4, 31, 2024)).toBe(false)
    expect(isValidCalendarDate(13, 1, 2024)).toBe(false)
  })

  it('resolves today consistently across timezones without UTC day shift', () => {
    // 2026-03-01 02:00 UTC is Feb 28 in Los Angeles (UTC-8) and Mar 1 in Manila (UTC+8)
    const instant = new Date('2026-03-01T02:00:00Z')
    expect(getTodayInTimezone('America/Los_Angeles', instant)).toEqual({
      year: 2026,
      month: 2,
      day: 28,
    })
    expect(getTodayInTimezone('Asia/Manila', instant)).toEqual({
      year: 2026,
      month: 3,
      day: 1,
    })
  })

  it('handles Feb 29 leap-day birthdays with configurable feb28 or mar1 policy', () => {
    expect(resolveOccurrenceInYear(2, 29, 2026, 'feb28')).toEqual({
      year: 2026,
      month: 2,
      day: 28,
    })
    expect(resolveOccurrenceInYear(2, 29, 2026, 'mar1')).toEqual({
      year: 2026,
      month: 3,
      day: 1,
    })
    expect(resolveOccurrenceInYear(2, 29, 2028, 'feb28')).toEqual({
      year: 2028,
      month: 2,
      day: 29,
    })
  })

  it('calculates today, upcoming, recent, and ages accurately', () => {
    const now = new Date('2026-05-10T15:30:00Z')
    const prefs = { timezone: 'UTC', leapDayPolicy: 'feb28' as const }

    const todayInfo = calculateBirthdayInfo(
      { birthMonth: 5, birthDay: 10, birthYear: 1996 },
      prefs,
      now
    )
    expect(todayInfo.isToday).toBe(true)
    expect(todayInfo.daysUntil).toBe(0)
    expect(todayInfo.currentAge).toBe(30)
    expect(todayInfo.turningAge).toBe(30)

    const tomorrowInfo = calculateBirthdayInfo(
      { birthMonth: 5, birthDay: 11, birthYear: 1996 },
      prefs,
      now
    )
    expect(tomorrowInfo.isToday).toBe(false)
    expect(tomorrowInfo.daysUntil).toBe(1)
    expect(tomorrowInfo.currentAge).toBe(29)
    expect(tomorrowInfo.turningAge).toBe(30)

    const recentInfo = calculateBirthdayInfo(
      { birthMonth: 5, birthDay: 7, birthYear: 2000 },
      prefs,
      now
    )
    expect(recentInfo.isRecent).toBe(true)
    expect(recentInfo.daysSinceLast).toBe(3)
    expect(recentInfo.currentAge).toBe(26)
    expect(recentInfo.turningAge).toBe(27)
  })

  it('supports optional birth year by omitting age', () => {
    const now = new Date('2026-05-10T12:00:00Z')
    const info = calculateBirthdayInfo(
      { birthMonth: 12, birthDay: 25, birthYear: null },
      { timezone: 'UTC', leapDayPolicy: 'feb28' },
      now
    )
    expect(info.currentAge).toBeNull()
    expect(info.turningAge).toBeNull()
    expect(info.formattedDate).toBe('December 25')
    expect(formatCalendarDate(2, 29, null)).toBe('February 29')
  })

  it('formats ordinals and event milestone labels accurately', () => {
    expect(formatOrdinal(1)).toBe('1st')
    expect(formatOrdinal(2)).toBe('2nd')
    expect(formatOrdinal(3)).toBe('3rd')
    expect(formatOrdinal(11)).toBe('11th')
    expect(formatOrdinal(12)).toBe('12th')
    expect(formatOrdinal(21)).toBe('21st')

    expect(formatMilestoneText('birthday', 30, false)).toBe('Turning 30')
    expect(formatMilestoneText('birthday', 30, true)).toBe('Turning 30 today')
    expect(formatMilestoneText('anniversary', 12, false)).toBe('12th Anniversary')
    expect(formatMilestoneText('special_day', 5, false)).toBe('5 yrs')
    expect(formatMilestoneText('anniversary', null, false)).toBeNull()
  })
})
