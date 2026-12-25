import { useSuspenseInfiniteQuery } from '@tanstack/react-query'
import { EmptyState, Page, PageHeader } from '@/components/page'
import { Button } from '@/components/ui/button'
import { formatDay } from '@/lib/dates'
import { useToday } from '@/lib/use-today'
import { completedHistoryQuery } from './api'
import { completedDays } from './grouping'
import { SectionTitle } from '@/components/section-title'
import { useSelectedTask } from './selection'
import { TaskRow } from './task-row'

export function CompletedPage() {
  const today = useToday()
  const history = useSuspenseInfiniteQuery(completedHistoryQuery)
  const { selectedId, select } = useSelectedTask()
  const days = completedDays(history.data.pages.flatMap((page) => page.tasks))

  return (
    <Page className="max-w-3xl">
      <PageHeader title="Completed" aside="Clear a checkbox to reopen a task." />
      {days.length === 0 && (
        <EmptyState title="Nothing completed yet">Tasks you finish are kept here, newest first.</EmptyState>
      )}
      <div className="-mx-2.5 grid gap-6">
        {days.map((day) => (
          <section key={day.date}>
            <SectionTitle detail={day.tasks.length}>{formatDay(day.date, today)}</SectionTitle>
            {day.tasks.map((task) => (
              <TaskRow
                key={task.id}
                task={task}
                hideDate
                selected={task.id === selectedId}
                onOpen={() => select(task.id)}
              />
            ))}
          </section>
        ))}
      </div>
      {history.hasNextPage && (
        <Button
          variant="outline"
          className="mt-6"
          disabled={history.isFetchingNextPage}
          onClick={() => history.fetchNextPage()}
        >
          Show older tasks
        </Button>
      )}
    </Page>
  )
}
