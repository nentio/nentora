import { useState, type KeyboardEvent, type ReactNode } from 'react'
import { useQuery } from '@tanstack/react-query'
import { CalendarDays, Flag, FolderKanban, Plus, Repeat } from 'lucide-react'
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
import { personalItemsQuery, personalProjectsQuery } from '@/features/projects/api'
import { ItemPicker } from '@/features/projects/item-picker'
import { formatDay, formatDue, type IsoDate } from '@/lib/dates'
import { useToday } from '@/lib/use-today'
import { useCreateTask, type Priority, type Recurrence } from './api'
import { PriorityMark } from './priority'
import { PRIORITIES, priorityLabel } from './priority-labels'
import { RecurrencePicker } from './recurrence-picker'
import { describeRecurrence, followDate } from './recurrence'

interface Draft {
  title: string
  titleFromItem: boolean
  scheduled: IsoDate | null
  deadline: IsoDate | null
  recurrence: Recurrence | null
  priority: Priority
  itemId: number | null
  milestoneId: number | null
}

const EMPTY_DRAFT: Draft = {
  title: '',
  titleFromItem: false,
  scheduled: null,
  deadline: null,
  recurrence: null,
  priority: 'none',
  itemId: null,
  milestoneId: null,
}

interface TaskComposerProps {
  defaultDate: IsoDate | null
  itemId?: number
  announce?: boolean
  onDone: () => void
}

export function TaskComposer({ defaultDate, itemId: fixedItemId, announce = false, onDone }: TaskComposerProps) {
  const today = useToday()
  const create = useCreateTask()
  const [draft, setDraft] = useState<Draft>({ ...EMPTY_DRAFT, scheduled: defaultDate, itemId: fixedItemId ?? null })
  const { title, titleFromItem, scheduled, deadline, recurrence, priority, itemId, milestoneId } = draft
  const { data: items = [] } = useQuery(personalItemsQuery)
  const chosenItem = items.find((item) => item.id === itemId)
  const { data: projects = [] } = useQuery(personalProjectsQuery)
  const chosenMilestone = projects
    .flatMap((project) => project.milestones)
    .find((milestone) => milestone.id === milestoneId)
  const change = (changes: Partial<Draft>) => setDraft((current) => ({ ...current, ...changes }))

  function chooseItem(id: number | null) {
    const item = items.find((entry) => entry.id === id)
    const untitled = !title.trim() || titleFromItem
    change({
      itemId: id,
      milestoneId: null,
      ...(untitled && { title: item?.title ?? '', titleFromItem: item !== undefined }),
    })
  }

  function chooseMilestone(id: number) {
    change({ itemId: null, milestoneId: id, ...(titleFromItem && { title: '', titleFromItem: false }) })
  }

  function submit(keepOpen: boolean) {
    const trimmed = title.trim()
    if (!trimmed) return
    create
      .mutateAsync(
        {
          title: trimmed,
          scheduled_date: scheduled,
          deadline,
          recurrence,
          priority,
          item_id: itemId,
          milestone_id: milestoneId,
        },
        {
          onSuccess: () => {
            if (announce) toast(`Added to ${scheduled ? formatDay(scheduled, today) : 'Inbox'}`)
            if (!keepOpen) onDone()
          },
        },
      )
      .catch(() => setDraft((current) => (current.title && !current.titleFromItem ? current : draft)))
    setDraft({ ...EMPTY_DRAFT, scheduled, itemId, milestoneId })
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
        onChange={(event) => change({ title: event.target.value, titleFromItem: false })}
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
        {fixedItemId === undefined && (
          <ItemPicker
            value={itemId}
            onChange={chooseItem}
            milestoneId={milestoneId}
            onChooseMilestone={chooseMilestone}
          >
            <Chip active={itemId !== null || milestoneId !== null} icon={<FolderKanban />}>
              <span className="max-w-40 truncate">{chosenItem?.title ?? chosenMilestone?.name ?? 'Project'}</span>
            </Chip>
          </ItemPicker>
        )}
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

export function AddTaskButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex h-9 w-full items-center gap-3 rounded-md px-2.5 text-muted-foreground hover:bg-accent/60 hover:text-foreground"
    >
      <Plus className="size-[18px]" />
      Add a task
    </button>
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
