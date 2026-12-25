import { format } from 'date-fns'
import { fromIso, type IsoDate } from '@/lib/dates'
import type { Recurrence } from './api'

export type Frequency = Recurrence['frequency']

export const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

const WEEKDAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
const UNITS: Record<Frequency, string> = { daily: 'day', weekly: 'week', monthly: 'month', yearly: 'year' }

export function isoWeekday(date: IsoDate): number {
  return fromIso(date).getDay() || 7
}

export function recurrenceFrom(
  frequency: Frequency,
  interval: number,
  date: IsoDate,
  weekdays = [isoWeekday(date)],
): Recurrence {
  const day = fromIso(date).getDate()
  switch (frequency) {
    case 'daily':
      return { frequency, interval }
    case 'weekly':
      return { frequency, interval, weekdays }
    case 'monthly':
      return { frequency, interval, day }
    case 'yearly':
      return { frequency, interval, month: fromIso(date).getMonth() + 1, day }
  }
}

export function followDate(rule: Recurrence, from: IsoDate, to: IsoDate): Recurrence {
  const derived = recurrenceFrom(rule.frequency, rule.interval, from)
  return describeRecurrence(rule) === describeRecurrence(derived)
    ? recurrenceFrom(rule.frequency, rule.interval, to)
    : rule
}

export function withCalendarDayOf(current: Recurrence | null, rule: Recurrence): Recurrence {
  if (current?.frequency === 'monthly' && rule.frequency === 'monthly') return { ...rule, day: current.day }
  if (current?.frequency === 'yearly' && rule.frequency === 'yearly') {
    return { ...rule, month: current.month, day: current.day }
  }
  return rule
}

function ordinal(day: number): string {
  const suffixes: Record<string, string> = { one: 'st', two: 'nd', few: 'rd', other: 'th' }
  return `${day}${suffixes[new Intl.PluralRules('en', { type: 'ordinal' }).select(day)]}`
}

function describeWeekdays(weekdays: number[]): string {
  if (weekdays.length === 7) return 'every day'
  if (weekdays.join() === '1,2,3,4,5') return 'weekdays'
  const names = weekdays.length === 1 ? WEEKDAY_NAMES : WEEKDAYS
  return weekdays.map((day) => names[day - 1]).join(', ')
}

export function describeRecurrence(rule: Recurrence): string {
  const unit = UNITS[rule.frequency]
  const rhythm = rule.interval === 1 ? `Every ${unit}` : `Every ${rule.interval} ${unit}s`
  switch (rule.frequency) {
    case 'daily':
      return rhythm
    case 'weekly': {
      const days = describeWeekdays(rule.weekdays)
      return rule.interval === 1 && days === 'weekdays' ? 'Every weekday' : `${rhythm} on ${days}`
    }
    case 'monthly':
      return `${rhythm} on the ${ordinal(rule.day)}`
    case 'yearly':
      return `${rhythm} on ${format(new Date(2000, rule.month - 1, rule.day), 'd MMMM')}`
  }
}
