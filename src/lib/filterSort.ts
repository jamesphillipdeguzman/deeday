import type { BirthdayCalculation, BirthdayMember, EventType } from '../types/birthday'

export type FilterTab = 'all' | 'today' | 'month' | 'upcoming' | 'recent'
export type EventTypeFilter = 'all' | EventType
export type SortOption = 'soonest' | 'name' | 'age'

export interface MemberWithCalc {
  member: BirthdayMember
  calc: BirthdayCalculation
}

export interface FilterSortOptions {
  searchTerm: string
  activeTab: FilterTab
  eventTypeFilter?: EventTypeFilter
  selectedTag: string
  sortBy: SortOption
}

export function extractUniqueTags(members: BirthdayMember[]): string[] {
  const seen = new Map<string, string>()
  for (const m of members) {
    for (const raw of m.tags) {
      const trimmed = raw.trim()
      if (!trimmed) continue
      const key = trimmed.toLowerCase()
      if (!seen.has(key)) {
        seen.set(key, trimmed)
      }
    }
  }
  return Array.from(seen.values()).sort((a, b) =>
    a.localeCompare(b, undefined, { sensitivity: 'base' })
  )
}

export function filterAndSortMembers(
  items: readonly MemberWithCalc[],
  options: FilterSortOptions
): MemberWithCalc[] {
  const q = options.searchTerm.trim().toLowerCase()
  const tagLower = options.selectedTag.trim().toLowerCase()

  const filtered = items.filter(({ member, calc }) => {
    if (options.activeTab === 'today' && !calc.isToday) return false
    if (options.activeTab === 'month' && !calc.isThisMonth) return false
    if (options.activeTab === 'upcoming' && calc.daysUntil > 30) return false
    if (options.activeTab === 'recent' && !calc.isRecent) return false

    if (
      options.eventTypeFilter &&
      options.eventTypeFilter !== 'all' &&
      (member.eventType ?? 'birthday') !== options.eventTypeFilter
    ) {
      return false
    }

    if (
      options.selectedTag !== 'all' &&
      !member.tags.some((t) => t.trim().toLowerCase() === tagLower)
    ) {
      return false
    }

    if (!q) return true
    return (
      member.name.toLowerCase().includes(q) ||
      member.relationship.toLowerCase().includes(q) ||
      (member.eventLabel?.toLowerCase().includes(q) ?? false) ||
      member.notes.toLowerCase().includes(q) ||
      member.tags.some((t) => t.toLowerCase().includes(q)) ||
      member.giftIdeas.some((g) => g.toLowerCase().includes(q))
    )
  })

  return [...filtered].sort((a, b) => {
    if (options.sortBy === 'name') {
      const nameDiff = a.member.name
        .trim()
        .localeCompare(b.member.name.trim(), undefined, {
          sensitivity: 'base',
        })
      return nameDiff !== 0 ? nameDiff : a.calc.daysUntil - b.calc.daysUntil
    }

    if (options.sortBy === 'age') {
      const ageA = a.calc.turningAge
      const ageB = b.calc.turningAge
      if (ageA === null && ageB === null) {
        const dayDiff = a.calc.daysUntil - b.calc.daysUntil
        return dayDiff !== 0
          ? dayDiff
          : a.member.name.trim().localeCompare(b.member.name.trim(), undefined, {
              sensitivity: 'base',
            })
      }
      if (ageA === null) return 1
      if (ageB === null) return -1
      if (ageA !== ageB) return ageA - ageB
      const dayDiff = a.calc.daysUntil - b.calc.daysUntil
      return dayDiff !== 0
        ? dayDiff
        : a.member.name.trim().localeCompare(b.member.name.trim(), undefined, {
            sensitivity: 'base',
          })
    }

    const dayDiff = a.calc.daysUntil - b.calc.daysUntil
    return dayDiff !== 0
      ? dayDiff
      : a.member.name.trim().localeCompare(b.member.name.trim(), undefined, {
          sensitivity: 'base',
        })
  })
}
