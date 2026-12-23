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
import { describeRecurrence } from './recurrence'

interface TaskComposerProps {
  defaultDate: IsoDate | null
  announce?: boolean
  onDone: () => void
}

export function TaskComposer({ defaultDate, announce = false, onDone }: TaskComposerProps) {
  const today = useToday()
  const create = useCreateTask()
  const [title, setTitle] = useState('')
  const [scheduled, setScheduled] = useState(defaultDate)
  const [deadline, setDeadline] = useState<IsoDate | null>(null)
  const [recurrence, setRecurrence] = useState<Recurrence | null>(null)
  const [priority, setPriority] = useState<Priority>('none')

  function submit(keepOpen: boolean) {
    const trimmed = title.trim()
    if (!trimmed) return
    create.mutate(
      { title: trimmed, scheduled_date: scheduled, deadline, recurrence, priority },
      {
        onError: () => setTitle((current) => current || trimmed),
        onSuccess: () => {
          if (announce) toast(`Added to ${scheduled ? formatDay(scheduled, today) : 'Inbox'}`)
          if (!keepOpen) onDone()
        },
      },
    )
    setTitle('')
    setDeadline(null)
    setRecurrence(null)
    setPriority('none')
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
        onChange={(event) => setTitle(event.target.value)}
        onKeyDown={onKeyDown}
        className={cn('w-full bg-transparent outline-none placeholder:text-muted-foreground', announce && 'text-lg')}
      />
      <div className="mt-3 flex flex-wrap items-center gap-1.5">
        <DatePicker
          value={scheduled}
          clearLabel="Move to Inbox"
          onChange={(date) => {
            setScheduled(date)
            if (!date) setRecurrence(null)
          }}
        >
          <Chip active={scheduled !== null} icon={<CalendarDays />}>
            {scheduled ? formatDay(scheduled, today) : 'Schedule'}
          </Chip>
        </DatePicker>
        <DatePicker value={deadline} clearLabel="No deadline" onChange={setDeadline}>
          <Chip active={deadline !== null} icon={<Flag />}>
            {deadline ? formatDue(deadline, today) : 'Deadline'}
          </Chip>
        </DatePicker>
        <RecurrencePicker
          value={recurrence}
          date={scheduled}
          onChange={(rule) => {
            setRecurrence(rule)
            if (rule && !scheduled) setScheduled(today)
          }}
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
              <DropdownMenuItem key={entry.value} onSelect={() => setPriority(entry.value)}>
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
