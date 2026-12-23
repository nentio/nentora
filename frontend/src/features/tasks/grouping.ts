import { addDays, toIso, type IsoDate } from '@/lib/dates'
import type { Task } from './api'

const PLANNED_DAYS = 7

interface DayGroup {
  date: IsoDate
  tasks: Task[]
}

export interface DayLoad {
  date: IsoDate
  scheduled: number
  deadlines: number
}

function isOverdue(task: Task, today: IsoDate): boolean {
  return (
    (task.scheduled_date !== null && task.scheduled_date < today) ||
    (task.deadline !== null && task.deadline < today)
  )
}

export function inboxTasks(tasks: Task[]): Task[] {
  return tasks.filter((task) => task.scheduled_date === null)
}

export function overdueTasks(tasks: Task[], today: IsoDate): Task[] {
  return tasks.filter((task) => isOverdue(task, today))
}

export function todaysTasks(tasks: Task[], today: IsoDate): Task[] {
  return tasks.filter(
    (task) => !isOverdue(task, today) && (task.scheduled_date === today || task.deadline === today),
  )
}

export function upcomingDays(tasks: Task[], today: IsoDate): DayGroup[] {
  const groups = new Map<IsoDate, Task[]>()
  for (let offset = 1; offset <= PLANNED_DAYS; offset++) groups.set(addDays(today, offset), [])
  for (const task of tasks) {
    if (task.scheduled_date === null || task.scheduled_date <= today) continue
    const group = groups.get(task.scheduled_date)
    if (group) group.push(task)
    else groups.set(task.scheduled_date, [task])
  }
  return [...groups]
    .map(([date, dayTasks]) => ({ date, tasks: dayTasks }))
    .sort((a, b) => a.date.localeCompare(b.date))
}

export function weekLoads(tasks: Task[], today: IsoDate): DayLoad[] {
  return Array.from({ length: PLANNED_DAYS }, (_, offset) => {
    const date = addDays(today, offset)
    return {
      date,
      scheduled: tasks.filter((task) => task.scheduled_date === date).length,
      deadlines: tasks.filter((task) => task.deadline === date).length,
    }
  })
}

export function completedDays(tasks: Task[]): DayGroup[] {
  const groups = new Map<IsoDate, Task[]>()
  for (const task of tasks) {
    if (!task.completed_at) continue
    const date = toIso(new Date(task.completed_at))
    groups.set(date, [...(groups.get(date) ?? []), task])
  }
  return [...groups].map(([date, dayTasks]) => ({ date, tasks: dayTasks }))
}
