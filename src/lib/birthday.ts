import type {
  BirthdayCalculation,
  BirthdayMember,
  CalendarDate,
  EventType,
  LeapDayPolicy,
  UserPreferences,
} from '../types/birthday'

const MS_PER_DAY = 86_400_000
const REFERENCE_LEAP_YEAR = 2024

export function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0
}

export function daysInMonth(year: number, month: number): number {
  if (month < 1 || month > 12) return 0
  if (month === 2) return isLeapYear(year) ? 29 : 28
  if ([4, 6, 9, 11].includes(month)) return 30
  return 31
}

export function isValidCalendarDate(
  month: number,
  day: number,
  year: number | null = null
): boolean {
  if (!Number.isInteger(month) || !Number.isInteger(day)) return false
  if (month < 1 || month > 12) return false
  const checkYear = year ?? REFERENCE_LEAP_YEAR
  if (!Number.isInteger(checkYear)) return false
  const maxDay = daysInMonth(checkYear, month)
  return day >= 1 && day <= maxDay
}

export function formatIsoDate(year: number, month: number, day: number): string {
  const y = String(year).padStart(4, '0')
  const m = String(month).padStart(2, '0')
  const d = String(day).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export function parseIsoDate(iso: string): CalendarDate | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim())
  if (!match) return null
  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  if (!isValidCalendarDate(month, day, year)) return null
  return { year, month, day }
}

export function isValidTimezone(timeZone: string): boolean {
  try {
    Intl.DateTimeFormat(undefined, { timeZone })
    return true
  } catch {
    return false
  }
}

export function getDefaultTimezone(): string {
  try {
    const resolved = Intl.DateTimeFormat().resolvedOptions().timeZone
    return resolved && isValidTimezone(resolved) ? resolved : 'UTC'
  } catch {
    return 'UTC'
  }
}

export function getTodayInTimezone(timeZone: string, now: Date = new Date()): CalendarDate {
  const tz = isValidTimezone(timeZone) ? timeZone : 'UTC'
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: tz,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(now)

    const year = Number(parts.find((p) => p.type === 'year')?.value)
    const month = Number(parts.find((p) => p.type === 'month')?.value)
    const day = Number(parts.find((p) => p.type === 'day')?.value)

    if (Number.isInteger(year) && Number.isInteger(month) && Number.isInteger(day)) {
      return { year, month, day }
    }
  } catch {
    // Fallback below
  }
  return {
    year: now.getUTCFullYear(),
    month: now.getUTCMonth() + 1,
    day: now.getUTCDate(),
  }
}

export function toUtcEpochDay(year: number, month: number, day: number): number {
  return Math.floor(Date.UTC(year, month - 1, day) / MS_PER_DAY)
}

export function resolveOccurrenceInYear(
  birthMonth: number,
  birthDay: number,
  targetYear: number,
  leapDayPolicy: LeapDayPolicy
): CalendarDate {
  if (birthMonth === 2 && birthDay === 29 && !isLeapYear(targetYear)) {
    return leapDayPolicy === 'mar1'
      ? { year: targetYear, month: 3, day: 1 }
      : { year: targetYear, month: 2, day: 28 }
  }
  return { year: targetYear, month: birthMonth, day: birthDay }
}

export function formatCalendarDate(
  month: number,
  day: number,
  year: number | null = null,
  locale = 'en-US'
): string {
  const date = new Date(Date.UTC(year ?? REFERENCE_LEAP_YEAR, month - 1, day))
  const options: Intl.DateTimeFormatOptions = {
    timeZone: 'UTC',
    month: 'long',
    day: 'numeric',
    ...(year !== null ? { year: 'numeric' } : {}),
  }
  return new Intl.DateTimeFormat(locale, options).format(date)
}

export function calculateBirthdayInfo(
  member: Pick<BirthdayMember, 'birthMonth' | 'birthDay' | 'birthYear'>,
  prefs: Pick<UserPreferences, 'timezone' | 'leapDayPolicy'>,
  now: Date = new Date()
): BirthdayCalculation {
  const today = getTodayInTimezone(prefs.timezone, now)
  const todayEpoch = toUtcEpochDay(today.year, today.month, today.day)

  const thisYearOcc = resolveOccurrenceInYear(
    member.birthMonth,
    member.birthDay,
    today.year,
    prefs.leapDayPolicy
  )
  const thisYearEpoch = toUtcEpochDay(thisYearOcc.year, thisYearOcc.month, thisYearOcc.day)

  let nextOcc: CalendarDate
  let daysUntil: number
  let daysSinceLast: number
  const isToday = thisYearEpoch === todayEpoch

  if (isToday) {
    nextOcc = thisYearOcc
    daysUntil = 0
    daysSinceLast = 0
  } else if (thisYearEpoch > todayEpoch) {
    nextOcc = thisYearOcc
    daysUntil = thisYearEpoch - todayEpoch
    const prevOcc = resolveOccurrenceInYear(
      member.birthMonth,
      member.birthDay,
      today.year - 1,
      prefs.leapDayPolicy
    )
    daysSinceLast = todayEpoch - toUtcEpochDay(prevOcc.year, prevOcc.month, prevOcc.day)
  } else {
    daysSinceLast = todayEpoch - thisYearEpoch
    nextOcc = resolveOccurrenceInYear(
      member.birthMonth,
      member.birthDay,
      today.year + 1,
      prefs.leapDayPolicy
    )
    daysUntil = toUtcEpochDay(nextOcc.year, nextOcc.month, nextOcc.day) - todayEpoch
  }

  let currentAge: number | null = null
  let turningAge: number | null = null

  if (member.birthYear !== null) {
    turningAge = Math.max(0, nextOcc.year - member.birthYear)
    currentAge = Math.max(
      0,
      thisYearEpoch <= todayEpoch
        ? today.year - member.birthYear
        : today.year - member.birthYear - 1
    )
  }

  return {
    nextOccurrence: {
      ...nextOcc,
      iso: formatIsoDate(nextOcc.year, nextOcc.month, nextOcc.day),
    },
    daysUntil,
    daysSinceLast,
    isToday,
    isRecent: daysSinceLast >= 1 && daysSinceLast <= 7,
    isThisMonth: thisYearOcc.month === today.month,
    currentAge,
    turningAge,
    formattedDate: formatCalendarDate(member.birthMonth, member.birthDay, member.birthYear),
    isLeapDayBirthday: member.birthMonth === 2 && member.birthDay === 29,
  }
}

export function formatOrdinal(n: number): string {
  const abs = Math.abs(Math.trunc(n))
  const mod100 = abs % 100
  if (mod100 >= 11 && mod100 <= 13) return `${n}th`
  switch (abs % 10) {
    case 1:
      return `${n}st`
    case 2:
      return `${n}nd`
    case 3:
      return `${n}rd`
    default:
      return `${n}th`
  }
}

export function formatMilestoneText(
  eventType: EventType,
  turningAge: number | null,
  isToday: boolean
): string | null {
  if (turningAge === null) return null
  if (eventType === 'anniversary') {
    return `${formatOrdinal(turningAge)} Anniversary`
  }
  if (eventType === 'special_day') {
    return `${turningAge} ${turningAge === 1 ? 'yr' : 'yrs'}`
  }
  return isToday ? `Turning ${turningAge} today` : `Turning ${turningAge}`
}

export function getDefaultPreferences(): UserPreferences {
  return {
    timezone: getDefaultTimezone(),
    leapDayPolicy: 'feb28',
    reminderOffsets: [30, 7, 1, 0],
    browserNotificationsEnabled: false,
  }
}
