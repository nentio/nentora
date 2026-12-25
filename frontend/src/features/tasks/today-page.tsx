import { useQuery, useSuspenseQuery } from '@tanstack/react-query'
import { EmptyState, Page, PageHeader } from '@/components/page'
import { Button } from '@/components/ui/button'
import { formatLong } from '@/lib/dates'
import { useToday } from '@/lib/use-today'
import { completedTodayQuery, openTasksQuery, useUpdateTask } from './api'
import { overdueTasks, todaysTasks } from './grouping'
import { SectionTitle } from '@/components/section-title'
import { useSelectedTask } from './selection'
import { TaskBoard } from './task-board'
import { TaskRow } from './task-row'

export function TodayPage() {
  const today = useToday()
  const { data } = useSuspenseQuery(openTasksQuery)
  const { data: completed = [] } = useQuery(completedTodayQuery(today))
  const { selectedId, select } = useSelectedTask()
  const update = useUpdateTask()
  const overdue = overdueTasks(data, today)
  const planned = todaysTasks(data, today)
  const late = overdue.filter((task) => task.scheduled_date !== null && task.scheduled_date < today)

  function planLateTasksForToday() {
    for (const task of late) update.mutate({ id: task.id, changes: { scheduled_date: today } })
  }

  return (
    <Page className="max-w-3xl">
      <PageHeader title="Today" aside={formatLong(today)}>
        {late.length > 0 && (
          <Button variant="outline" size="sm" onClick={planLateTasksForToday}>
            Move overdue to today
          </Button>
        )}
      </PageHeader>
      <TaskBoard
        sections={[
          ...(overdue.length > 0
            ? [
                {
                  id: 'overdue',
                  title: (
                    <SectionTitle tone="late" detail={overdue.length}>
                      Overdue
                    </SectionTitle>
                  ),
                  tasks: overdue,
                },
              ]
            : []),
          {
            id: 'today',
            title:
              planned.length > 0 ? (
                <SectionTitle detail={planned.length}>To do</SectionTitle>
              ) : (
                <div className="px-2.5">
                  <EmptyState title={completed.length > 0 ? 'Everything planned for today is done' : 'Nothing planned for today'}>
                    {completed.length > 0
                      ? 'Pull something forward from the week above, or call it a day.'
                      : 'Add a task below, or drag one here from another day.'}
                  </EmptyState>
                </div>
              ),
            tasks: planned,
            dropDate: today,
            hideDate: true,
            composer: { date: today },
          },
        ]}
      />
      {completed.length > 0 && (
        <section className="-mx-2.5 mt-8">
          <SectionTitle detail={completed.length}>Done today</SectionTitle>
          {completed.map((task) => (
            <TaskRow
              key={task.id}
              task={task}
              hideDate
              selected={task.id === selectedId}
              onOpen={() => select(task.id)}
            />
          ))}
        </section>
      )}
    </Page>
  )
}
