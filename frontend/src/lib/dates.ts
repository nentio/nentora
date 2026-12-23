import {
  addDays as addDaysToDate,
  differenceInCalendarDays,
  format,
  formatDistanceToNowStrict,
  parseISO,
} from 'date-fns'

export type IsoDate = string

export function toIso(date: Date): IsoDate {
  return format(date, 'yyyy-MM-dd')
}

export function fromIso(date: IsoDate): Date {
  return parseISO(date)
}

export function addDays(date: IsoDate, days: number): IsoDate {
  return toIso(addDaysToDate(fromIso(date), days))
}

export function daysBetween(from: IsoDate, to: IsoDate): number {
  return differenceInCalendarDays(fromIso(to), fromIso(from))
}

export function nextMonday(today: IsoDate): IsoDate {
  const weekday = fromIso(today).getDay()
  return addDays(today, ((8 - weekday) % 7) || 7)
}

export function formatDay(date: IsoDate, today: IsoDate): string {
  const distance = daysBetween(today, date)
  if (distance === 0) return 'Today'
  if (distance === 1) return 'Tomorrow'
  if (distance === -1) return 'Yesterday'
  if (distance > 1 && distance < 7) return format(fromIso(date), 'EEEE')
  return formatShort(date, today)
}

export function formatDue(date: IsoDate, today: IsoDate): string {
  const distance = daysBetween(today, date)
  const day = formatDay(date, today)
  return `Due ${Math.abs(distance) <= 1 ? day.toLowerCase() : day}`
}

export function formatShort(date: IsoDate, today: IsoDate): string {
  const sameYear = date.slice(0, 4) === today.slice(0, 4)
  return format(fromIso(date), sameYear ? 'd MMM' : 'd MMM yyyy')
}

export function formatLong(date: IsoDate): string {
  return format(fromIso(date), 'EEEE d MMMM')
}

export function formatTimestamp(timestamp: string): string {
  return format(parseISO(timestamp), 'd MMM yyyy')
}

export function formatAgo(timestamp: string): string {
  return formatDistanceToNowStrict(parseISO(timestamp), { addSuffix: true })
}
