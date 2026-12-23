import { useSuspenseQuery } from '@tanstack/react-query'
import { EmptyState, Page, PageHeader } from '@/components/page'
import { openTasksQuery } from './api'
import { inboxTasks } from './grouping'
import { TaskBoard } from './task-board'

export function InboxPage() {
  const { data } = useSuspenseQuery(openTasksQuery)
  const tasks = inboxTasks(data)

  return (
    <Page className="max-w-3xl">
      <PageHeader title="Inbox" aside="Not scheduled yet. Drag a task onto a day to plan it." />
      <TaskBoard
        sections={[
          {
            id: 'inbox',
            tasks,
            composer: { date: null },
            title:
              tasks.length === 0 ? (
                <div className="px-2.5">
                  <EmptyState title="Your inbox is empty">
                    Press N anywhere to note something down. It waits here until you give it a day.
                  </EmptyState>
                </div>
              ) : undefined,
          },
        ]}
      />
    </Page>
  )
}
