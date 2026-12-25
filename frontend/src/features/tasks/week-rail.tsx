import { useDroppable } from '@dnd-kit/core'
import { Link } from '@tanstack/react-router'
import { format } from 'date-fns'
import { cn } from 'cn'
import { formatLong, fromIso } from '@/lib/dates'
import { useToday } from '@/lib/use-today'
import type { Task } from './api'
import { weekLoads, type DayLoad } from './grouping'
import { dropIdForDay } from './scheduling'

const MAX_TICKS = 8

export function WeekRail({ tasks }: { tasks: Task[] }) {
  const today = useToday()

  return (
    <nav aria-label="The next seven days" className="mb-6 grid grid-cols-7 border-y">
      {weekLoads(tasks, today).map((load) => (
        <RailDay key={load.date} load={load} isToday={load.date === today} />
      ))}
    </nav>
  )
}

function RailDay({ load, isToday }: { load: DayLoad; isToday: boolean }) {
  const { setNodeRef, isOver } = useDroppable({ id: dropIdForDay(load.date) })
  const date = fromIso(load.date)
  const weekend = date.getDay() === 0 || date.getDay() === 6
  const summary = [
    formatLong(load.date),
    `${load.scheduled} scheduled`,
    ...(load.deadlines > 0 ? [`${load.deadlines} due`] : []),
  ].join(', ')

  return (
    <Link
      ref={setNodeRef}
      to={isToday ? '/today' : '/upcoming'}
      hash={isToday ? undefined : load.date}
      aria-label={summary}
      title={summary}
      className={cn(
        'relative flex flex-col gap-1.5 border-l px-2 pt-2 pb-2.5 transition-colors first:border-l-0 hover:bg-accent/60 sm:px-3',
        isOver && 'bg-selected',
      )}
    >
      {isToday && <span className="absolute inset-x-0 -top-px h-0.5 bg-sun" />}
      <span className="flex flex-wrap items-baseline justify-between gap-x-1">
        <span className={cn('text-lg leading-none font-semibold', weekend && !isToday && 'text-muted-foreground')}>
          {format(date, 'd')}
        </span>
        <span className={cn('text-xs', isToday ? 'font-medium text-sun-text' : 'text-muted-foreground')}>
          {isToday ? 'Today' : format(date, 'EEE')}
        </span>
      </span>
      <span className="flex h-2.5 items-end gap-[3px]" aria-hidden="true">
        {Array.from({ length: Math.min(load.scheduled, MAX_TICKS) }, (_, index) => (
          <span key={index} className="h-full w-[3px] rounded-full bg-primary/70" />
        ))}
        {load.deadlines > 0 && <span className="ml-auto size-1.5 rotate-45 self-center bg-late" />}
      </span>
    </Link>
  )
}
