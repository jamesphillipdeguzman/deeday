export type LeapDayPolicy = 'feb28' | 'mar1'

export type EventType = 'birthday' | 'anniversary' | 'special_day'

export type ReminderOffsetDays = 0 | 1 | 7 | 14 | 30

export interface BirthdayMember {
  id: string
  name: string
  eventType: EventType
  eventLabel: string | null
  birthMonth: number
  birthDay: number
  birthYear: number | null
  relationship: string
  tags: string[]
  notes: string
  giftIdeas: string[]
  createdAt: string
  updatedAt: string
}

export interface BirthdayMemberInput {
  name: string
  eventType: EventType
  eventLabel: string | null
  birthMonth: number
  birthDay: number
  birthYear: number | null
  relationship: string
  tags: string[]
  notes: string
  giftIdeas: string[]
}

export interface UserPreferences {
  timezone: string
  leapDayPolicy: LeapDayPolicy
  reminderOffsets: number[]
  browserNotificationsEnabled: boolean
}

export interface CalendarDate {
  year: number
  month: number
  day: number
}

export interface BirthdayCalculation {
  nextOccurrence: CalendarDate & { iso: string }
  daysUntil: number
  daysSinceLast: number
  isToday: boolean
  isRecent: boolean
  isThisMonth: boolean
  currentAge: number | null
  turningAge: number | null
  formattedDate: string
  isLeapDayBirthday: boolean
}

export type SyncStatus = 'local' | 'syncing' | 'synced' | 'offline' | 'error'
