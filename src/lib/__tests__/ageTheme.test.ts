import { describe, expect, it } from 'vitest'
import { classifyLifeStage, computeExactAgeFromParts, getAgeTheme, getInitials } from '../ageTheme'

describe('ageTheme life-stage helper', () => {
  const now = new Date('2026-06-15T12:00:00Z')

  it('computes exact age from birthDate and birth_date strings', () => {
    expect(computeExactAgeFromParts(2023, 6, 15, now)).toBe(3)
    expect(computeExactAgeFromParts(2023, 6, 16, now)).toBe(2)

    const t1 = getAgeTheme({ birthDate: '2023-06-15', now })
    expect(t1.stage).toBe('toddler')
    expect(t1.age).toBe(3)

    const t2 = getAgeTheme({ birth_date: '2016-01-10', now })
    expect(t2.stage).toBe('kids')
    expect(t2.age).toBe(10)
  })

  it('classifies all five birthday life stages accurately', () => {
    expect(classifyLifeStage(0, 'birthday')).toBe('toddler')
    expect(classifyLifeStage(4, 'birthday')).toBe('toddler')
    expect(classifyLifeStage(5, 'birthday')).toBe('kids')
    expect(classifyLifeStage(12, 'birthday')).toBe('kids')
    expect(classifyLifeStage(13, 'birthday')).toBe('teen')
    expect(classifyLifeStage(19, 'birthday')).toBe('teen')
    expect(classifyLifeStage(20, 'birthday')).toBe('adult')
    expect(classifyLifeStage(59, 'birthday')).toBe('adult')
    expect(classifyLifeStage(60, 'birthday')).toBe('senior')
  })

  it('uses celebratory default for anniversaries, special days, and missing birth years', () => {
    const anniv = getAgeTheme({
      eventType: 'anniversary',
      birthMonth: 6,
      birthDay: 14,
      birthYear: 2015,
      turningAge: 11,
      now,
    })
    expect(anniv.stage).toBe('celebration')
    expect(anniv.badgeText).toBe('11 yrs • Anniversary')

    const unknownBday = getAgeTheme({
      eventType: 'birthday',
      birthMonth: 6,
      birthDay: 14,
      birthYear: null,
      now,
    })
    expect(unknownBday.stage).toBe('celebration')
    expect(unknownBday.badgeText).toBe('Birthday')
  })

  it('extracts initials cleanly', () => {
    expect(getInitials('Maya Lin')).toBe('ML')
    expect(getInitials('James & Angel')).toBe('JA')
    expect(getInitials('Cher')).toBe('CH')
  })
})
