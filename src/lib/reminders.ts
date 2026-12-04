import type { BirthdayCalculation, BirthdayMember, UserPreferences } from '../types/birthday'
import { calculateBirthdayInfo } from './birthday'
import { logger } from './logger'

export interface DueReminder {
  member: BirthdayMember
  calc: BirthdayCalculation
  offsetDays: number
  idempotencyKey: string
}

export function buildReminderIdempotencyKey(
  memberId: string,
  occurrenceIso: string,
  offsetDays: number
): string {
  return `${memberId}:${occurrenceIso}:${offsetDays}`
}

export function evaluateDueReminders(
  members: BirthdayMember[],
  prefs: Pick<UserPreferences, 'timezone' | 'leapDayPolicy' | 'reminderOffsets'>,
  firedKeys: Set<string>,
  now: Date = new Date()
): { dueReminders: DueReminder[]; unfiredReminders: DueReminder[] } {
  const offsetSet = new Set(prefs.reminderOffsets)
  const dueReminders: DueReminder[] = []
  const unfiredReminders: DueReminder[] = []

  for (const member of members) {
    const calc = calculateBirthdayInfo(member, prefs, now)
    if (!offsetSet.has(calc.daysUntil)) continue

    const idempotencyKey = buildReminderIdempotencyKey(
      member.id,
      calc.nextOccurrence.iso,
      calc.daysUntil
    )
    const reminder: DueReminder = {
      member,
      calc,
      offsetDays: calc.daysUntil,
      idempotencyKey,
    }
    dueReminders.push(reminder)
    if (!firedKeys.has(idempotencyKey)) {
      unfiredReminders.push(reminder)
    }
  }

  dueReminders.sort((a, b) => a.offsetDays - b.offsetDays)
  return { dueReminders, unfiredReminders }
}

export function getBrowserNotificationStatus(): NotificationPermission | 'unsupported' {
  if (typeof window === 'undefined' || typeof Notification === 'undefined') {
    return 'unsupported'
  }
  return Notification.permission
}

export async function requestBrowserNotificationPermission(): Promise<
  NotificationPermission | 'unsupported'
> {
  if (typeof window === 'undefined' || typeof Notification === 'undefined') {
    return 'unsupported'
  }
  try {
    return await Notification.requestPermission()
  } catch (err) {
    logger.warn('notification_permission_failed', { err })
    return Notification.permission
  }
}

export function dispatchBrowserNotifications(unfired: DueReminder[]): string[] {
  if (getBrowserNotificationStatus() !== 'granted') return []

  const newlyFired: string[] = []
  for (const item of unfired) {
    try {
      const title =
        item.offsetDays === 0
          ? `Happy Birthday, ${item.member.name}!`
          : `${item.member.name}'s birthday is in ${item.offsetDays} day${item.offsetDays === 1 ? '' : 's'}`
      const bodyParts = [item.member.relationship, item.calc.formattedDate]
      if (item.calc.turningAge !== null) {
        bodyParts.push(`Turning ${item.calc.turningAge}`)
      }
      new Notification(title, {
        body: bodyParts.join(' • '),
        tag: item.idempotencyKey,
      })
      newlyFired.push(item.idempotencyKey)
    } catch (err) {
      logger.warn('browser_notification_dispatch_failed', { err })
    }
  }
  return newlyFired
}
