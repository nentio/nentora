import { describe, expect, it } from 'vitest'
import { describeRecurrence, followDate, recurrenceFrom, withCalendarDayOf } from './recurrence'

describe('recurrence', () => {
  it('derives rules from the scheduled date', () => {
    expect(recurrenceFrom('weekly', 1, '2026-12-27')).toEqual({ frequency: 'weekly', interval: 1, weekdays: [7] })
    expect(recurrenceFrom('yearly', 1, '2026-12-23')).toEqual({
      frequency: 'yearly',
      interval: 1,
      month: 12,
      day: 23,
    })
  })

  it('keeps the calendar day of a rule that is edited on a moved occurrence', () => {
    const monthly = recurrenceFrom('monthly', 2, '2027-02-28')
    expect(withCalendarDayOf({ frequency: 'monthly', interval: 1, day: 31 }, monthly)).toEqual({
      frequency: 'monthly',
      interval: 2,
      day: 31,
    })
    const yearly = recurrenceFrom('yearly', 2, '2027-03-02')
    expect(withCalendarDayOf({ frequency: 'yearly', interval: 1, month: 2, day: 29 }, yearly)).toEqual({
      frequency: 'yearly',
      interval: 2,
      month: 2,
      day: 29,
    })
  })

  it('takes the calendar day of the new rule when the frequency changes', () => {
    const monthly = recurrenceFrom('monthly', 1, '2027-02-28')
    expect(withCalendarDayOf({ frequency: 'daily', interval: 1 }, monthly)).toEqual(monthly)
    expect(withCalendarDayOf(null, monthly)).toEqual(monthly)
  })

  it('follows the date of a new task when the rule was derived from it', () => {
    const thursday = '2026-12-24'
    const monday = '2026-12-28'
    for (const frequency of ['daily', 'weekly', 'monthly', 'yearly'] as const) {
      const rule = recurrenceFrom(frequency, 2, thursday)
      expect(followDate(rule, thursday, monday)).toEqual(recurrenceFrom(frequency, 2, monday))
    }
  })

  it('keeps weekdays that were chosen by hand when the date changes', () => {
    const weekdays = recurrenceFrom('weekly', 1, '2026-12-24', [1, 2, 3, 4, 5])
    expect(followDate(weekdays, '2026-12-24', '2026-12-28')).toEqual(weekdays)
  })

  it('describes rules in plain words', () => {
    expect(describeRecurrence({ frequency: 'daily', interval: 1 })).toBe('Every day')
    expect(describeRecurrence({ frequency: 'weekly', interval: 1, weekdays: [1, 2, 3, 4, 5] })).toBe('Every weekday')
    expect(describeRecurrence({ frequency: 'weekly', interval: 2, weekdays: [3] })).toBe('Every 2 weeks on Wednesday')
    expect(describeRecurrence({ frequency: 'monthly', interval: 1, day: 22 })).toBe('Every month on the 22nd')
    expect(describeRecurrence({ frequency: 'monthly', interval: 1, day: 11 })).toBe('Every month on the 11th')
    expect(describeRecurrence({ frequency: 'yearly', interval: 1, month: 2, day: 29 })).toBe('Every year on 29 February')
  })
})
