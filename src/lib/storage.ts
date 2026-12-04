import type { BirthdayMember, UserPreferences } from '../types/birthday'
import { formatIsoDate, getDefaultPreferences } from './birthday'
import { logger } from './logger'
import { supabase } from './supabase'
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
    // Keep most recent 500 keys to prevent unbounded localStorage growth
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

interface CloudMemberRow {
  id: string
  user_id: string
  name: string
  birthdate: string | null
  birth_month: number
  birth_day: number
  birth_year: number | null
  relationship: string
  tags: string[] | null
  notes: string | null
  gift_ideas: string[] | null
  created_at: string
  updated_at: string
}

function rowToMember(row: CloudMemberRow): BirthdayMember | null {
  return migrateOrValidateMember({
    id: row.id,
    name: row.name,
    birthMonth: row.birth_month,
    birthDay: row.birth_day,
    birthYear: row.birth_year,
    relationship: row.relationship,
    tags: row.tags ?? [],
    notes: row.notes ?? '',
    giftIdeas: row.gift_ideas ?? [],
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  })
}

function memberToRow(member: BirthdayMember, userId: string) {
  return {
    id: member.id,
    user_id: userId,
    name: member.name,
    birthdate:
      member.birthYear !== null
        ? formatIsoDate(member.birthYear, member.birthMonth, member.birthDay)
        : null,
    birth_month: member.birthMonth,
    birth_day: member.birthDay,
    birth_year: member.birthYear,
    relationship: member.relationship,
    tags: member.tags,
    notes: member.notes,
    gift_ideas: member.giftIdeas,
    created_at: member.createdAt,
    updated_at: member.updatedAt,
  }
}

export async function fetchCloudMembers(userId: string): Promise<BirthdayMember[]> {
  if (!supabase) throw new Error('Supabase is not configured')
  const { data, error } = await supabase
    .from('family_members')
    .select(
      'id, user_id, name, birthdate, birth_month, birth_day, birth_year, relationship, tags, notes, gift_ideas, created_at, updated_at'
    )
    .eq('user_id', userId)
    .order('created_at', { ascending: true })

  if (error) throw error
  const members: BirthdayMember[] = []
  for (const row of (data ?? []) as CloudMemberRow[]) {
    const valid = rowToMember(row)
    if (valid) members.push(valid)
  }
  return members
}

export async function upsertCloudMembers(
  userId: string,
  members: BirthdayMember[]
): Promise<void> {
  if (!supabase) throw new Error('Supabase is not configured')
  if (members.length === 0) return
  const rows = members.map((m) => memberToRow(m, userId))
  const { error } = await supabase.from('family_members').upsert(rows, { onConflict: 'id' })
  if (error) throw error
}

export async function deleteCloudMember(userId: string, memberId: string): Promise<void> {
  if (!supabase) throw new Error('Supabase is not configured')
  const { error } = await supabase
    .from('family_members')
    .delete()
    .eq('id', memberId)
    .eq('user_id', userId)
  if (error) throw error
}

export async function fetchCloudPreferences(userId: string): Promise<UserPreferences | null> {
  if (!supabase) return null
  const { data, error } = await supabase
    .from('user_preferences')
    .select('timezone, leap_day_policy, reminder_offsets, browser_notifications_enabled')
    .eq('user_id', userId)
    .maybeSingle()

  if (error) throw error
  if (!data) return null

  const parsed = userPreferencesSchema.safeParse({
    timezone: data.timezone,
    leapDayPolicy: data.leap_day_policy,
    reminderOffsets: data.reminder_offsets,
    browserNotificationsEnabled: data.browser_notifications_enabled,
  })
  return parsed.success ? parsed.data : null
}

export async function upsertCloudPreferences(
  userId: string,
  prefs: UserPreferences
): Promise<void> {
  if (!supabase) return
  const { error } = await supabase.from('user_preferences').upsert(
    {
      user_id: userId,
      timezone: prefs.timezone,
      leap_day_policy: prefs.leapDayPolicy,
      reminder_offsets: prefs.reminderOffsets,
      browser_notifications_enabled: prefs.browserNotificationsEnabled,
    },
    { onConflict: 'user_id' }
  )
  if (error) throw error
}

export async function fetchCloudReminderLogs(userId: string): Promise<Set<string>> {
  if (!supabase) return new Set()
  const { data, error } = await supabase
    .from('reminder_logs')
    .select('idempotency_key')
    .eq('user_id', userId)
    .order('sent_at', { ascending: false })
    .limit(500)

  if (error) throw error
  return new Set((data ?? []).map((r: { idempotency_key: string }) => r.idempotency_key))
}

export async function recordCloudReminderLog(
  userId: string,
  memberId: string,
  idempotencyKey: string
): Promise<void> {
  if (!supabase) return
  const { error } = await supabase.from('reminder_logs').upsert(
    {
      user_id: userId,
      member_id: memberId,
      idempotency_key: idempotencyKey,
    },
    { onConflict: 'user_id,idempotency_key', ignoreDuplicates: true }
  )
  if (error) throw error
}
