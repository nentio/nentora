import { useState, type KeyboardEvent, type ReactNode } from 'react'
import { CalendarDays, Flag, Repeat } from 'lucide-react'
import { toast } from 'sonner'
import { cn } from 'cn'
import { DatePicker } from '@/components/date-picker'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { formatDay, formatDue, type IsoDate } from '@/lib/dates'
import { useToday } from '@/lib/use-today'
import { useCreateTask, type Priority, type Recurrence } from './api'
import { PriorityMark } from './priority'
import { PRIORITIES, priorityLabel } from './priority-labels'
import { RecurrencePicker } from './recurrence-picker'
import { describeRecurrence, followDate } from './recurrence'

interface Draft {
  title: string
  scheduled: IsoDate | null
  deadline: IsoDate | null
  recurrence: Recurrence | null
  priority: Priority
}

const EMPTY_DRAFT: Draft = { title: '', scheduled: null, deadline: null, recurrence: null, priority: 'none' }

interface TaskComposerProps {
  defaultDate: IsoDate | null
  announce?: boolean
  onDone: () => void
}

export function TaskComposer({ defaultDate, announce = false, onDone }: TaskComposerProps) {
  const today = useToday()
  const create = useCreateTask()
  const [draft, setDraft] = useState<Draft>({ ...EMPTY_DRAFT, scheduled: defaultDate })
  const { title, scheduled, deadline, recurrence, priority } = draft
  const change = (changes: Partial<Draft>) => setDraft((current) => ({ ...current, ...changes }))

  function submit(keepOpen: boolean) {
    const trimmed = title.trim()
    if (!trimmed) return
    create
      .mutateAsync(
        { title: trimmed, scheduled_date: scheduled, deadline, recurrence, priority },
        {
          onSuccess: () => {
            if (announce) toast(`Added to ${scheduled ? formatDay(scheduled, today) : 'Inbox'}`)
            if (!keepOpen) onDone()
          },
        },
      )
      .catch(() => setDraft((current) => (current.title ? current : draft)))
    setDraft({ ...EMPTY_DRAFT, scheduled })
  }

  function onKeyDown(event: KeyboardEvent) {
    if (event.nativeEvent.isComposing) return
    if (event.key === 'Enter') {
      event.preventDefault()
      submit(!announce || event.shiftKey)
    }
    if (event.key === 'Escape' && !announce) {
      event.preventDefault()
      onDone()
    }
  }

  return (
    <div className={cn(!announce && 'rounded-md border bg-popover p-3')}>
      <input
        autoFocus
        aria-label="Task title"
        placeholder="What needs doing?"
        maxLength={300}
        value={title}
        onChange={(event) => change({ title: event.target.value })}
        onKeyDown={onKeyDown}
        className={cn('w-full bg-transparent outline-none placeholder:text-muted-foreground', announce && 'text-lg')}
      />
      <div className="mt-3 flex flex-wrap items-center gap-1.5">
        <DatePicker
          value={scheduled}
          clearLabel="Move to Inbox"
          onChange={(date) =>
            change({
              scheduled: date,
              recurrence: date && recurrence && scheduled ? followDate(recurrence, scheduled, date) : null,
            })
          }
        >
          <Chip active={scheduled !== null} icon={<CalendarDays />}>
            {scheduled ? formatDay(scheduled, today) : 'Schedule'}
          </Chip>
        </DatePicker>
        <DatePicker value={deadline} clearLabel="No deadline" onChange={(date) => change({ deadline: date })}>
          <Chip active={deadline !== null} icon={<Flag />}>
            {deadline ? formatDue(deadline, today) : 'Deadline'}
          </Chip>
        </DatePicker>
        <RecurrencePicker
          value={recurrence}
          date={scheduled}
          onChange={(rule) => change({ recurrence: rule, scheduled: rule && !scheduled ? today : scheduled })}
        >
          <Chip active={recurrence !== null} icon={<Repeat />}>
            {recurrence ? describeRecurrence(recurrence) : 'Repeat'}
          </Chip>
        </RecurrencePicker>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Chip active={priority !== 'none'} icon={<PriorityMark priority={priority} />}>
              {priority === 'none' ? 'Priority' : priorityLabel(priority)}
            </Chip>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start">
            {PRIORITIES.map((entry) => (
              <DropdownMenuItem key={entry.value} onSelect={() => change({ priority: entry.value })}>
                <PriorityMark priority={entry.value} />
                {entry.label}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
        <div className="ml-auto flex gap-1.5">
          {!announce && (
            <Button size="sm" variant="ghost" onClick={onDone}>
              Close
            </Button>
          )}
          <Button size="sm" disabled={!title.trim()} onClick={() => submit(!announce)}>
            Add task
          </Button>
        </div>
      </div>
    </div>
  )
}

interface ChipProps extends React.ComponentProps<'button'> {
  active: boolean
  icon: ReactNode
}

function Chip({ active, icon, children, ...props }: ChipProps) {
  return (
    <button
      type="button"
      {...props}
      className={cn(
        'inline-flex h-7 items-center gap-1.5 rounded-md border px-2 text-sm hover:bg-accent [&_svg]:size-3.5',
        active ? 'border-transparent bg-selected' : 'text-muted-foreground',
      )}
    >
      {icon}
      {children}
    </button>
  )
}
