import type { CSSProperties } from 'react'
import type { BirthdayMember, EventType } from '../types/birthday'
import { parseIsoDate } from './birthday'

export type LifeStageKey = 'toddler' | 'kids' | 'teen' | 'adult' | 'senior' | 'celebration'

export interface AgeThemeResult {
  stage: LifeStageKey
  label: string
  age: number | null
  badgeText: string
  style: CSSProperties
  cardClass: string
  avatarClass: string
  badgeClass: string
}

export interface AgeThemeInput {
  member?: Pick<BirthdayMember, 'eventType' | 'eventLabel' | 'birthMonth' | 'birthDay' | 'birthYear'>
  eventType?: EventType
  eventLabel?: string | null
  birthDate?: string | null
  birth_date?: string | null
  birthMonth?: number
  birthDay?: number
  birthYear?: number | null
  turningAge?: number | null
  isToday?: boolean
  now?: Date
}

interface StagePalette {
  label: string
  accent: string
  secondary: string
  accentSoft: string
  border: string
  glow: string
  animClass: string
}

const STAGE_PALETTES: Record<LifeStageKey, StagePalette> = {
  toddler: {
    label: 'Toddler',
    accent: '#38bdf8',
    secondary: '#fbbf24',
    accentSoft: 'rgba(56, 189, 248, 0.14)',
    border: 'rgba(56, 189, 248, 0.45)',
    glow: '0 8px 24px -6px rgba(56, 189, 248, 0.25)',
    animClass: 'stage-anim-float',
  },
  kids: {
    label: 'Kids',
    accent: '#10b981',
    secondary: '#fb923c',
    accentSoft: 'rgba(16, 185, 129, 0.14)',
    border: 'rgba(16, 185, 129, 0.45)',
    glow: '0 8px 24px -6px rgba(16, 185, 129, 0.25)',
    animClass: 'stage-anim-pulse',
  },
  teen: {
    label: 'Teen',
    accent: '#6366f1',
    secondary: '#06b6d4',
    accentSoft: 'rgba(99, 102, 241, 0.15)',
    border: 'rgba(99, 102, 241, 0.45)',
    glow: '0 8px 26px -6px rgba(99, 102, 241, 0.28)',
    animClass: 'stage-anim-shimmer',
  },
  adult: {
    label: 'Adult',
    accent: '#0284c7',
    secondary: '#0d9488',
    accentSoft: 'rgba(2, 132, 199, 0.13)',
    border: 'rgba(2, 132, 199, 0.4)',
    glow: '0 8px 22px -6px rgba(2, 132, 199, 0.22)',
    animClass: 'stage-anim-adult',
  },
  senior: {
    label: 'Senior',
    accent: '#d97706',
    secondary: '#e11d48',
    accentSoft: 'rgba(217, 119, 6, 0.15)',
    border: 'rgba(217, 119, 6, 0.48)',
    glow: '0 8px 26px -6px rgba(217, 119, 6, 0.26)',
    animClass: 'stage-anim-glow',
  },
  celebration: {
    label: 'Milestone',
    accent: '#e11d48',
    secondary: '#f59e0b',
    accentSoft: 'rgba(225, 29, 72, 0.12)',
    border: 'rgba(225, 29, 72, 0.38)',
    glow: '0 8px 22px -6px rgba(225, 29, 72, 0.2)',
    animClass: 'stage-anim-adult',
  },
}

export function computeExactAgeFromParts(
  birthYear: number,
  birthMonth: number,
  birthDay: number,
  now: Date = new Date()
): number {
  const curYear = now.getUTCFullYear()
  const curMonth = now.getUTCMonth() + 1
  const curDay = now.getUTCDate()

  let age = curYear - birthYear
  if (curMonth < birthMonth || (curMonth === birthMonth && curDay < birthDay)) {
    age -= 1
  }
  return Math.max(0, age)
}

export function classifyLifeStage(age: number | null, eventType: EventType): LifeStageKey {
  if (eventType !== 'birthday' || age === null) {
    return 'celebration'
  }
  if (age <= 4) return 'toddler'
  if (age <= 12) return 'kids'
  if (age <= 19) return 'teen'
  if (age <= 59) return 'adult'
  return 'senior'
}

export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return '?'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase()
}

export function getAgeTheme(input: AgeThemeInput): AgeThemeResult {
  const eventType: EventType = input.eventType ?? input.member?.eventType ?? 'birthday'
  const eventLabel = input.eventLabel ?? input.member?.eventLabel ?? null

  let resolvedAge: number | null = null
  const rawDateStr = input.birthDate ?? input.birth_date ?? null

  if (rawDateStr) {
    const parsed = parseIsoDate(rawDateStr)
    if (parsed) {
      resolvedAge = computeExactAgeFromParts(parsed.year, parsed.month, parsed.day, input.now)
    }
  } else {
    const year = input.birthYear !== undefined ? input.birthYear : input.member?.birthYear ?? null
    const month = input.birthMonth ?? input.member?.birthMonth
    const day = input.birthDay ?? input.member?.birthDay
    if (year !== null && month !== undefined && day !== undefined) {
      resolvedAge = computeExactAgeFromParts(year, month, day, input.now)
    }
  }

  const displayAge = input.turningAge !== undefined ? input.turningAge : resolvedAge
  const stage = classifyLifeStage(resolvedAge, eventType)
  const palette = STAGE_PALETTES[stage]

  let badgeText: string
  if (eventType === 'anniversary') {
    badgeText = displayAge !== null ? `${displayAge} yrs • Anniversary` : 'Anniversary'
  } else if (eventType === 'special_day') {
    const title = eventLabel || 'Special Day'
    badgeText = displayAge !== null ? `${displayAge} yrs • ${title}` : title
  } else if (displayAge !== null) {
    badgeText =
      input.turningAge !== undefined
        ? `Turning ${displayAge} • ${palette.label}`
        : `${displayAge} yrs • ${palette.label}`
  } else {
    badgeText = 'Birthday'
  }

  const style = {
    '--stage-accent': palette.accent,
    '--stage-secondary': palette.secondary,
    '--stage-accent-soft': palette.accentSoft,
    '--stage-border': palette.border,
    '--stage-glow': palette.glow,
  } as CSSProperties

  return {
    stage,
    label: palette.label,
    age: resolvedAge,
    badgeText,
    style,
    cardClass: `stage-card ${palette.animClass}`,
    avatarClass: `stage-avatar-ring ${palette.animClass}`,
    badgeClass: `stage-badge ${palette.animClass}`,
  }
}
