import type { BirthdayMember, UserPreferences } from '../types/birthday'
import { getDefaultPreferences } from './birthday'
import { logger } from './logger'
import {
  migrateOrValidateMember,
  parseStoredMembers,
  parseStoredPreferences,
  userPreferencesSchema,
} from './validation'

const MEMBERS_KEY = 'deeday:members:v2'
const LEGACY_MEMBERS_KEY = 'familyMembers'
const PREFS_KEY = 'deeday:preferences:v1'
const REMINDER_LOG_KEY = 'deeday:reminder_logs:v1'

export interface AuthUser {
  id: string
  email: string
  isAdmin?: boolean
}

export interface LocalLoadResult {
  members: BirthdayMember[]
  migratedFromLegacy: boolean
  corrupted: boolean
  droppedCount: number
}

export function loadLocalMembers(): LocalLoadResult {
  try {
    const v2Raw = localStorage.getItem(MEMBERS_KEY)
    if (v2Raw !== null) {
      const parsed = parseStoredMembers(v2Raw)
      return { ...parsed, migratedFromLegacy: false }
    }

    const legacyRaw = localStorage.getItem(LEGACY_MEMBERS_KEY)
    if (legacyRaw !== null) {
      const parsed = parseStoredMembers(legacyRaw)
      if (!parsed.corrupted) {
        saveLocalMembers(parsed.members)
      }
      return { ...parsed, migratedFromLegacy: true }
    }

    return { members: [], migratedFromLegacy: false, corrupted: false, droppedCount: 0 }
  } catch (err) {
    logger.error('local_storage_load_failed', { err })
    return { members: [], migratedFromLegacy: false, corrupted: true, droppedCount: 0 }
  }
}

export function saveLocalMembers(members: BirthdayMember[]): boolean {
  try {
    localStorage.setItem(MEMBERS_KEY, JSON.stringify(members))
    return true
  } catch (err) {
    logger.error('local_storage_save_failed', { err })
    return false
  }
}

export function loadLocalPreferences(): UserPreferences {
  try {
    const raw = localStorage.getItem(PREFS_KEY)
    if (!raw) return getDefaultPreferences()
    return parseStoredPreferences(raw)
  } catch (err) {
    logger.error('local_prefs_load_failed', { err })
    return getDefaultPreferences()
  }
}

export function saveLocalPreferences(prefs: UserPreferences): void {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(prefs))
  } catch (err) {
    logger.error('local_prefs_save_failed', { err })
  }
}

export function loadLocalReminderLogs(): Set<string> {
  try {
    const raw = localStorage.getItem(REMINDER_LOG_KEY)
    if (!raw) return new Set()
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed)) return new Set()
    return new Set(parsed.filter((item): item is string => typeof item === 'string'))
  } catch {
    return new Set()
  }
}

export function saveLocalReminderLogs(keys: Set<string>): void {
  try {
    const trimmed = Array.from(keys).slice(-500)
    localStorage.setItem(REMINDER_LOG_KEY, JSON.stringify(trimmed))
  } catch (err) {
    logger.error('local_reminder_logs_save_failed', { err })
  }
}

export function memberDedupeKey(
  member: Pick<BirthdayMember, 'name' | 'birthMonth' | 'birthDay'>
): string {
  return `${member.name.trim().toLowerCase()}::${member.birthMonth}::${member.birthDay}`
}

export function computeGuestMergeMembers(
  localMembers: BirthdayMember[],
  cloudMembers: BirthdayMember[]
): BirthdayMember[] {
  const existingKeys = new Set(cloudMembers.map(memberDedupeKey))
  return localMembers.filter((local) => !existingKeys.has(memberDedupeKey(local)))
}

async function apiJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
    ...init,
  })

  const data = (await res.json().catch(() => ({}))) as { error?: string } & T
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`)
  }
  return data
}

export async function fetchSessionUser(): Promise<AuthUser | null> {
  try {
    const res = await fetch('/api/auth', { credentials: 'include' })
    if (!res.ok) return null
    const data = (await res.json().catch(() => null)) as { user?: AuthUser } | null
    return data?.user ?? null
  } catch {
    return null
  }
}

export async function signInWithEmail(email: string, password: string): Promise<AuthUser> {
  const data = await apiJson<{ user: AuthUser }>('/api/auth', {
    method: 'POST',
    body: JSON.stringify({ action: 'login', email, password }),
  })
  return data.user
}

export async function registerWithEmail(email: string, password: string): Promise<AuthUser> {
  const data = await apiJson<{ user: AuthUser }>('/api/auth', {
    method: 'POST',
    body: JSON.stringify({ action: 'register', email, password }),
  })
  return data.user
}

export async function signOutSession(): Promise<void> {
  await apiJson('/api/auth', {
    method: 'POST',
    body: JSON.stringify({ action: 'logout' }),
  })
}

export async function fetchCloudMembers(): Promise<BirthdayMember[]> {
  const data = await apiJson<{ members: unknown[] }>('/api/birthdays')
  const members: BirthdayMember[] = []
  for (const item of data.members ?? []) {
    const valid = migrateOrValidateMember(item)
    if (valid) members.push(valid)
  }
  return members
}

export async function upsertCloudMembers(members: BirthdayMember[]): Promise<BirthdayMember[]> {
  if (members.length === 0) return []
  const data = await apiJson<{ members: BirthdayMember[] }>('/api/birthdays', {
    method: 'POST',
    body: JSON.stringify({ members }),
  })
  return data.members ?? members
}

export async function updateCloudMember(member: BirthdayMember): Promise<BirthdayMember> {
  const data = await apiJson<{ member: BirthdayMember }>('/api/birthdays', {
    method: 'PUT',
    body: JSON.stringify(member),
  })
  return data.member
}

export async function deleteCloudMember(memberId: string): Promise<void> {
  await apiJson(`/api/birthdays?id=${encodeURIComponent(memberId)}`, {
    method: 'DELETE',
  })
}

export async function fetchCloudPreferences(): Promise<UserPreferences | null> {
  const data = await apiJson<{ preferences: Partial<UserPreferences> | null }>('/api/preferences')
  if (!data.preferences) return null
  const currentLocal = loadLocalPreferences()
  const parsed = userPreferencesSchema.safeParse({
    ...currentLocal,
    ...data.preferences,
  })
  return parsed.success ? parsed.data : null
}

export async function upsertCloudPreferences(prefs: UserPreferences): Promise<void> {
  await apiJson('/api/preferences', {
    method: 'PUT',
    body: JSON.stringify({
      timezone: prefs.timezone,
      leapDayPolicy: prefs.leapDayPolicy,
      reminderOffsets: prefs.reminderOffsets,
      browserNotificationsEnabled: prefs.browserNotificationsEnabled,
    }),
  })
}

export async function downloadAdminExport(format: 'csv' | 'json'): Promise<void> {
  const res = await fetch(`/api/export?format=${format}`, {
    method: 'GET',
    credentials: 'include',
  })
  if (!res.ok) {
    const data = (await res.json().catch(() => ({}))) as { error?: string }
    throw new Error(data.error || `Export failed (${res.status})`)
  }

  const blob = await res.blob()
  const disposition = res.headers.get('content-disposition') ?? ''
  const match = /filename="([^"]+)"/i.exec(disposition)
  const fallbackName = `deeday-export-${new Date().toISOString().slice(0, 10)}.${format}`
  const filename = match?.[1] ?? fallbackName

  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}
