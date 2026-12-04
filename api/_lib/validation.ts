import { z } from 'zod'

const REFERENCE_LEAP_YEAR = 2024

function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0
}

function daysInMonth(year: number, month: number): number {
  if (month < 1 || month > 12) return 0
  if (month === 2) return isLeapYear(year) ? 29 : 28
  if ([4, 6, 9, 11].includes(month)) return 30
  return 31
}

function isValidCalendarDate(month: number, day: number, year: number | null = null): boolean {
  if (!Number.isInteger(month) || !Number.isInteger(day)) return false
  if (month < 1 || month > 12) return false
  const checkYear = year ?? REFERENCE_LEAP_YEAR
  if (!Number.isInteger(checkYear)) return false
  return day >= 1 && day <= daysInMonth(checkYear, month)
}

function isValidTimezone(timeZone: string): boolean {
  try {
    Intl.DateTimeFormat(undefined, { timeZone })
    return true
  } catch {
    return false
  }
}

function sanitizeText(value: string): string {
  let cleaned = ''
  for (const ch of value) {
    const code = ch.charCodeAt(0)
    const isDisallowedControl =
      (code >= 0 && code <= 8) ||
      code === 11 ||
      code === 12 ||
      (code >= 14 && code <= 31) ||
      code === 127
    if (!isDisallowedControl) {
      cleaned += ch
    }
  }
  return cleaned.trim()
}

function normalizeStringList(items: string[], maxItems: number, maxLength: number): string[] {
  const seen = new Set<string>()
  const result: string[] = []
  for (const raw of items) {
    const cleaned = sanitizeText(raw).slice(0, maxLength)
    if (!cleaned) continue
    const key = cleaned.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    result.push(cleaned)
    if (result.length >= maxItems) break
  }
  return result
}

export const birthdayMemberInputSchema = z
  .object({
    name: z
      .string()
      .transform(sanitizeText)
      .pipe(z.string().min(1, 'Name is required').max(100, 'Name must be 100 characters or fewer')),
    eventType: z.enum(['birthday', 'anniversary', 'special_day']).default('birthday'),
    eventLabel: z
      .string()
      .nullable()
      .optional()
      .default(null)
      .transform((val) => {
        if (val === null || val === undefined) return null
        const cleaned = sanitizeText(val).slice(0, 100)
        return cleaned.length > 0 ? cleaned : null
      }),
    birthMonth: z.number().int().min(1, 'Month must be 1–12').max(12, 'Month must be 1–12'),
    birthDay: z.number().int().min(1, 'Day must be 1–31').max(31, 'Day must be 1–31'),
    birthYear: z
      .number()
      .int()
      .min(1850, 'Birth year must be 1850 or later')
      .max(new Date().getUTCFullYear() + 1, 'Birth year cannot be in the future')
      .nullable(),
    relationship: z
      .string()
      .transform(sanitizeText)
      .pipe(
        z
          .string()
          .min(1, 'Relationship is required')
          .max(60, 'Relationship must be 60 characters or fewer')
      ),
    tags: z.array(z.string()).default([]).transform((arr) => normalizeStringList(arr, 10, 30)),
    notes: z
      .string()
      .default('')
      .transform(sanitizeText)
      .pipe(z.string().max(1000, 'Notes must be 1000 characters or fewer')),
    giftIdeas: z
      .array(z.string())
      .default([])
      .transform((arr) => normalizeStringList(arr, 20, 120)),
  })
  .superRefine((data, ctx) => {
    if (!isValidCalendarDate(data.birthMonth, data.birthDay, data.birthYear)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['birthDay'],
        message: 'Invalid calendar date for the selected month and year',
      })
      return
    }
    if (data.birthYear !== null) {
      const now = new Date()
      const birthEpoch = Math.floor(Date.UTC(data.birthYear, data.birthMonth - 1, data.birthDay) / 86_400_000)
      const todayEpoch = Math.floor(
        Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()) / 86_400_000
      )
      if (birthEpoch > todayEpoch + 1) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['birthYear'],
          message: 'Birthdate cannot be in the future',
        })
      }
    }
  })

export const userPreferencesSchema = z.object({
  timezone: z.string().refine(isValidTimezone, 'Invalid IANA timezone'),
  leapDayPolicy: z.enum(['feb28', 'mar1']),
  reminderOffsets: z
    .array(z.number().int().min(0).max(365))
    .transform((arr) => Array.from(new Set(arr)).sort((a, b) => b - a)),
  browserNotificationsEnabled: z.boolean(),
})
