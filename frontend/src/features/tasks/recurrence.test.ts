import { describe, expect, it } from 'vitest'
import { describeRecurrence, recurrenceFrom } from './recurrence'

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

  it('describes rules in plain words', () => {
    expect(describeRecurrence({ frequency: 'daily', interval: 1 })).toBe('Every day')
    expect(describeRecurrence({ frequency: 'weekly', interval: 1, weekdays: [1, 2, 3, 4, 5] })).toBe('Every weekday')
    expect(describeRecurrence({ frequency: 'weekly', interval: 2, weekdays: [3] })).toBe('Every 2 weeks on Wednesday')
    expect(describeRecurrence({ frequency: 'monthly', interval: 1, day: 22 })).toBe('Every month on the 22nd')
    expect(describeRecurrence({ frequency: 'monthly', interval: 1, day: 11 })).toBe('Every month on the 11th')
    expect(describeRecurrence({ frequency: 'yearly', interval: 1, month: 2, day: 29 })).toBe('Every year on 29 February')
  })
})
