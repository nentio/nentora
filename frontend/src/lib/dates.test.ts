import { describe, expect, it } from 'vitest'
import { addDays, formatDay, formatDue, nextMonday } from './dates'

describe('dates', () => {
  it('adds days across daylight saving changes', () => {
    expect(addDays('2026-03-28', 2)).toBe('2026-03-30')
    expect(addDays('2026-10-24', 2)).toBe('2026-10-26')
  })

  it('finds the next monday, never today', () => {
    expect(nextMonday('2026-12-23')).toBe('2026-12-28')
    expect(nextMonday('2026-12-28')).toBe('2027-01-04')
    expect(nextMonday('2026-12-27')).toBe('2026-12-28')
  })

  it('names nearby days and shows the year only when it differs', () => {
    const today = '2026-12-23'
    expect(formatDay('2026-12-23', today)).toBe('Today')
    expect(formatDay('2026-12-24', today)).toBe('Tomorrow')
    expect(formatDay('2026-12-22', today)).toBe('Yesterday')
    expect(formatDay('2026-12-27', today)).toBe('Sunday')
    expect(formatDay('2026-12-30', today)).toBe('30 Dec')
    expect(formatDay('2027-01-02', today)).toBe('2 Jan 2027')
    expect(formatDue('2026-12-22', today)).toBe('Due yesterday')
    expect(formatDue('2026-12-25', today)).toBe('Due Friday')
  })
})
