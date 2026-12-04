import { beforeEach, describe, expect, it } from 'vitest'
import type { BirthdayMember } from '../../types/birthday'
import { computeGuestMergeMembers, loadLocalMembers, saveLocalMembers } from '../storage'

const makeMember = (
  overrides: Partial<BirthdayMember> & Pick<BirthdayMember, 'id' | 'name' | 'birthMonth' | 'birthDay'>
): BirthdayMember => ({
  eventType: 'birthday',
  eventLabel: null,
  birthYear: 1995,
  relationship: 'Friend',
  tags: [],
  notes: '',
  giftIdeas: [],
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
  ...overrides,
})

describe('storage & guest-to-cloud merge', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  it('deduplicates guest members against cloud members on name + birthMonth + birthDay', () => {
    const local = [
      makeMember({ id: 'l1', name: '  Alice ', birthMonth: 5, birthDay: 10 }),
      makeMember({ id: 'l2', name: 'Bob', birthMonth: 8, birthDay: 22 }),
    ]
    const cloud = [makeMember({ id: 'c1', name: 'alice', birthMonth: 5, birthDay: 10 })]

    const toInsert = computeGuestMergeMembers(local, cloud)
    expect(toInsert).toHaveLength(1)
    expect(toInsert[0].id).toBe('l2')
  })

  it('migrates legacy familyMembers key into v2 storage on first load', () => {
    localStorage.setItem(
      'familyMembers',
      JSON.stringify([
        { id: 'old-1', name: 'Dad', birthdate: '1965-11-03', relationship: 'Father' },
      ])
    )
    const res = loadLocalMembers()
    expect(res.migratedFromLegacy).toBe(true)
    expect(res.members).toHaveLength(1)
    expect(res.members[0].birthMonth).toBe(11)
    expect(res.members[0].birthDay).toBe(3)
    expect(res.members[0].birthYear).toBe(1965)
    expect(localStorage.getItem('deeday:members:v2')).not.toBeNull()
  })

  it('saves and reloads v2 members cleanly', () => {
    const m = makeMember({ id: 'm1', name: 'Sam', birthMonth: 2, birthDay: 29, birthYear: null })
    expect(saveLocalMembers([m])).toBe(true)
    const res = loadLocalMembers()
    expect(res.migratedFromLegacy).toBe(false)
    expect(res.members).toEqual([m])
  })
})
