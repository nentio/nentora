import { useSuspenseQuery } from '@tanstack/react-query'
import { Page, PageHeader } from '@/components/page'
import { daysBetween, formatDay, formatLong, formatShort, type IsoDate } from '@/lib/dates'
import { useToday } from '@/lib/use-today'
import { openTasksQuery } from './api'
import { upcomingDays } from './grouping'
import { SectionTitle } from '@/components/section-title'
import { TaskBoard } from './task-board'

function DayTitle({ date, today }: { date: IsoDate; today: IsoDate }) {
  const near = daysBetween(today, date) < 7
  return (
    <SectionTitle detail={near ? formatShort(date, today) : undefined}>
      {near ? formatDay(date, today) : formatLong(date)}
    </SectionTitle>
  )
}

export function UpcomingPage() {
  const today = useToday()
  const { data } = useSuspenseQuery(openTasksQuery)

  return (
    <Page className="max-w-3xl">
      <PageHeader title="Upcoming" aside="Drag tasks between days to rebalance your week." />
      <TaskBoard
        sections={upcomingDays(data, today).map((day) => ({
          id: `date-${day.date}`,
          title: <DayTitle date={day.date} today={today} />,
          tasks: day.tasks,
          dropDate: day.date,
          hideDate: true,
          composer: { date: day.date, compact: true },
        }))}
      />
    </Page>
  )
}
