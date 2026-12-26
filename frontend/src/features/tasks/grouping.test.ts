import { describe, expect, it } from 'vitest'
import type { Task } from './api'
import { completedDays, inboxTasks, overdueTasks, todaysTasks, upcomingDays, weekLoads } from './grouping'

const today = '2026-12-23'

function task(id: number, fields: Partial<Task>): Task {
  return {
    id,
    title: `Task ${id}`,
    description: '',
    priority: 'none',
    scheduled_date: null,
    deadline: null,
    recurrence: null,
    item_id: null,
    completed_at: null,
    created_at: '2026-12-01T09:00:00Z',
    updated_at: '2026-12-01T09:00:00Z',
    subtasks: [],
    ...fields,
  }
}

const tasks = [
  task(1, {}),
  task(2, { scheduled_date: today, deadline: '2026-12-25' }),
  task(3, { scheduled_date: '2026-12-21', deadline: '2026-12-30' }),
  task(4, { scheduled_date: '2026-12-24' }),
  task(5, { deadline: today }),
  task(6, { scheduled_date: today, deadline: '2026-12-22' }),
  task(7, { scheduled_date: '2027-02-01' }),
]

const ids = (list: Task[]) => list.map((entry) => entry.id)

describe('task views', () => {
  it('keeps unscheduled tasks in the inbox even when they have a deadline', () => {
    expect(ids(inboxTasks(tasks))).toEqual([1, 5])
  })

  it('separates overdue work from work for today without overlap', () => {
    expect(ids(overdueTasks(tasks, today))).toEqual([3, 6])
    expect(ids(todaysTasks(tasks, today))).toEqual([2, 5])
  })

  it('lists the next seven days and later days that have tasks', () => {
    const days = upcomingDays(tasks, today)
    expect(days.map((day) => day.date)).toEqual([
      '2026-12-24',
      '2026-12-25',
      '2026-12-26',
      '2026-12-27',
      '2026-12-28',
      '2026-12-29',
      '2026-12-30',
      '2027-02-01',
    ])
    expect(ids(days[0].tasks)).toEqual([4])
  })

  it('counts scheduled tasks and deadlines per day', () => {
    const loads = weekLoads(tasks, today)
    expect(loads[0]).toEqual({ date: today, scheduled: 2, deadlines: 1 })
    expect(loads[2]).toEqual({ date: '2026-12-25', scheduled: 0, deadlines: 1 })
  })

  it('groups completed tasks by local day', () => {
    const completed = [
      task(1, { completed_at: '2026-12-22T23:30:00Z' }),
      task(2, { completed_at: '2026-12-22T22:30:00Z' }),
    ]
    expect(completedDays(completed).map((day) => day.date)).toEqual(['2026-12-23', '2026-12-22'])
  })
})
