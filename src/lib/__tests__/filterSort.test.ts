import { describe, expect, it } from 'vitest'
import type { BirthdayMember } from '../../types/birthday'
import { calculateBirthdayInfo } from '../birthday'
import { extractUniqueTags, filterAndSortMembers, type MemberWithCalc } from '../filterSort'

const now = new Date('2026-05-10T12:00:00Z')
const prefs = { timezone: 'UTC', leapDayPolicy: 'feb28' as const }

const makeItem = (
  id: string,
  name: string,
  birthMonth: number,
  birthDay: number,
  birthYear: number | null,
  tags: string[] = []
): MemberWithCalc => {
  const member: BirthdayMember = {
    id,
    name,
    eventType: 'birthday',
    eventLabel: null,
    birthMonth,
    birthDay,
    birthYear,
    relationship: 'Friend',
    tags,
    notes: '',
    giftIdeas: [],
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  }
  return { member, calc: calculateBirthdayInfo(member, prefs, now) }
}

describe('tag extraction, filtering & sorting', () => {
  it('deduplicates tags case-insensitively and sorts alphabetically', () => {
    const items = [
      makeItem('1', 'Alice', 5, 10, 1990, ['Work', 'family']),
      makeItem('2', 'Bob', 5, 12, 1995, ['  Family ', 'VIP', '']),
    ]
    expect(extractUniqueTags(items.map((i) => i.member))).toEqual(['family', 'VIP', 'Work'])
  })

  it('matches tags case-insensitively without mutating source array', () => {
    const items = [
      makeItem('1', 'Zara', 6, 1, 2000, ['Family']),
      makeItem('2', 'Aaron', 5, 15, 1992, ['Work']),
    ]
    const snapshot = [...items]
    const res = filterAndSortMembers(items, {
      searchTerm: '',
      activeTab: 'all',
      selectedTag: 'family',
      sortBy: 'soonest',
    })
    expect(res.map((r) => r.member.name)).toEqual(['Zara'])
    expect(items).toEqual(snapshot)
  })

  it('sorts by soonest with alphabetical tie-breaking', () => {
    const items = [
      makeItem('1', 'zoe', 5, 10, 1995), // 0 days
      makeItem('2', 'Adam', 5, 10, 1990), // 0 days
      makeItem('3', 'Maya', 5, 12, 1988), // 2 days
    ]
    const res = filterAndSortMembers(items, {
      searchTerm: '',
      activeTab: 'all',
      selectedTag: 'all',
      sortBy: 'soonest',
    })
    expect(res.map((r) => r.member.name)).toEqual(['Adam', 'zoe', 'Maya'])
  })

  it('sorts by name case-insensitively with soonest tie-breaking', () => {
    const items = [
      makeItem('1', 'bruno', 6, 1, 1995),
      makeItem('2', 'Alice', 8, 1, 1990),
      makeItem('3', 'alice', 5, 11, 1992),
    ]
    const res = filterAndSortMembers(items, {
      searchTerm: '',
      activeTab: 'all',
      selectedTag: 'all',
      sortBy: 'name',
    })
    expect(res.map((r) => r.member.id)).toEqual(['3', '2', '1'])
  })

  it('sorts by turningAge ascending and pushes null birthYear entries to the bottom', () => {
    const items = [
      makeItem('1', 'Unknown Year', 5, 10, null),
      makeItem('2', 'Older', 5, 15, 1980), // turning 46
      makeItem('3', 'Younger', 5, 20, 2010), // turning 16
      makeItem('4', 'Also Unknown', 5, 11, null),
    ]
    const res = filterAndSortMembers(items, {
      searchTerm: '',
      activeTab: 'all',
      selectedTag: 'all',
      sortBy: 'age',
    })
    expect(res.map((r) => r.member.id)).toEqual(['3', '2', '1', '4'])
  })
})
