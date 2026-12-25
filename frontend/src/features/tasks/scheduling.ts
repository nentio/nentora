import type { IsoDate } from '@/lib/dates'
import type { Task } from './api'

const DAY_PREFIX = 'day:'

export function dropIdForDay(date: IsoDate): string {
  return `${DAY_PREFIX}${date}`
}

export function dayFromDropId(id: number | string): IsoDate | null {
  return typeof id === 'string' && id.startsWith(DAY_PREFIX) ? id.slice(DAY_PREFIX.length) : null
}

export function scheduleChanges(task: Task, date: IsoDate | null) {
  return date === null && task.recurrence
    ? { scheduled_date: null, recurrence: null }
    : { scheduled_date: date }
}
