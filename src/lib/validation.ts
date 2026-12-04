import { z } from 'zod'
import type { BirthdayMember, BirthdayMemberInput, UserPreferences } from '../types/birthday'
import {
  getDefaultPreferences,
  getTodayInTimezone,
  isValidCalendarDate,
  isValidTimezone,
  parseIsoDate,
  toUtcEpochDay,
} from './birthday'

export const ALLOWED_REMINDER_OFFSETS = [30, 14, 7, 1, 0] as const

export function sanitizeText(value: string): string {
  // Remove ASCII control characters except newlines/tabs, then trim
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

export function normalizeStringList(items: string[], maxItems: number, maxLength: number): string[] {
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
      const today = getTodayInTimezone('UTC')
      const birthEpoch = toUtcEpochDay(data.birthYear, data.birthMonth, data.birthDay)
      const todayEpoch = toUtcEpochDay(today.year, today.month, today.day)
      if (birthEpoch > todayEpoch + 1) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['birthYear'],
          message: 'Birthdate cannot be in the future',
        })
      }
    }
  })

export const birthdayMemberSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1).max(100),
  eventType: z.enum(['birthday', 'anniversary', 'special_day']).default('birthday'),
  eventLabel: z.string().max(100).nullable().default(null),
  birthMonth: z.number().int().min(1).max(12),
  birthDay: z.number().int().min(1).max(31),
  birthYear: z.number().int().min(1850).max(2100).nullable(),
  relationship: z.string().min(1).max(60),
  tags: z.array(z.string()).default([]),
  notes: z.string().default(''),
  giftIdeas: z.array(z.string()).default([]),
  createdAt: z.string(),
  updatedAt: z.string(),
})

const legacyFamilyMemberSchema = z.object({
  id: z.string().optional(),
  name: z.string(),
  birthdate: z.string(),
  relationship: z.string(),
})

export const userPreferencesSchema = z.object({
  timezone: z.string().refine(isValidTimezone, 'Invalid IANA timezone'),
  leapDayPolicy: z.enum(['feb28', 'mar1']),
  reminderOffsets: z
    .array(z.number().int().min(0).max(365))
    .transform((arr) => Array.from(new Set(arr)).sort((a, b) => b - a)),
  browserNotificationsEnabled: z.boolean(),
})

export function validateMemberInput(
  input: BirthdayMemberInput
): { success: true; data: BirthdayMemberInput } | { success: false; errors: Record<string, string> } {
  const result = birthdayMemberInputSchema.safeParse(input)
  if (result.success) {
    return { success: true, data: result.data }
  }
  const errors: Record<string, string> = {}
  for (const issue of result.error.issues) {
    const key = String(issue.path[0] ?? 'form')
    if (!errors[key]) {
      errors[key] = issue.message
    }
  }
  return { success: false, errors }
}

export function migrateOrValidateMember(raw: unknown): BirthdayMember | null {
  const direct = birthdayMemberSchema.safeParse(raw)
  if (direct.success) {
    if (!isValidCalendarDate(direct.data.birthMonth, direct.data.birthDay, direct.data.birthYear)) {
      return null
    }
    return direct.data
  }

  const legacy = legacyFamilyMemberSchema.safeParse(raw)
  if (legacy.success) {
    const parsedDate = parseIsoDate(legacy.data.birthdate)
    if (!parsedDate) return null
    const validated = validateMemberInput({
      name: legacy.data.name,
      eventType: 'birthday',
      eventLabel: null,
      birthMonth: parsedDate.month,
      birthDay: parsedDate.day,
      birthYear: parsedDate.year,
      relationship: legacy.data.relationship,
      tags: [],
      notes: '',
      giftIdeas: [],
    })
    if (!validated.success) return null
    const nowIso = new Date().toISOString()
    return {
      id: legacy.data.id || crypto.randomUUID(),
      ...validated.data,
      createdAt: nowIso,
      updatedAt: nowIso,
    }
  }

  return null
}

export function parseStoredMembers(rawJson: string): {
  members: BirthdayMember[]
  droppedCount: number
  corrupted: boolean
} {
  try {
    const parsed = JSON.parse(rawJson)
    if (!Array.isArray(parsed)) {
      return { members: [], droppedCount: 0, corrupted: true }
    }
    const members: BirthdayMember[] = []
    let droppedCount = 0
    for (const item of parsed) {
      const member = migrateOrValidateMember(item)
      if (member) {
        members.push(member)
      } else {
        droppedCount += 1
      }
    }
    return { members, droppedCount, corrupted: false }
  } catch {
    return { members: [], droppedCount: 0, corrupted: true }
  }
}

export function parseStoredPreferences(rawJson: string): UserPreferences {
  const defaults = getDefaultPreferences()
  try {
    const parsed = JSON.parse(rawJson)
    const res = userPreferencesSchema.safeParse({ ...defaults, ...parsed })
    return res.success ? res.data : defaults
  } catch {
    return defaults
  }
}
